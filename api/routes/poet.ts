import express from 'express'
import multer from 'multer'
import fs from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { supabase } from '../lib/supabase.js'
import { buildLiBaiSystemPrompt, buildGenericSystemPrompt, type PoetPoint, zhipuChatStream, zhipuAnalyzeMapImage, zhipuGeneratePoetProfile, zhipuGenerateDetailedPoetProfile, zhipuPoemChallenge, zhipuPoemAnalysis, generatePoemQuestions, gradePoemAnswers, zhipuGeneratePoetAvatar } from '../lib/poet.js'

const router = express.Router()

const avatarAliases: Record<string, string> = {
  李白: 'libai',
  杜甫: 'dufu',
  白居易: 'baijuyi',
  王维: 'wangwei',
  元稹: 'yuanzhen',
}

function slugifyPoetName(name: string) {
  return avatarAliases[name] || encodeURIComponent(name)
}

function matchAchievementBackground(poetName: string, dynasty: string, experience: string, files: string[]) {
  const text = `${poetName} ${dynasty} ${experience}`
  const candidates = files.filter((file) => /\.(jpg|jpeg|png|webp)$/i.test(file))
  const has = (...words: string[]) => words.some((word) => text.includes(word))
  const prefer = (names: string[]) => candidates.find((file) => names.some((name) => file.toLowerCase().includes(name)))

  if (has('山', '川', '蜀', '庐山', '华山', '登高', '隐居', '田园')) {
    return prefer(['mountain']) || candidates[0] || 'moonningt.jpg'
  }
  if (has('月', '夜', '酒', '梦', '浪漫', '长安', '洛阳', '江州', '琵琶', '秋')) {
    return prefer(['moon']) || prefer(['moonningt']) || candidates[0] || 'moonningt.jpg'
  }
  if (has('书', '卷', '教学', '图鉴', '成就')) {
    return prefer(['book']) || candidates[0] || 'moonningt.jpg'
  }

  return prefer(['moonningt']) || prefer(['mountain']) || candidates[0] || 'moonningt.jpg'
}

const chatSchema = z.object({
  userId: z.string().min(1).optional(),
  poetId: z.string().min(1),
  poetName: z.string().optional(),
  dynasty: z.string().optional(),
  point: z.object({
    id: z.string().min(1),
    period: z.string().min(1),
    place: z.string().min(1),
    title: z.string().min(1),
    adYear: z.number().int().min(600).max(2000),
    age: z.number().int().min(0).max(120),
    intro: z.string().min(1),
    hintKeywords: z.array(z.string()).min(1),
  }).optional(),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1) })).optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1) })).optional(),
  userText: z.string().optional(),
  temperature: z.number().min(0).max(2).default(0.8),
  max_tokens: z.number().int().min(1).max(800).default(300),
})

