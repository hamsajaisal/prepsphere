// PREPSPHERE Offline Smart Tips & Weak-Area Coaching Engine
// 100% on-device — uses existing local progress (wrong, guessed, time) with preloaded tips.json.

import { t, pick } from './i18n.js';
import { getState, updateSettings, setTipStatus, toggleSaveTip, getTipRecord, incrementTipsSeen } from './storage.js';
import { questionBank } from './questions.js';
import { getExamById } from './exams.js';
import { announce, escapeHTML } from './a11y.js';

export const SLOW_QUESTION_MS = 60000; // > 60s per question flags a speed/time weakness

let cachedTips = [];
let tipsLoaded = false;
const seenInCurrentSession = new Set();
let justTurnedOffTips = false;

export function areSmartTipsEnabled() {
  return getState().settings?.showSmartTips !== false;
}

export function recordTipShownOnce(tipId) {
  if (!tipId || !areSmartTipsEnabled()) return;
  if (seenInCurrentSession.has(tipId)) return;
  seenInCurrentSession.add(tipId);
  incrementTipsSeen();
}

export function shouldShowTipsCheckin() {
  const s = getState().settings || {};
  return s.showSmartTips !== false && !s.tipsPromptDismissed && (s.tipsSeenCount || 0) >= 2;
}

export function consumeJustTurnedOffNotice() {
  return justTurnedOffTips;
}

export function clearJustTurnedOffNotice() {
  justTurnedOffTips = false;
}

