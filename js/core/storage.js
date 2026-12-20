// PREPSPHERE On-Device Storage, Session Recovery, and Backup/Restore
// 100% private on-device storage — no account or external server required.

const STORAGE_KEY = 'prepsphere_state_v1';
const LEGACY_STORAGE_KEY = 'lakshyam_state_v1';

function createDefaultState() {
  return {
    version: 1,
    settings: {
      uiLang: 'en',
      theme: 'light',          // 'light' | 'dark' | 'high-contrast'
      fontSize: 'normal',      // 'small' | 'normal' | 'large' | 'xlarge'
      mode: 'engaging',        // 'engaging' | 'minimal' | 'exam'
      reducedMotion: false,
      soundEffects: true,
      vibration: true,
      readAloud: false,        // Disabled by default per Section 18
      preferredExam: 'kerala-psc',
      preferredQuestionLang: 'en',
      confidenceTracking: false,
      autoAdvance: false,
      showSmartTips: true,
      tipsPromptDismissed: false,
      tipsSeenCount: 0,
    },
    stats: {
      totalAttempted: 0,
      totalFirstAttemptCorrect: 0,
      totalCorrect: 0,
      totalTimeMs: 0,
      streakDays: 0,
      lastStudyDate: null,     // YYYY-MM-DD
    },
    seen: {},                  // questionId -> count
    wrong: {},                 // questionId -> { count, lastWrongAt }
    srs: {},                   // questionId -> { intervalDays, ease, nextReviewAt, reps, guessed }
    bookmarks: [],             // array of questionIds
    reportedIssues: [],        // { questionId, note, createdAt }
    history: [],               // past practice & mock sessions
    studyPlan: null,           // offline study planner data
    flashcardStatus: {},       // cardId -> 'known' | 'revise'
    tipStatus: {},             // tipId -> { status: 'understood'|'later'|null, snoozeUntil: number|null, saved: boolean, updatedAt: number }
    questionTime: {},          // questionId -> { avgMs, attempts }
    achievements: [],          // unlocked achievement ids
    activeSession: null,       // unfinished practice or mock session for recovery
    downloadedPacks: ['psc-general', 'ktet-general', 'set-paper1', 'ugc-net-paper1'],
  };
}

let state = createDefaultState();

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      state = createDefaultState();
      return state;
    }
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    state = {
      ...def,
      ...parsed,
      settings: { ...def.settings, ...(parsed.settings || {}) },
      stats: { ...def.stats, ...(parsed.stats || {}) },
    };
  } catch (err) {
    console.warn('Could not load saved state, starting fresh:', err);
    state = createDefaultState();
  }
  return state;
}

export function getState() {
  return state;
}

export function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  applyVisualSettings();
  persistState();
}

export function applyVisualSettings() {
  const s = state.settings;
  const root = document.documentElement;
  root.setAttribute('data-theme', s.theme || 'light');
  root.setAttribute('data-font-size', s.fontSize || 'normal');
  root.setAttribute('data-mode', s.mode || 'engaging');
  root.setAttribute('data-reduced-motion', String(Boolean(s.reducedMotion)));
}

export function recordStudyDay() {
  const today = new Date().toISOString().slice(0, 10);
  const last = state.stats.lastStudyDate;
  if (last === today) return;
  if (last) {
    const diffMs = new Date(today) - new Date(last);
    const diffDays = Math.round(diffMs / 86400000);
    state.stats.streakDays = diffDays === 1 ? (state.stats.streakDays || 0) + 1 : 1;
  } else {
    state.stats.streakDays = 1;
  }
  state.stats.lastStudyDate = today;
  persistState();
}

/**
 * Record an answer attempt and update seen counts, wrong counts, and offline SM-2 spaced repetition.
 */
