// PREPSPHERE Modular Question Bank Loader, Validator & Intelligent Selector
// - Loads packs independently; a broken file never crashes the rest of the bank.
// - Supports multi-exam questions without duplication.
// - Prioritises unseen questions, prevents passage repetition, protects non-shufflable options.

export const LETTERS = ['A', 'B', 'C', 'D'];
const NO_SHUFFLE_REGEX = /all of|none of|both|above|statement|assertion|reason|neither|ഇവയെല്ലാം|ഇവയൊന്നുമല്ല|രണ്ടും|എല്ലാം|മുകളിൽ/i;

export const questionBank = {
  manifest: null,
  all: [],
  problems: [],
  loadedPackIds: new Set(),
};

export function validateQuestion(q) {
  const errors = [];
  if (!q || typeof q !== 'object') return ['Question entry is not an object'];
  if (!q.id) errors.push('missing id');
  if (!Array.isArray(q.exams) || !q.exams.length) errors.push('missing exams array');
  if (!q.subject) errors.push('missing subject');
  const ans = String(q.answer || '').toUpperCase();
  if (!LETTERS.includes(ans)) errors.push(`invalid answer "${q.answer}"`);

  const langs = [];
  for (const code of ['en', 'ml']) {
    if (q[code]) {
      langs.push(code);
      if (!q[code].question) errors.push(`${code}: missing question text`);
      if (!Array.isArray(q[code].options) || q[code].options.length !== 4) {
        errors.push(`${code}: must have exactly 4 options`);
      }
    }
  }
  if (!langs.length) errors.push('must have at least one language (en or ml)');
  return errors;
}

export async function loadManifest() {
  const res = await fetch('data/questions/manifest.json');
  questionBank.manifest = await res.json();
  return questionBank.manifest;
}

export async function loadQuestionPacks(packIds = null) {
  if (!questionBank.manifest) await loadManifest();
  const packs = questionBank.manifest.packs || [];
  const targetPacks = packIds ? packs.filter((p) => packIds.includes(p.id)) : packs;

  const seenIds = new Set(questionBank.all.map((q) => q.id));

  for (const pack of targetPacks) {
    if (questionBank.loadedPackIds.has(pack.id)) continue;
    try {
      const res = await fetch(`data/questions/${pack.file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.questions || []);

      list.forEach((raw, idx) => {
        const errs = validateQuestion(raw);
        if (raw?.id && seenIds.has(raw.id)) {
          errs.push(`duplicate id "${raw.id}"`);
        }
        if (errs.length) {
          questionBank.problems.push(`${pack.file} #${idx + 1} (${raw?.id || 'no-id'}): ${errs.join(', ')}`);
          return;
        }
        seenIds.add(raw.id);
        const q = {
          ...raw,
          answer: String(raw.answer).toUpperCase(),
          _packId: pack.id,
          _file: pack.file,
        };
        // Mark passage family if long text so same passage isn't repeated in one session
        const sampleText = (q.en?.question || q.ml?.question || '');
        if (sampleText.length >= 200) {
          q._family = sampleText.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 70);
        }
        questionBank.all.push(q);
      });
      questionBank.loadedPackIds.add(pack.id);
    } catch (err) {
      questionBank.problems.push(`${pack.file}: could not be loaded (${err.message})`);
    }
  }

  return questionBank;
}

export function getAvailableLanguages(q) {
  const langs = [];
  if (q.en?.question) langs.push('en');
  if (q.ml?.question) langs.push('ml');
  if (Array.isArray(q.permittedLanguages) && q.permittedLanguages.length) {
    return langs.filter((l) => q.permittedLanguages.includes(l));
  }
  return langs;
}

/**
 * Filter questions by exam, paper/category, subject, topic, difficulty, language, and PYQ flag.
 */
export function filterQuestions({
  examId = null,
  paperId = null,
  subjectId = null,
  topic = null,
  difficulty = 'all',
  lang = null,
  pyqOnly = false,
  year = null,
  includeNeedsReview = false,
} = {}) {
  return questionBank.all.filter((q) => {
    if (!includeNeedsReview && q.needsReview) return false;
    if (examId && !q.exams.includes(examId)) return false;
    if (paperId && Array.isArray(q.papers) && q.papers.length && !q.papers.includes(paperId)) return false;
    if (subjectId && subjectId !== 'all' && q.subject !== subjectId) return false;
    if (topic && topic !== 'all') {
      const qTopic = typeof q.topic === 'string' ? q.topic : (q.topic?.en || q.topic?.ml || '');
      if (qTopic !== topic) return false;
    }
    if (difficulty && difficulty !== 'all' && difficulty !== 'progressive' && difficulty !== 'mixed') {
      if ((q.difficulty || 'medium') !== difficulty) return false;
    }
    if (lang && !getAvailableLanguages(q).includes(lang)) return false;
    if (pyqOnly && !q.isPYQ) return false;
    if (year && year !== 'all' && String(q.year) !== String(year)) return false;
    return true;
  });
}