export function renderTipsCheckinHTML() {
  if (!shouldShowTipsCheckin()) return '';
  return `
    <div class="alert alert-info tip-checkin-box" role="region" aria-label="${escapeHTML(t('tips.checkinQuestion'))}">
      <div class="row-between" style="gap: 10px; flex-wrap: wrap;">
        <span style="font-weight: 600;">${escapeHTML(t('tips.checkinQuestion'))}</span>
        <div class="row" style="gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn btn-sm btn-primary" data-tips-checkin="continue">${escapeHTML(t('tips.continueTipsBtn'))}</button>
          <button type="button" class="btn btn-sm" data-tips-checkin="turn-off">${escapeHTML(t('tips.turnOffTipsBtn'))}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderTipsTurnedOffNoticeHTML() {
  if (!justTurnedOffTips || areSmartTipsEnabled()) return '';
  return `
    <div class="alert alert-info" role="status" aria-live="polite">
      <div class="row-between" style="gap: 10px; flex-wrap: wrap;">
        <span>${escapeHTML(t('tips.turnedOffNotice'))}</span>
        <button type="button" class="btn btn-sm btn-primary" data-tips-checkin="turn-on">${escapeHTML(t('tips.turnBackOnBtn'))}</button>
      </div>
    </div>
  `;
}

export async function loadTips() {
  if (tipsLoaded && cachedTips.length) return cachedTips;
  try {
    const res = await fetch('data/study/tips.json');
    if (!res.ok) throw new Error('Could not load tips.json');
    const data = await res.json();
    cachedTips = Array.isArray(data) ? data : [];
    tipsLoaded = true;
  } catch (err) {
    console.warn('Tips file could not be loaded:', err);
    cachedTips = [];
  }
  return cachedTips;
}

export function getAllTips() {
  return cachedTips;
}

export function isTipHiddenNow(tipId) {
  const rec = getTipRecord(tipId);
  if (rec.status === 'understood') return true;
  if (rec.status === 'later' && rec.snoozeUntil && rec.snoozeUntil > Date.now()) return true;
  return false;
}

/**
 * Determine primary mistake reason for an area: 'wrong' | 'guessed' | 'slow'
 */
export function determinePrimaryReason({ wrongCount = 0, guessedCount = 0, slowCount = 0 }) {
  if (wrongCount >= guessedCount && wrongCount >= slowCount && wrongCount > 0) return 'wrong';
  if (guessedCount >= slowCount && guessedCount > 0) return 'guessed';
  if (slowCount > 0) return 'slow';
  return 'wrong';
}

/**
 * Return localized badge & short coaching advice for a mistake reason (Feature #1).
 */
export function getReasonAdvice(reason) {
  if (reason === 'guessed') {
    return {
      badge: t('tips.reasonGuessed'),
      advice: t('tips.adviceGuessed'),
      badgeClass: 'badge-warning',
    };
  }
  if (reason === 'slow') {
    return {
      badge: t('tips.reasonSlow'),
      advice: t('tips.adviceSlow'),
      badgeClass: 'badge-primary',
    };
  }
  return {
    badge: t('tips.reasonWrong'),
    advice: t('tips.adviceWrong'),
    badgeClass: 'badge-error',
  };
}

/**
 * Build a rich bilingual search text for a question (English + Malayalam question, options, explanation, topic)
 * so keyword matching finds the exact concept (e.g., Vygotsky, Binary, Sandhi, LCM) regardless of display language.
 */
export function buildQuestionSearchText(qOrItem) {
  if (!qOrItem) return '';
  const full = qOrItem.en || qOrItem.ml
    ? qOrItem
    : questionBank.all.find((q) => q.id === qOrItem.id) || qOrItem;

  const parts = [];
  if (full.topic) {
    if (typeof full.topic === 'object') {
      if (full.topic.en) parts.push(full.topic.en);
      if (full.topic.ml) parts.push(full.topic.ml);
    } else {
      parts.push(String(full.topic));
    }
  }
  for (const lang of ['en', 'ml']) {
    const blk = full[lang];
    if (!blk) continue;
    if (blk.question) parts.push(blk.question);
    if (Array.isArray(blk.options)) parts.push(blk.options.join(' '));
    if (blk.explanation) parts.push(blk.explanation);
  }
  if (qOrItem.question) parts.push(qOrItem.question);
  if (qOrItem.explanation) parts.push(qOrItem.explanation);
  return parts.join(' ').toLowerCase();
}

function stableHash(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Analyze overall user progress across all studied questions to find weak topics
 * with mistake reasons (wrong / guessed / slow). Automatically reduces priority as user improves.
 */
export function analyzeWeakAreas({ maxAreas = 4, examId = null } = {}) {
  const state = getState();
  const qById = new Map(questionBank.all.map((q) => [q.id, q]));
  const areaMap = new Map();

  const studiedIds = new Set([
    ...Object.keys(state.srs || {}),
    ...Object.keys(state.wrong || {}),
    ...Object.keys(state.seen || {}),
  ]);

  for (const id of studiedIds) {
    const q = qById.get(id);
    if (!q) continue;
    const qExamId = (Array.isArray(q.exams) && q.exams[0]) || null;
    if (examId && qExamId !== examId) continue;

    const topicEn = (q.topic && typeof q.topic === 'object' ? q.topic.en : q.topic) || q.subject;
    const topicLabel = pick(q.topic) || q.subject;
    const key = `${qExamId || 'any'}::${q.subject}::${topicEn}`;

    const row = areaMap.get(key) || {
      key,
      examId: qExamId,
      subject: q.subject,
      topicEn,
      topicLabel,
      total: 0,
      wrongCount: 0,
      guessedCount: 0,
      slowCount: 0,
      struggling: 0,
      masteredCount: 0,
      totalAvgMs: 0,
      timedCount: 0,
      questionIds: [],
      strugglingIds: [],
    };

    const srs = state.srs?.[id];
    const wrongRec = state.wrong?.[id];
    const timeRec = state.questionTime?.[id];

    const isWrong = Boolean((wrongRec && wrongRec.count > 0) || (srs && srs.reps === 0));
    const isGuessed = Boolean(srs && srs.guessed);
    const isSlow = Boolean(timeRec && timeRec.avgMs > SLOW_QUESTION_MS);
    const isMastered = Boolean(!isWrong && !isGuessed && srs && srs.reps >= 2);

    row.total += 1;
    if (isWrong) row.wrongCount += 1;
    if (isGuessed) row.guessedCount += 1;
    if (isSlow) row.slowCount += 1;
    if (isWrong || isGuessed || isSlow) {
      row.struggling += 1;
      row.strugglingIds.push(id);
    }
    if (isMastered) row.masteredCount += 1;
    if (timeRec && timeRec.avgMs > 0) {
      row.totalAvgMs += timeRec.avgMs;
      row.timedCount += 1;
    }
    row.questionIds.push(id);
    areaMap.set(key, row);
  }

  return [...areaMap.values()]
    .filter((r) => r.struggling > 0)
    .map((r) => {
      const avgSec = r.timedCount ? Math.round((r.totalAvgMs / r.timedCount) / 1000) : 0;
      const struggleRatio = r.struggling / Math.max(1, r.total);
      const masteryPenalty = (r.masteredCount / Math.max(1, r.total)) * 0.45;
      // Score rises with wrong/guess/slow ratio and decreases as user masters questions in this topic
      const weaknessScore = Math.max(
        0,
        (r.wrongCount * 1.4 + r.guessedCount * 1.0 + r.slowCount * 0.8) / Math.max(1, r.total) - masteryPenalty
      );
      const improving = r.masteredCount > 0 && r.masteredCount >= r.struggling;
      const sampleSearchText = r.strugglingIds
        .slice(0, 6)
        .map((qid) => buildQuestionSearchText(qById.get(qid)))
        .join(' ');
      return {
        ...r,
        avgSec,
        struggleRatio,
        weaknessScore,
        improving,
        sampleSearchText,
        primaryReason: determinePrimaryReason(r),
      };
    })
    .filter((r) => r.weaknessScore > 0.15)
    .sort((a, b) => b.weaknessScore - a.weaknessScore || b.struggling - a.struggling)
    .slice(0, maxAreas);
}

/**
 * Analyze weaknesses from a just-finished quiz session (Practice or Mock).
 */
export function analyzeSessionWeaknesses(items, answers, { maxAreas = 3 } = {}) {
  const areaMap = new Map();

  items.forEach((it, idx) => {
    const a = answers[idx];
    if (!a || a.selectedDisplayIdx === null) return;
    const isWrong = !a.firstAttemptCorrect || !a.finalCorrect;
    const isGuessed = Boolean(a.guessed);
    const isSlow = Boolean(a.timeMs && a.timeMs > SLOW_QUESTION_MS);
    if (!isWrong && !isGuessed && !isSlow) return;

    const qObj = questionBank.all.find((q) => q.id === it.id);
    const examId = (qObj && Array.isArray(qObj.exams) && qObj.exams[0]) || null;
    const subject = it.subject || qObj?.subject || 'general';
    const topicEn = (it.topic && typeof it.topic === 'object' ? it.topic.en : it.topic) || subject;
    const topicLabel = pick(it.topic) || subject;
    const key = `${examId || 'any'}::${subject}::${topicEn}`;

    const row = areaMap.get(key) || {
      key,
      examId,
      subject,
      topicEn,
      topicLabel,
      wrongCount: 0,
      guessedCount: 0,
      slowCount: 0,
      struggling: 0,
      searchChunks: [],
    };

    if (isWrong) row.wrongCount += 1;
    if (isGuessed) row.guessedCount += 1;
    if (isSlow) row.slowCount += 1;
    row.struggling += 1;
    if (row.searchChunks.length < 6) {
      row.searchChunks.push(buildQuestionSearchText(qObj || it));
    }
    areaMap.set(key, row);
  });

  return [...areaMap.values()]
    .map((r) => ({
      ...r,
      sampleSearchText: r.searchChunks.join(' '),
      primaryReason: determinePrimaryReason(r),
    }))
    .sort((a, b) => (b.wrongCount * 2 + b.guessedCount + b.slowCount) - (a.wrongCount * 2 + a.guessedCount + a.slowCount))
    .slice(0, maxAreas);
}

/**
 * Match the best 1–N tips for a given exam, subject, topic text, actual question text, and mistake reason.
 * Strongly prioritizes keywords found inside the actual question/options/explanation so coaching is question-specific.
 */
export function getTipsForContext({
  examId = null,
  subject = null,
  topicText = '',
  questionText = '',
  seed = '',
  reason = 'wrong',
  limit = 2,
  includeDismissed = false,
  excludeIds = [],
} = {}) {
  if (!cachedTips.length) return [];
  const lowerTopic = String(topicText || '').toLowerCase();
  const lowerQ = String(questionText || '').toLowerCase();
  const excluded = new Set(excludeIds);
  const seedNum = stableHash(seed || lowerQ.slice(0, 60) || lowerTopic);

  // Generic broad keywords that appear in almost every question of a subject shouldn't outweigh specific concepts
  const BROAD_KEYWORDS = new Set([
    'cdp', 'child development', 'pedagogy', 'psychology', 'malayalam', 'english',
    'language', 'grammar', 'science', 'social', 'history', 'mathematics', 'maths',
    'reasoning', 'mathematical', 'ict', 'research', 'teaching', 'communication',
    'environment', 'higher education', 'comprehension', 'reading', 'passage',
    'data interpretation', 'di', 'gk', 'general', 'theory', 'literature', 'constitution',
  ]);

  const scored = [];
  for (let idx = 0; idx < cachedTips.length; idx += 1) {
    const tip = cachedTips[idx];
    if (excluded.has(tip.id)) continue;
    if (!includeDismissed && isTipHiddenNow(tip.id)) continue;

    // Exam filter (if examId provided, prefer same exam or universal 'all')
    if (examId && tip.examId !== 'all' && tip.examId !== examId) continue;

    let score = 0;

    // Exact subject match gets base boost
    if (subject && tip.subject === subject) {
      score += 10;
    } else if (tip.subject === 'all') {
      // Exam-wide general strategy tip (especially useful for guessed/slow)
      score += 2;
    } else if (subject) {
      // Different subject within same exam -> skip
      continue;
    }

    // Keyword matching: specific concepts inside the actual question text get top priority!
    let specificQuestionHits = 0;
    if (Array.isArray(tip.topicKeywords)) {
      for (const kw of tip.topicKeywords) {
        const k = String(kw || '').toLowerCase().trim();
        if (!k) continue;
        const isBroad = BROAD_KEYWORDS.has(k);
        if (lowerQ && lowerQ.includes(k)) {
          score += isBroad ? 2 : 18;
          if (!isBroad) specificQuestionHits += 1;
        } else if (lowerTopic && lowerTopic.includes(k)) {
          score += isBroad ? 2 : 8;
        }
      }
    }

    // Also check if distinct Malayalam/English title words appear directly in the question text
    if (lowerQ && specificQuestionHits === 0) {
      const titleWords = `${tip.title?.en || ''} ${tip.title?.ml || ''}`
        .toLowerCase()
        .split(/[\s,.:;!?()\-–—'"]+/)
        .filter((w) => w.length >= 5 && !BROAD_KEYWORDS.has(w));
      let titleHits = 0;
      for (const w of titleWords) {
        if (lowerQ.includes(w)) {
          titleHits += 1;
          if (titleHits >= 2) break;
        }
      }
      score += titleHits * 7;
    }

    // Mistake reason match (Feature #1)
    if (reason && Array.isArray(tip.mistakeTypes) && tip.mistakeTypes.includes(reason)) {
      score += tip.subject === 'all' ? 5 : 3;
    }

    if (score > 0) {
      // Deterministic tie-breaker so tied subject tips vary across different questions instead of repeating #1
      const tieBreak = ((idx * 31 + seedNum) % 97) / 1000;
      scored.push({ tip, score: score + tieBreak });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.tip);
}

/**
 * Gather up to `count` questions for focused Weak-Topic Quick Practice (Feature #3).
 * Prioritizes wrong/struggling questions in that topic, then other questions in that topic/subject.
 */
export function getWeakTopicPracticeQuestions({ examId = null, subject = null, topicEn = null, count = 10 } = {}) {
  const state = getState();
  const matchesExam = (q) => !examId || (Array.isArray(q.exams) && q.exams.includes(examId));
  const getTopicEn = (q) => (q.topic && typeof q.topic === 'object' ? q.topic.en : q.topic) || '';

  const exactTopic = questionBank.all.filter(
    (q) => matchesExam(q) && (!subject || q.subject === subject) && (!topicEn || getTopicEn(q) === topicEn)
  );
  const sameSubject = questionBank.all.filter(
    (q) => matchesExam(q) && (!subject || q.subject === subject)
  );

  const prioritize = (list) => {
    const wrong = [];
    const guessedOrSlow = [];
    const unseen = [];
    const rest = [];
    for (const q of list) {
      if (state.wrong?.[q.id]?.count > 0) wrong.push(q);
      else if (state.srs?.[q.id]?.guessed || (state.questionTime?.[q.id]?.avgMs > SLOW_QUESTION_MS)) guessedOrSlow.push(q);
      else if (!state.seen?.[q.id]) unseen.push(q);
      else rest.push(q);
    }
    const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);
    return [...shuffle(wrong), ...shuffle(guessedOrSlow), ...shuffle(unseen), ...shuffle(rest)];
  };

  const picked = [];
  const used = new Set();
  for (const q of [...prioritize(exactTopic), ...prioritize(sameSubject)]) {
    if (used.has(q.id)) continue;
    used.add(q.id);
    picked.push(q);
    if (picked.length >= count) break;
  }
  return picked;
}

/**
 * Helper: human-readable subject name for a tip
 */
export function getTipSubjectLabel(tip) {
  if (!tip) return '';
  if (tip.subject === 'all') return t('tips.generalStrategyLabel');
  const exam = getExamById(tip.examId);
  const subj = exam?.subjects?.find((s) => s.id === tip.subject);
  return subj ? pick(subj.name) : tip.subject;
}

/**
 * Render an accessible, flashcard-style Smart Tip card with:
 * - "Understood / മനസ്സിലായി"
 * - "Show Later / പിന്നെ കാണിക്കൂ"
 * - "Save / സേവ്" (Tips Book)
 */
export function renderTipCardHTML(tip, { reason = null, compact = false, showSubject = true, showStatusBadge = false } = {}) {
  if (!tip) return '';
  const rec = getTipRecord(tip.id);
  const subjectLabel = getTipSubjectLabel(tip);
  const reasonInfo = reason ? getReasonAdvice(reason) : null;
  const titleText = pick(tip.title);
  const trickText = pick(tip.trick);
  const exampleText = pick(tip.example);
  const sourceText = pick(tip.source);

  const statusPill = showStatusBadge && rec.status
    ? `<span class="badge ${rec.status === 'understood' ? 'badge-success' : 'badge-warning'}">${
        rec.status === 'understood' ? `✓ ${escapeHTML(t('tips.statusUnderstood'))}` : `⏰ ${escapeHTML(t('tips.statusLater'))}`
      }</span>`
    : '';

  return `
    <article class="tip-card ${compact ? 'tip-card-compact' : ''}" data-tip-id="${escapeHTML(tip.id)}" aria-label="${escapeHTML(t('tips.cardAriaLabel', { title: titleText }))}">
      <div class="row-between" style="gap: 8px; flex-wrap: wrap; margin-bottom: 6px;">
        <div class="row" style="gap: 6px; flex-wrap: wrap;">
          <span class="badge badge-primary">💡 ${escapeHTML(t('tips.tipBadge'))}</span>
          ${showSubject && subjectLabel ? `<span class="badge">${escapeHTML(subjectLabel)}</span>` : ''}
          ${reasonInfo ? `<span class="badge ${reasonInfo.badgeClass}">${escapeHTML(reasonInfo.badge)}</span>` : ''}
          ${statusPill}
        </div>
        <button type="button" class="btn btn-sm" data-tip-action="save" data-tip-id="${escapeHTML(tip.id)}" aria-pressed="${Boolean(rec.saved)}">
          ${rec.saved ? `★ ${escapeHTML(t('tips.savedBtn'))}` : `☆ ${escapeHTML(t('tips.saveBtn'))}`}
        </button>
      </div>

      <h3 class="tip-card-title">${escapeHTML(titleText)}</h3>
      <p class="tip-card-body">${escapeHTML(trickText)}</p>

      ${exampleText ? `
        <div class="tip-example" role="note">
          ${escapeHTML(exampleText)}
        </div>
      ` : ''}

      ${sourceText && !compact ? `<p class="field-hint" style="margin: 6px 0 0;">${escapeHTML(sourceText)}</p>` : ''}

      <div class="row tip-card-actions" style="margin-top: 10px;">
        <button type="button" class="btn btn-sm ${rec.status === 'understood' ? 'btn-secondary' : 'btn-primary'}" data-tip-action="understood" data-tip-id="${escapeHTML(tip.id)}" aria-pressed="${rec.status === 'understood'}">
          ✓ ${escapeHTML(t('tips.understoodBtn'))}
        </button>
        <button type="button" class="btn btn-sm" data-tip-action="later" data-tip-id="${escapeHTML(tip.id)}" aria-pressed="${rec.status === 'later'}">
          ⏰ ${escapeHTML(t('tips.laterBtn'))}
        </button>
      </div>
    </article>
  `;
}

/**
 * Wire click listeners for all tip action buttons inside a container.
 */
export function wireTipCardActions(container, { onUpdate } = {}) {
  container.querySelectorAll('[data-tip-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tipId = btn.dataset.tipId;
      const action = btn.dataset.tipAction;
      if (!tipId || !action) return;

      if (action === 'understood') {
        const cur = getTipRecord(tipId).status;
        setTipStatus(tipId, cur === 'understood' ? null : 'understood');
        announce(cur === 'understood' ? t('tips.announceRestored') : t('tips.announceUnderstood'));
      } else if (action === 'later') {
        setTipStatus(tipId, 'later', 3);
        announce(t('tips.announceLater'));
      } else if (action === 'save') {
        const saved = toggleSaveTip(tipId);
        announce(saved ? t('tips.announceSaved') : t('tips.announceUnsaved'));
      }

      if (typeof onUpdate === 'function') {
        onUpdate({ tipId, action });
      }
    });
  });

  container.querySelectorAll('[data-tips-checkin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.dataset.tipsCheckin;
      if (choice === 'continue') {
        updateSettings({ tipsPromptDismissed: true });
        justTurnedOffTips = false;
        announce(t('tips.announceContinue'));
      } else if (choice === 'turn-off') {
        updateSettings({ showSmartTips: false, tipsPromptDismissed: true });
        justTurnedOffTips = true;
        announce(t('tips.turnedOffNotice'));
      } else if (choice === 'turn-on') {
        updateSettings({ showSmartTips: true });
        justTurnedOffTips = false;
        announce(t('tips.announceTurnedOn'));
      }
      if (typeof onUpdate === 'function') {
        onUpdate({ action: choice });
      }
    });
  });
}
