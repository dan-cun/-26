import express from 'express';
import multer from 'multer';
import { supabase } from '../lib/supabase.js';
import pdf from 'pdf-parse';
import { extractTermsFromText } from '../lib/zhipu.js';
import { z } from 'zod';
import { parseCourseNameFromFilename } from '../lib/course-naming.js';
import { cacheSetJSON } from '../lib/cache.js';
import { emitResourceUploaded, persistResourceUploaded } from '../lib/resource-events.js';
import { logError } from '../lib/logger.js';

const uploadSchema = z.object({
  courseId: z.string().uuid().optional(),
  uploaderId: z.string().uuid().optional(),
  fileHash: z.string().min(16).optional(),
});

const router = express.Router();
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

router.get('/check', async (req, res) => {
  try {
    const fileHash = typeof req.query.fileHash === 'string' ? req.query.fileHash : '';
    if (!fileHash) {
      return res.status(400).json({ success: false, error: 'fileHash is required' });
    }

    const { data: existing, error } = await supabase
      .from('books')
      .select('id, title, file_url, created_at')
      .eq('file_hash', fileHash)
      .maybeSingle();

    if (error) throw error;

    res.status(200).json({
      success: true,
      data: {
        found: Boolean(existing),
        book: existing || null,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

// 上传电子书并解析
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const validatedBody = uploadSchema.safeParse(req.body);
    const { courseId, uploaderId, fileHash } = validatedBody.success
      ? validatedBody.data
      : { courseId: undefined, uploaderId: undefined, fileHash: undefined };
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    if (fileHash) {
      const { data: existing, error: existingError } = await supabase
        .from('books')
        .select('*')
        .eq('file_hash', fileHash)
        .maybeSingle();

      if (existingError) throw existingError;
      if (existing) {
        return res.status(200).json({
          success: true,
          data: existing,
          meta: { fast: true },
        });
      }
    }

    const fileName = `${Date.now()}-${file.originalname}`;
    const uploadToBucket = async () => {
      return supabase.storage
        .from('books')
        .upload(fileName, file.buffer, {
          contentType: file.mimetype,
          cacheControl: '3600',
        });
    };

    const { error: storageError } = await uploadToBucket();
    if (storageError) {
      const se = (storageError as unknown) as Record<string, unknown>;
      const message = String(se.message || se.error || '');
      if (message.toLowerCase().includes('bucket') && message.toLowerCase().includes('not')) {
        await supabase.storage.createBucket('books', { public: true });
        const { error: retryError } = await uploadToBucket();
        if (retryError) throw retryError;
      } else {
        throw storageError;
      }
    }

    const fileUrl = supabase.storage.from('books').getPublicUrl(fileName).data.publicUrl;

    // 2. 解析文本 (PDF 示例)
    let parsedText = '';
    if (file.mimetype === 'application/pdf') {
      const data = await pdf(file.buffer);
      parsedText = data.text;
    }

    // 3. 课程智能命名 + 保存到数据库
    const parsedName = parseCourseNameFromFilename(file.originalname);
    const fileDisplayName = file.originalname.replace(/\.[^.]+$/, '') || file.originalname;
    const { data: bookData, error: bookError } = await supabase
      .from('books')
      .insert({
        course_id: courseId || null,
        uploader_id: uploaderId || null,
        title: fileDisplayName,
        file_url: fileUrl,
        file_type: file.originalname.split('.').pop()?.toLowerCase() || 'pdf',
        file_size: file.size,
        file_hash: fileHash || null,
        parsed_text: parsedText,
      })
      .select()
      .single();

    if (bookError) throw bookError;

    await supabase
      .from('learning_courses')
      .upsert({
        source_type: 'book',
        source_id: bookData.id,
        original_filename: file.originalname,
        normalized_title: parsedName.normalizedTitle || file.originalname,
        grade: parsedName.grade,
        subject: parsedName.subject,
        chapter: parsedName.chapter,
        date_text: parsedName.dateText,
        updated_at: new Date().toISOString(),
      });

    // 4. 调用智谱 AI 进行术语提取
    const extractedData = await extractTermsFromText(parsedText);
    const termsArray = Array.isArray(extractedData) ? extractedData : (extractedData.terms || []);

    const termsToInsert = termsArray.map((t: Record<string, unknown>) => ({
      book_id: bookData.id,
      term_text: t.term || t.term_text,
      confidence: Number(t.confidence || 0.8),
      is_highlighted: Number(t.confidence || 0.8) >= 0.8
    }));

    const { data: termsData, error: termsError } = await supabase
      .from('terms')
      .insert(termsToInsert)
      .select();

    if (termsError) throw termsError;

    // 5. 保存术语解释
    if (termsData) {
      const explanationsToInsert = termsData.map((term: Record<string, unknown>, idx: number) => {
        const originalInfo = termsArray[idx];
        return {
          term_id: term.id,
          explanation_text: originalInfo.explanation || '暂无详细解释',
          related_concepts: originalInfo.related_concepts || []
        };
      });

      await supabase.from('explanations').insert(explanationsToInsert);

      const tagSet = Array.from(new Set((termsData || []).map((t: Record<string, unknown>) => String(t.term_text || '')).filter(Boolean))).slice(0, 50);
      await supabase
        .from('learning_courses')
        .update({
          knowledge_tags: tagSet,
          difficulty_factor: Math.min(5, Math.max(1, Number((tagSet.length / 8).toFixed(2)))),
          updated_at: new Date().toISOString(),
        })
        .eq('source_type', 'book')
        .eq('source_id', bookData.id);

      await cacheSetJSON(
        `learning_course:book:${bookData.id}`,
        {
          sourceType: 'book',
          sourceId: bookData.id,
          title: parsedName.normalizedTitle || file.originalname,
          tags: tagSet,
        },
        86400,
      );
    }

    res.status(200).json({
      success: true,
      data: bookData
    });

    const eventCourseId = courseId || bookData.id;
    const eventUserId = uploaderId || 'anonymous';
    const uploadTime = new Date().toISOString();

    const resourceEvent = {
      fileName: file.originalname,
      fileType: file.mimetype,
      uploadTime,
      userId: eventUserId,
      courseId: eventCourseId,
    };
    const persisted = await persistResourceUploaded(resourceEvent);
    if (!persisted.ok) logError('resource_uploaded_persist_failed', null, { courseId: eventCourseId });
    emitResourceUploaded(resourceEvent);
    console.log('[resource:uploaded]', resourceEvent);
  } catch (error) {
    console.error('Upload Error:', error);
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.get('/:bookId', async (req, res) => {
  try {
    const { bookId } = req.params;
    const { data, error } = await supabase
      .from('books')
      .select('*')
      .eq('id', bookId)
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

// 获取书籍列表
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('books')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

export default router;