router.post('/activate', async (req, res) => {
  try {
    const body = z.object({ userId: z.string().min(1), poetId: z.string().min(1), pointId: z.string().min(1) }).parse(req.body)

    const { data: existing, error: findErr } = await supabase
      .from('poet_progress')
      .select('activated_point_ids')
      .eq('user_id', body.userId)
      .eq('poet_id', body.poetId)
      .maybeSingle()

    if (findErr) throw findErr

    const prev = Array.isArray(existing?.activated_point_ids) ? existing?.activated_point_ids : []
    const next = Array.from(new Set([...(prev as string[]), body.pointId]))

    const { error: upsertErr } = await supabase
      .from('poet_progress')
      .upsert({
        user_id: body.userId,
        poet_id: body.poetId,
        activated_point_ids: next,
        updated_at: new Date().toISOString(),
      })

    if (upsertErr) throw upsertErr

    res.status(200).json({ success: true, data: { activated_point_ids: next } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/progress', async (req, res) => {
  try {
    const userId = typeof req.query.userId === 'string' ? req.query.userId : ''
    const poetId = typeof req.query.poetId === 'string' ? req.query.poetId : ''
    if (!userId || !poetId) {
      return res.status(400).json({ success: false, error: 'userId and poetId are required' })
    }

    const { data, error } = await supabase
      .from('poet_progress')
      .select('activated_point_ids')
      .eq('user_id', userId)
      .eq('poet_id', poetId)
      .maybeSingle()

    if (error) throw error

    res.status(200).json({ success: true, data: { activated_point_ids: data?.activated_point_ids || [] } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/history', async (req, res) => {
  try {
    const userId = typeof req.query.userId === 'string' ? req.query.userId : ''
    const poetId = typeof req.query.poetId === 'string' ? req.query.poetId : ''
    const pointId = typeof req.query.pointId === 'string' ? req.query.pointId : ''
    if (!userId || !poetId || !pointId) {
      return res.status(400).json({ success: false, error: 'userId, poetId, pointId are required' })
    }

    const { data, error } = await supabase
      .from('poet_chat_messages')
      .select('role, content, created_at')
      .eq('user_id', userId)
      .eq('poet_id', poetId)
      .eq('point_id', pointId)
      .order('created_at', { ascending: true })

    if (error) throw error

    res.status(200).json({ success: true, data })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

const mapUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } })

router.post('/analyze-map', mapUpload.single('image'), async (req, res) => {
  const t0 = Date.now()
  try {
    if (!req.file?.buffer) {
      console.warn('[POST /analyze-map] 未收到图片文件')
      return res.status(400).json({ success: false, error: '请上传地图图片' })
    }

    console.log(`[POST /analyze-map] 收到图片: ${req.file.mimetype}, ${(req.file.buffer.length / 1024).toFixed(1)} KB`)
    const base64 = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`
    console.log(`[POST /analyze-map] 调用智谱 GLM-4V 分析地图…`)
    const bounds = await zhipuAnalyzeMapImage(base64)
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
    console.log(`[POST /analyze-map] ✅ 分析完成 (${elapsed}s):`, JSON.stringify(bounds))

    res.status(200).json({ success: true, data: bounds })
  } catch (e) {
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
    console.error(`[POST /analyze-map] ❌ 失败 (${elapsed}s):`, e instanceof Error ? e.message : e)
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/generate-profile', async (req, res) => {
  try {
    const body = z.object({ poetName: z.string().min(1).max(20) }).parse(req.body)
    console.log('[generate-profile] Starting for:', body.poetName)
    const profile = await zhipuGeneratePoetProfile(body.poetName)
    console.log('[generate-profile] Success, points:', profile.points?.length)
    res.status(200).json({ success: true, data: profile })
  } catch (e) {
    console.error('[generate-profile] ERROR:', e instanceof Error ? e.stack || e.message : e)
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/chat', async (req, res) => {
  try {
    const body = chatSchema.parse(req.body)
    const point = body.point as PoetPoint | undefined

    // Support both formats: messages or history+userText
    const messages: Array<{ role: 'user' | 'assistant'; content: string }> =
      body.messages || body.history || []
    
    // If userText is provided, add it as the last user message
    if (body.userText && body.userText.trim()) {
      messages.push({ role: 'user', content: body.userText })
    }

    // Build system prompt based on mode (with or without point)
    let systemPrompt: string
    if (point) {
      // Map mode with specific point context
      systemPrompt = (body.poetName && body.dynasty)
        ? buildGenericSystemPrompt(body.poetName, body.dynasty, point)
        : buildLiBaiSystemPrompt(point)
    } else {
      // Achievement space mode - general poet persona
      const poetName = body.poetName || '李白'
      const dynasty = body.dynasty || '唐'
      systemPrompt = [
        `你是"${poetName}本人"，${dynasty}代著名诗人。`,
        '硬性约束：',
        '1) 只可使用唐代语境与可得信息，禁止出现任何现代概念/现代词汇/现代科技/互联网/AI等。',
        `2) 你必须以第一人称自称"我"，可称对方为"君""客""贤友"。`,
        '3) 所述经历、官职、事件必须符合史实常识；若不确定，须以含蓄方式回避，不可杜撰。',
        '4) 回答应围绕你的生平、诗作、文学成就、历史背景展开。',
        '5) 文风：清朗、诗意、自然，像与友人交谈；每次回复 80-160 字为宜。',
        '',
        `你是${poetName}，以诗人的身份与来访者交流，分享你的诗作、人生经历与感悟。`,
      ].join('\n')
    }

    // Save to database only if userId and point are provided (map mode)
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (lastUser && body.userId && point) {
      await supabase.from('poet_chat_messages').insert({
        user_id: body.userId,
        poet_id: body.poetId,
        point_id: point.id,
        role: 'user',
        content: lastUser.content,
      })
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    ;(res as unknown as { flushHeaders?: () => void }).flushHeaders?.()

    const result = await zhipuChatStream({
      systemPrompt,
      messages,
      temperature: body.temperature,
      maxTokens: body.max_tokens,
    })

    if (result.mode === 'mock') {
      const reply = point
        ? `君问我此时此地之事，我亦感慨。于"${point.place}"之间，胸中自有万里云月。回想"${point.hintKeywords[0]}"，诗意正浓，且以此抒怀。`
        : `君问及我之事，我亦感慨。回想平生所作，胸中自有万里云月。诗意正浓，且以此抒怀。`
      const chunks = reply.split('')
      let acc = ''
      for (const ch of chunks) {
        acc += ch
        res.write(`data: ${JSON.stringify({ delta: ch })}
\n`)
        await new Promise((r) => setTimeout(r, 12))
      }
      res.write(`data: ${JSON.stringify({ done: true })}
\n`)
      
      // Only save to database in map mode
      if (body.userId && point) {
        await supabase.from('poet_chat_messages').insert({
          user_id: body.userId,
          poet_id: body.poetId,
          point_id: point.id,
          role: 'assistant',
          content: acc,
        })
      }
      return res.end()
    }

    const stream = result.stream
    let assistantText = ''

    stream.on('data', (buf: Buffer) => {
      const text = buf.toString('utf8')
      const lines = text.split('\n')
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const payload = trimmed.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const json = JSON.parse(payload)
          const delta = json?.choices?.[0]?.delta?.content || ''
          if (delta) {
            assistantText += delta
            res.write(`data: ${JSON.stringify({ delta })}
\n`)
          }
        } catch { /* noop */ }
      }
    })

    stream.on('end', async () => {
      res.write(`data: ${JSON.stringify({ done: true })}
\n`)
      
      // Only save to database in map mode
      if (body.userId && point) {
        await supabase.from('poet_chat_messages').insert({
          user_id: body.userId,
          poet_id: body.poetId,
          point_id: point.id,
          role: 'assistant',
          content: assistantText || '（无回复）',
        })
      }
      res.end()
    })

    stream.on('error', async () => {
      res.write(`data: ${JSON.stringify({ error: 'stream_error' })}
\n`)
      res.end()
    })
  } catch (e) {
    res.status(400).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/poem-challenge', async (req, res) => {
  try {
    const body = z.object({
      poetName: z.string().default('李白'),
      dynasty: z.string().default('唐'),
      place: z.string().min(1),
      adYear: z.number().int(),
      title: z.string().min(1),
      // 如果前端已从本地诗词库找到诗歌，直接传入，AI 只做赏析
      poemTitle: z.string().optional(),
      poemText: z.string().optional(),
      creationNote: z.string().optional(),
    }).parse(req.body)

    if (body.poemTitle && body.poemText) {
      // 本地库已有诗歌，AI 只做赏析
      console.log(`[poem-challenge] 本地库命中: ${body.poemTitle}，调用 AI 赏析`)
      const analysis = await zhipuPoemAnalysis(body.poetName, body.dynasty, body.poemTitle, body.poemText, body.place, body.creationNote)
      res.json({ success: true, data: { poemTitle: body.poemTitle, poemText: body.poemText, analysis } })
    } else {
      // 本地库无匹配，AI 搜索诗歌 + 赏析
      console.log(`[poem-challenge] 本地库未命中，调用 AI 搜索: ${body.poetName} @ ${body.place}`)
      const result = await zhipuPoemChallenge({
        poetName: body.poetName,
        dynasty: body.dynasty,
        place: body.place,
        adYear: body.adYear,
        title: body.title,
      })
      res.json({ success: true, data: result })
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/poem-quiz', async (req, res) => {
  try {
    const body = z.object({
      poemTitle: z.string().min(1),
      poemText: z.string().min(1),
      analysis: z.string().min(1),
    }).parse(req.body)
    const questions = await generatePoemQuestions(body.poemTitle, body.poemText, body.analysis)
    res.json({ success: true, data: { questions } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/poem-grade', async (req, res) => {
  try {
    const body = z.object({
      poemTitle: z.string().min(1),
      poemText: z.string().min(1),
      analysis: z.string().min(1),
      questions: z.array(z.object({
        question_type: z.string().min(1),
        stem: z.string().min(1),
        options: z.array(z.string()).optional(),
        correct_answer: z.string().optional(),
        score: z.number(),
      })),
      answers: z.record(z.string(), z.string()),
    }).parse(req.body)
    const result = await gradePoemAnswers({
      poemTitle: body.poemTitle,
      poemText: body.poemText,
      analysis: body.analysis,
      questions: body.questions.map((q) => ({
        question_type: q.question_type,
        stem: q.stem,
        options: q.options,
        correct_answer: q.correct_answer,
        score: q.score,
      })),
      answers: body.answers,
    })
    res.json({ success: true, data: result })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/avatar', async (req, res) => {
  try {
    const poetName = typeof req.query.poetName === 'string' ? req.query.poetName.trim() : ''
    const dynasty = typeof req.query.dynasty === 'string' ? req.query.dynasty.trim() : ''
    if (!poetName) return res.status(400).json({ success: false, error: 'poetName is required' })

    const avatarsDir = path.resolve(process.cwd(), 'public', 'avatars')
    const slug = slugifyPoetName(poetName)
    const files = await fs.readdir(avatarsDir).catch(() => [])
    const local = files.find((file) => {
      const base = file.replace(/\.[^.]+$/, '')
      return base === slug || base === poetName
    })
    if (local) return res.json({ success: true, data: { avatar: `/avatars/${local}`, source: 'local' } })

    const cached = files.find((file) => file.startsWith(`${slug}.`))
    if (cached) return res.json({ success: true, data: { avatar: `/avatars/${cached}`, source: 'cache' } })

    const generatedUrl = await zhipuGeneratePoetAvatar(poetName, dynasty)
    res.json({ success: true, data: { avatar: generatedUrl || '/avatars/libai.png', source: generatedUrl ? 'generated' : 'fallback' } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/achievement-background', async (req, res) => {
  try {
    const poetName = typeof req.query.poetName === 'string' ? req.query.poetName.trim() : ''
    const dynasty = typeof req.query.dynasty === 'string' ? req.query.dynasty.trim() : ''
    const experience = typeof req.query.experience === 'string' ? req.query.experience.trim() : ''
    if (!poetName) return res.status(400).json({ success: false, error: 'poetName is required' })

    const backgroundsDir = path.resolve(process.cwd(), 'public', 'backgrounds')
    const files = await fs.readdir(backgroundsDir).catch(() => [])
    const matched = matchAchievementBackground(poetName, dynasty, experience, files)
    res.json({ success: true, data: { background: `/backgrounds/${matched}`, source: 'library-match' } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/profile', async (req, res) => {
  try {
    const poetName = typeof req.query.poetName === 'string' ? req.query.poetName.trim() : ''
    const dynasty = typeof req.query.dynasty === 'string' ? req.query.dynasty.trim() : ''
    if (!poetName) return res.status(400).json({ success: false, error: 'poetName is required' })

    // First try to get profile from AI
    try {
      const profileResult = await zhipuGenerateDetailedPoetProfile(poetName)
      if (profileResult && profileResult.profile) {
        return res.json({ 
          success: true, 
          data: {
            name: poetName,
            dynasty: dynasty || '唐',
            alias: profileResult.profile.alias || '诗坛故人',
            years: profileResult.profile.birthDeath || '待考',
            quote: profileResult.profile.famousLine || '一诗一世界，一步一山河',
            works: profileResult.profile.representativeWorks || ['待补充代表作', '解锁更多足迹后完善图鉴', '继续在诗人对话中探索'],
            traits: profileResult.profile.personality || ['诗心', '风骨', '山河', '文脉'],
            description: profileResult.profile.biography || `${poetName}的诗人空间已解锁。这里会沿用李白私人空间的图鉴结构，展示头像、履历、代表作品、性格标签与解锁印章。`,
            source: 'ai-generated'
          }
        })
      }
    } catch (aiError) {
      console.warn(`[GET /profile] AI generation failed for ${poetName}:`, aiError)
    }

    // Fallback to default data
    const defaultProfile = {
      name: poetName,
      dynasty: dynasty || '唐',
      alias: '诗坛故人',
      years: '待考',
      quote: '一诗一世界，一步一山河',
      works: ['待补充代表作', '解锁更多足迹后完善图鉴', '继续在诗人对话中探索'],
      traits: ['诗心', '风骨', '山河', '文脉'],
      description: `${poetName}的诗人空间已解锁。这里会沿用李白私人空间的图鉴结构，展示头像、履历、代表作品、性格标签与解锁印章。`,
      source: 'fallback'
    }

    res.json({ success: true, data: defaultProfile })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

export default router