export function recordAnswerOutcome({ questionId, firstAttemptCorrect, finalCorrect, timeMs, guessed = false }) {
  state.seen[questionId] = (state.seen[questionId] || 0) + 1;
  state.stats.totalAttempted += 1;
  if (firstAttemptCorrect) state.stats.totalFirstAttemptCorrect += 1;
  if (finalCorrect) state.stats.totalCorrect += 1;
  state.stats.totalTimeMs += Math.max(0, Math.min(timeMs || 0, 600000));

  // Track per-question average response time for slow-topic detection
  const clampedMs = Math.max(0, Math.min(timeMs || 0, 600000));
  if (clampedMs > 0) {
    if (!state.questionTime || typeof state.questionTime !== 'object') state.questionTime = {};
    const prevT = state.questionTime[questionId] || { avgMs: 0, attempts: 0 };
    const nextAttempts = prevT.attempts + 1;
    const nextAvg = Math.round(((prevT.avgMs * prevT.attempts) + clampedMs) / nextAttempts);
    state.questionTime[questionId] = { avgMs: nextAvg, attempts: nextAttempts };
  }

  if (!firstAttemptCorrect) {
    const prev = state.wrong[questionId] || { count: 0 };
    state.wrong[questionId] = { count: prev.count + 1, lastWrongAt: Date.now() };
  } else if (state.wrong[questionId] && !guessed) {
    // Reduce wrong priority gradually when answered correctly on first attempt confidently
    state.wrong[questionId].count = Math.max(0, state.wrong[questionId].count - 1);
    if (state.wrong[questionId].count === 0) delete state.wrong[questionId];
  }

  // Offline SM-2 Spaced Repetition update
  const prevSrs = state.srs[questionId] || { intervalDays: 1, ease: 2.5, reps: 0 };
  let { intervalDays, ease, reps } = prevSrs;
  const quality = !firstAttemptCorrect ? 1 : guessed ? 3 : 5;
  if (quality < 3) {
    reps = 0;
    intervalDays = 1;
  } else {
    reps += 1;
    if (reps === 1) intervalDays = guessed ? 1 : 2;
    else if (reps === 2) intervalDays = guessed ? 3 : 6;
    else intervalDays = Math.round(intervalDays * ease);
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  state.srs[questionId] = {
    intervalDays,
    ease: Number(ease.toFixed(2)),
    reps,
    guessed: Boolean(guessed),
    nextReviewAt: Date.now() + intervalDays * 86400000,
  };

  recordStudyDay();
  persistState();
}

export function toggleBookmark(questionId) {
  const idx = state.bookmarks.indexOf(questionId);
  if (idx >= 0) {
    state.bookmarks.splice(idx, 1);
    persistState();
    return false;
  }
  state.bookmarks.push(questionId);
  persistState();
  return true;
}

export function isBookmarked(questionId) {
  return state.bookmarks.includes(questionId);
}

export function setTipStatus(tipId, status, snoozeDays = 3) {
  if (!state.tipStatus || typeof state.tipStatus !== 'object') state.tipStatus = {};
  const prev = state.tipStatus[tipId] || { status: null, snoozeUntil: null, saved: false };
  const next = {
    ...prev,
    status: status || null,
    snoozeUntil: status === 'later' ? Date.now() + snoozeDays * 86400000 : null,
    updatedAt: Date.now(),
  };
  state.tipStatus[tipId] = next;
  persistState();
  return next;
}

export function toggleSaveTip(tipId) {
  if (!state.tipStatus || typeof state.tipStatus !== 'object') state.tipStatus = {};
  const prev = state.tipStatus[tipId] || { status: null, snoozeUntil: null, saved: false };
  const next = {
    ...prev,
    saved: !prev.saved,
    updatedAt: Date.now(),
  };
  state.tipStatus[tipId] = next;
  persistState();
  return next.saved;
}

export function getTipRecord(tipId) {
  return (state.tipStatus && state.tipStatus[tipId]) || { status: null, snoozeUntil: null, saved: false };
}

export function incrementTipsSeen() {
  state.settings.tipsSeenCount = (state.settings.tipsSeenCount || 0) + 1;
  persistState();
  return state.settings.tipsSeenCount;
}

export function saveHistoryEntry(entry) {
  state.history.unshift({
    id: `sess-${Date.now()}`,
    finishedAt: new Date().toISOString(),
    ...entry,
  });
  if (state.history.length > 200) state.history.length = 200;
  persistState();
}

export function saveActiveSession(sessionData) {
  state.activeSession = sessionData;
  persistState();
}

export function clearActiveSession() {
  state.activeSession = null;
  persistState();
}

export function reportQuestionIssue(questionId, note) {
  state.reportedIssues.push({
    questionId,
    note: String(note || '').trim(),
    createdAt: new Date().toISOString(),
  });
  persistState();
}

export function exportBackupJSON() {
  return JSON.stringify(
    {
      app: 'PREPSPHERE',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function importBackupJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  const incoming = parsed?.data || parsed;
  if (!incoming || typeof incoming !== 'object' || !incoming.settings) {
    throw new Error('Invalid PREPSPHERE backup file.');
  }
  const def = createDefaultState();
  state = {
    ...def,
    ...incoming,
    settings: { ...def.settings, ...(incoming.settings || {}) },
    stats: { ...def.stats, ...(incoming.stats || {}) },
  };
  applyVisualSettings();
  persistState();
  return state;
}

export function resetAllProgress() {
  const keepSettings = { ...state.settings };
  state = createDefaultState();
  state.settings = keepSettings;
  persistState();
  return state;
}