/**
 * List unique topics with question counts for an exam + optional subject.
 */
export function getTopicsFor(examId, subjectId = null, lang = null) {
  const pool = filterQuestions({ examId, subjectId, lang });
  const map = new Map();
  for (const q of pool) {
    const key = typeof q.topic === 'string' ? q.topic : (q.topic?.en || q.topic?.ml || 'General');
    const label = typeof q.topic === 'object' ? q.topic : { en: key, ml: key };
    const prev = map.get(key) || { key, label, count: 0 };
    prev.count += 1;
    map.set(key, prev);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const DIFF_RANK = { easy: 0, medium: 1, hard: 2 };

/**
 * Intelligent selection:
 * 1. Unseen questions come first (lowest seen count).
 * 2. Avoid repeating passage families in the same session.
 * 3. Optional Easy -> Medium -> Hard progression (in blocks of 10 for unlimited sessions).
 */
export function selectQuestions(pool, count, seenMap = {}, { progressive = true, endless = false, originalOrder = false } = {}) {
  if (!pool.length) return [];
  if (originalOrder) {
    const sorted = pool.slice().sort((a, b) => (a.originalNumber || 9999) - (b.originalNumber || 9999));
    return count ? sorted.slice(0, count) : sorted;
  }

  const ranked = pool
    .map((q) => ({ q, score: (seenMap[q.id] || 0) + Math.random() * 0.85 }))
    .sort((a, b) => a.score - b.score)
    .map((x) => x.q);

  const picked = [];
  const deferred = [];
  const usedFamilies = new Set();

  for (const q of ranked) {
    if (q._family && usedFamilies.has(q._family)) {
      deferred.push(q);
      continue;
    }
    if (q._family) usedFamilies.add(q._family);
    picked.push(q);
  }

  const combined = picked.concat(deferred);
  const chosen = count && count > 0 ? combined.slice(0, count) : combined;

  if (!progressive) return shuffleArray(chosen);

  if (!endless) {
    return shuffleArray(chosen).sort((a, b) => (DIFF_RANK[a.difficulty] ?? 1) - (DIFF_RANK[b.difficulty] ?? 1));
  }

  // Endless mode: progress easy -> hard in balanced blocks of 10
  const out = [];
  const BLOCK = 10;
  for (let i = 0; i < chosen.length; i += BLOCK) {
    const slice = shuffleArray(chosen.slice(i, i + BLOCK));
    slice.sort((a, b) => (DIFF_RANK[a.difficulty] ?? 1) - (DIFF_RANK[b.difficulty] ?? 1));
    out.push(...slice);
  }
  return out;
}

/**
 * Prepare a question instance for rendering in a session, preserving option order across language switches.
 */
export function buildQuizItem(q, lang, fixedOrder = null, allowShuffle = true) {
  const avail = getAvailableLanguages(q);
  const activeLang = avail.includes(lang) ? lang : (avail[0] || 'en');
  const content = q[activeLang] || q.en || q.ml;
  const correctIdx = LETTERS.indexOf(q.answer);

  let order = fixedOrder;
  if (!order) {
    order = [0, 1, 2, 3];
    const shouldProtect =
      !allowShuffle ||
      q.noShuffle ||
      q.questionType === 'assertion-reason' ||
      q.questionType === 'statement' ||
      content.options.some((opt) => NO_SHUFFLE_REGEX.test(String(opt)));
    if (!shouldProtect) {
      order = shuffleArray(order);
    }
  }

  const options = order.map((origIdx, displayIdx) => ({
    letter: LETTERS[displayIdx],
    origIdx,
    text: String(content.options[origIdx]),
    correct: origIdx === correctIdx,
  }));

  return {
    id: q.id,
    raw: q,
    lang: activeLang,
    availableLanguages: avail,
    order,
    question: content.question,
    options,
    hint: content.hint || '',
    explanation: content.explanation || '',
    source: q.source || '',
    sourceUrl: q.sourceUrl || '',
    credit: q.credit || q.source || '',
    isPYQ: Boolean(q.isPYQ),
    year: q.year || null,
    session: q.session || '',
    verified: Boolean(q.verified),
    topic: q.topic || 'General',
    subject: q.subject,
    difficulty: q.difficulty || 'medium',
  };
}

export function getLoadedSourcesSummary() {
  const map = new Map();
  for (const q of questionBank.all) {
    const name = q.source || 'PREPSPHERE Syllabus-Based Model Questions';
    const prev = map.get(name) || { name, count: 0, url: q.sourceUrl || '', isPYQ: Boolean(q.isPYQ) };
    prev.count += 1;
    if (!prev.url && q.sourceUrl) prev.url = q.sourceUrl;
    map.set(name, prev);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}
