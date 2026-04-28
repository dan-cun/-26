import express from 'express';
import { supabase } from '../lib/supabase.js';
import { generateDeepExplain } from '../lib/term-deep.js';
import { eduSearch } from '../lib/edu-search.js';
import { logError } from '../lib/logger.js';

const router = express.Router();

// 获取术语详情
router.get('/:termId', async (req, res) => {
  try {
    const { termId } = req.params;

    const { data: term, error: termError } = await supabase
      .from('terms')
      .select('*, explanations(*)')
      .eq('id', termId)
      .single();

    if (termError) throw termError;

    res.status(200).json({
      success: true,
      data: term
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.get('/:termId/deep', async (req, res) => {
  try {
    const { termId } = req.params;
    const subject = typeof req.query.subject === 'string' ? req.query.subject : '';
    const grade = typeof req.query.grade === 'string' ? req.query.grade : '';
    const edition = typeof req.query.edition === 'string' ? req.query.edition : '';

    const { data: term, error: termError } = await supabase
      .from('terms')
      .select('id, term_text, explanations(explanation_text)')
      .eq('id', termId)
      .single();
    if (termError) throw termError;

    const fallbackExplain = String((term as Record<string, unknown>)?.explanations?.[0]?.explanation_text || '').trim();
    const r = await generateDeepExplain({
      termId,
      termText: String((term as Record<string, unknown>)?.term_text || ''),
      ctx: { subject, grade, edition },
      fallbackExplain,
    });

    res.status(200).json({ success: true, data: r });
  } catch (error) {
    logError('term_deep_route_failed', error);
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.get('/:termId/search', async (req, res) => {
  try {
    const { termId } = req.params;
    const subject = typeof req.query.subject === 'string' ? req.query.subject : '';
    const grade = typeof req.query.grade === 'string' ? req.query.grade : '';
    const edition = typeof req.query.edition === 'string' ? req.query.edition : '';

    const { data: term, error: termError } = await supabase
      .from('terms')
      .select('id, term_text')
      .eq('id', termId)
      .single();
    if (termError) throw termError;

    const r = await eduSearch({ termId, term: String((term as Record<string, unknown>)?.term_text || ''), ctx: { subject, grade, edition } });
    res.status(200).json({ success: true, data: r.items, meta: { degraded: r.degraded, reason: r.reason, cached: r.cached } });
  } catch (error) {
    logError('term_search_route_failed', error);
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

// 获取所有术语
router.get('/', async (req, res) => {
  try {
    const { bookId } = req.query;
    let query = supabase.from('terms').select('*');

    if (bookId) {
      query = query.eq('book_id', bookId);
    }

    const { data, error } = await query.order('confidence', { ascending: false });

    if (error) throw error;

    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) });
  }
});

export default router;
