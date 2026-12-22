// PREPSPHERE Shared Accessible Quiz & Mock Examination Runner
// Powers: Practice Mode, Mock Exam Mode, PYQ Mode, Smart Revision, and Challenges.
// Key Universal Design features:
// - Automatic focus on every new question and on the Result heading at the end.
// - Never relies on colour alone (text labels + semantic states).
// - Preserves option order when switching question language mid-question.
// - First-attempt accuracy tracked separately from second-attempt accuracy.
// - Non-intrusive 15-question source attribution in Practice Mode (never during Mock Exam).
// - Accessible Question Palette and non-spamming Timer in Mock Exam Mode.

import { t, pick } from '../core/i18n.js';
import { announce, moveFocus, openModal, escapeHTML, restoreFocus } from '../core/a11y.js';
import { buildQuizItem, figureHTML, LETTERS } from '../core/questions.js';
import { calculateOfficialScore, getExamById } from '../core/exams.js';
import {
  getState,
  recordAnswerOutcome,
  toggleBookmark,
  isBookmarked,
  saveHistoryEntry,
  saveActiveSession,
  clearActiveSession,
  reportQuestionIssue,
} from '../core/storage.js';
import { playTone, speakText, stopSpeaking } from '../core/sound.js';
import { setExamInProgress } from '../core/offline.js';
import {
  SLOW_QUESTION_MS,
  areSmartTipsEnabled,
  recordTipShownOnce,
  renderTipsCheckinHTML,
  renderTipsTurnedOffNoticeHTML,
  buildQuestionSearchText,
  analyzeSessionWeaknesses,
  getTipsForContext,
  getReasonAdvice,
  getWeakTopicPracticeQuestions,
  renderTipCardHTML,
  wireTipCardActions,
} from '../core/tips.js';
import { createRoughWorkPanel } from './slate.js';

export function startQuizSession(container, config) {
  const {
    mode = 'practice',        // 'practice' | 'mock' | 'pyq' | 'revision'
    title = 'Practice',
    examId = 'kerala-psc',
    paper = null,
    items: initialItems = [],
    questionLang = 'en',
    endless = false,
    confidenceEnabled = false,
    autoAdvance = false,
    durationSeconds = 0,      // > 0 for timed mock exams
    extendedTimeApplied = false,
    onExit = () => {},
    onRetry = null,
    restoredState = null,
  } = config;

  const isMock = mode === 'mock';
  const items = initialItems.map((it) => ({ ...it }));

  // Per-question runtime state
  const session = restoredState || {
    index: 0,
    startedAt: Date.now(),
    questionStartedAt: Date.now(),
    remainingSeconds: durationSeconds,
    currentLang: questionLang,
    // answers[i] = { selectedDisplayIdx, firstAttemptCorrect, finalCorrect, attempts, timeMs, guessed, locked, eliminatedDisplayIdx }
    answers: items.map(() => ({
      selectedDisplayIdx: null,
      firstAttemptCorrect: null,
      finalCorrect: null,
      attempts: 0,
      timeMs: 0,
      guessed: false,
      locked: false,
      eliminatedDisplayIdx: null,
    })),
    marked: items.map(() => false),
    batchSources: [],
    creditToastText: '',
  };

  let timerId = null;
  let autoAdvanceTimer = null;
  let slateOpen = false;
  let isSpeaking = false;
  let finished = false;
  const previousModeAttr = document.documentElement.getAttribute('data-mode');

  setExamInProgress(true);
  if (isMock) {
    document.documentElement.setAttribute('data-mode', 'exam');
  }

  function persistProgress() {
    if (finished) return;
    const answeredCount = session.answers.filter((a) => a.selectedDisplayIdx !== null).length;
    saveActiveSession({
      mode,
      title,
      examId,
      paper,
      endless,
      confidenceEnabled,
      autoAdvance,
      durationSeconds,
      extendedTimeApplied,
      questionLang: session.currentLang,
      itemIds: items.map((it) => it.id),
      itemOrders: items.map((it) => it.order),
      session,
      answeredCount,
      totalCount: items.length,
    });
  }

  function formatTime(secs) {
    const s = Math.max(0, Math.floor(secs));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function startMockTimer() {
    if (!isMock || durationSeconds <= 0) return;
    timerId = setInterval(() => {
      session.remainingSeconds -= 1;
      const pill = container.querySelector('#mock-timer-pill');
      if (pill) {
        pill.textContent = formatTime(session.remainingSeconds);
        pill.classList.toggle('warning', session.remainingSeconds <= 300 && session.remainingSeconds > 60);
        pill.classList.toggle('urgent', session.remainingSeconds <= 60);
      }
      // Screen-reader respectful milestone announcements only (never every second!)
      if (session.remainingSeconds === 600) {
        announce('10 minutes remaining in this examination.', 'polite');
      } else if (session.remainingSeconds === 300) {
        announce('5 minutes remaining in this examination.', 'assertive');
      } else if (session.remainingSeconds === 60) {
        announce('1 minute remaining in this examination.', 'assertive');
      }
      if (session.remainingSeconds % 15 === 0) persistProgress();
      if (session.remainingSeconds <= 0) {
        clearInterval(timerId);
        announce(t('mock.timeUpBody'), 'assertive');
        finishSession(true);
      }
    }, 1000);
  }

  function cleanup() {
    if (timerId) clearInterval(timerId);
    if (autoAdvanceTimer) clearTimeout(autoAdvanceTimer);
    stopSpeaking();
    setExamInProgress(false);
    if (isMock && previousModeAttr) {
      document.documentElement.setAttribute('data-mode', previousModeAttr);
    }
  }

  function renderQuestion({ focusQuestion = true } = {}) {
    if (autoAdvanceTimer) clearTimeout(autoAdvanceTimer);
    stopSpeaking();
    isSpeaking = false;

    const idx = session.index;
    const item = items[idx];
    const ans = session.answers[idx];
    const state = getState();
    const bookmarked = isBookmarked(item.id);
    const marked = session.marked[idx];
    const total = items.length;
    const pct = Math.round(((idx + 1) / total) * 100);
    const canSwitchLang = item.availableLanguages.length > 1;
    const nextLang = item.lang === 'en' ? 'ml' : 'en';

    const progressLabel = endless
      ? t('quiz.questionNumber', { current: idx + 1 })
      : t('quiz.questionOf', { current: idx + 1, total });

    const topicText = pick(item.topic);
    const typeBadge = item.isPYQ
      ? `<span class="badge badge-primary">${t('quiz.pyqBadge')}${item.year ? ` (${item.year})` : ''}</span>`
      : `<span class="badge">${t('quiz.modelBadge')}</span>`;

    const verifyBadge = !item.verified
      ? `<span class="badge badge-warning">${t('quiz.unverifiedBadge')}</span>`
      : '';

    const diffBadge = `<span class="badge">${escapeHTML(item.difficulty)}</span>`;

    const optionsHTML = item.options
      .map((opt, optIdx) => {
        let cls = 'option-btn';
        let disabled = false;
        let stateTag = '';

        if (isMock) {
          if (ans.selectedDisplayIdx === optIdx) {
            cls += ' is-selected';
            stateTag = `<span class="option-state-tag">Selected</span>`;
          }
        } else {
          if (ans.locked) {
            disabled = true;
            if (opt.correct) {
              cls += ' is-correct';
              stateTag = `<span class="option-state-tag">✓ Correct</span>`;
            } else if (ans.selectedDisplayIdx === optIdx) {
              cls += ' is-wrong';
              stateTag = `<span class="option-state-tag">✕ Your choice</span>`;
            }
          } else if (ans.eliminatedDisplayIdx === optIdx) {
            disabled = true;
            cls += ' is-wrong';
            stateTag = `<span class="option-state-tag">✕ Try another</span>`;
          }
        }

        const ariaPressed = isMock ? `aria-pressed="${ans.selectedDisplayIdx === optIdx}"` : '';
        return `
          <li>
            <button type="button" class="${cls}" data-opt-idx="${optIdx}" ${disabled ? 'disabled' : ''} ${ariaPressed}>
              <span class="option-letter" aria-hidden="true">${opt.letter}</span>
              <span class="option-body">${escapeHTML(opt.text)}${figureHTML(opt.image, `Figure for option ${opt.letter}`)}</span>
              ${stateTag}
            </button>
          </li>
        `;
      })
      .join('');

    // Practice feedback & explanation block
    let feedbackHTML = '';
    if (!isMock) {
      if (ans.attempts === 1 && !ans.locked && item.hint) {
        feedbackHTML = `
          <div class="alert alert-warning" id="quiz-feedback" tabindex="-1">
            <strong>${t('quiz.tryAgainHint')}</strong>
            <p style="margin-top:6px; margin-bottom:0;">${escapeHTML(item.hint)}</p>
          </div>
        `;
      } else if (ans.locked) {
        const rightOpt = item.options.find((o) => o.correct);
        const alertCls = ans.finalCorrect ? 'alert-success' : 'alert-error';
        const heading = ans.finalCorrect
          ? t('quiz.correctFeedback')
          : t('quiz.incorrectFeedback', { letter: rightOpt.letter, text: rightOpt.text });

        // Show a matching trick right next to the explanation if tips are enabled and user missed, guessed, or was slow
        let inlineTipHTML = '';
        const shouldShowTip = !ans.firstAttemptCorrect || ans.guessed || (ans.timeMs && ans.timeMs > SLOW_QUESTION_MS);
        if (shouldShowTip && areSmartTipsEnabled()) {
          const tipReason = !ans.firstAttemptCorrect ? 'wrong' : ans.guessed ? 'guessed' : 'slow';
          const topicEn = (item.topic && typeof item.topic === 'object' ? item.topic.en : item.topic) || item.subject || '';
          const matched = getTipsForContext({
            examId: item.exams?.[0] || examId,
            subject: item.subject,
            topicText: topicEn,
            questionText: buildQuestionSearchText(item),
            seed: item.id,
            reason: tipReason,
            limit: 1,
          });
          if (matched.length) {
            recordTipShownOnce(matched[0].id);
            inlineTipHTML = `
              <div style="margin-top: 12px;" aria-label="${escapeHTML(t('tips.inlineTrickHeading'))}">
                <p class="field-hint" style="font-weight: 700; margin-bottom: 6px; color: var(--text-primary);">💡 ${escapeHTML(t('tips.inlineTrickHeading'))}</p>
                ${renderTipCardHTML(matched[0], { reason: tipReason, compact: true, showSubject: false })}
                ${renderTipsCheckinHTML()}
              </div>
            `;
          }
        } else if (shouldShowTip) {
          inlineTipHTML = renderTipsTurnedOffNoticeHTML();
        }

        feedbackHTML = `
          <div class="alert ${alertCls}" id="quiz-feedback" tabindex="-1">
            <strong>${escapeHTML(heading)}</strong>
            ${item.explanation ? `
              <h3 style="margin-top:10px; font-size: var(--text-base);">${t('quiz.explanationHeading')}</h3>
              <p style="margin-bottom:6px; white-space: pre-line;">${escapeHTML(item.explanation)}</p>
            ` : ''}
            ${item.source ? `<p class="field-hint" style="margin-bottom:0;"><strong>${t('quiz.sourceLabel')}:</strong> ${escapeHTML(item.source)}</p>` : ''}
          </div>
          ${inlineTipHTML}
        `;
      }
    }

    // 15-question non-intrusive credit acknowledgement in Practice Mode
    const creditBannerHTML = !isMock && session.creditToastText
      ? `<div class="alert alert-info" role="note">${escapeHTML(session.creditToastText)}</div>`
      : '';

    // Confidence toggle (optional, practice mode only)
    const confidenceHTML = !isMock && confidenceEnabled && !ans.locked
      ? `
        <div class="row" style="margin: 12px 0;" role="group" aria-label="Confidence level">
          <button type="button" class="btn btn-sm ${!ans.guessed ? 'btn-primary' : ''}" id="conf-sure-btn" aria-pressed="${!ans.guessed}">${t('quiz.confident')}</button>
          <button type="button" class="btn btn-sm ${ans.guessed ? 'btn-primary' : ''}" id="conf-guess-btn" aria-pressed="${ans.guessed}">${t('quiz.guessing')}</button>
        </div>
      `
      : '';

    // Mock Palette sidebar
    const paletteHTML = isMock
      ? `
        <aside class="card palette-card" aria-label="${t('mock.paletteHeading')}">
          <h2 style="font-size: var(--text-lg);">${t('mock.paletteHeading')}</h2>
          <div class="row" style="font-size: var(--text-xs); margin-bottom: 8px;">
            <span class="badge badge-success">${t('mock.legendAnswered')}: ${session.answers.filter((a) => a.selectedDisplayIdx !== null).length}</span>
            <span class="badge badge-warning">${t('mock.legendMarked')}: ${session.marked.filter(Boolean).length}</span>
          </div>
          <div class="palette-grid" id="mock-palette-grid">
            ${items
              .map((_, i) => {
                const isAns = session.answers[i].selectedDisplayIdx !== null;
                const isMk = session.marked[i];
                const isCur = i === idx;
                const cls = ['palette-btn', isAns ? 'answered' : '', isMk ? 'marked' : '', isCur ? 'current' : ''].filter(Boolean).join(' ');
                const statusWord = isMk ? 'marked for review' : isAns ? 'answered' : 'unanswered';
                return `<button type="button" class="${cls}" data-jump-idx="${i}" aria-label="Question ${i + 1}, ${statusWord}${isCur ? ', current' : ''}">${i + 1}</button>`;
              })
              .join('')}
          </div>
          <button type="button" class="btn btn-primary" id="palette-submit-btn" style="width:100%;">${t('mock.submitExamBtn')}</button>
        </aside>
      `
      : '';

    container.innerHTML = `
      <div class="quiz-shell ${isMock ? 'with-palette' : ''}">
        <div class="card">
          <div class="quiz-topbar">
            <div>
              <span class="field-hint">${escapeHTML(title)}</span>
              <div style="font-weight: 700;">${escapeHTML(progressLabel)}</div>
            </div>

            <div class="row">
              ${isMock && durationSeconds > 0 ? `
                <span id="mock-timer-pill" class="timer-pill" aria-label="Remaining time">${formatTime(session.remainingSeconds)}</span>
                <button type="button" class="btn btn-sm" id="check-time-btn">${t('mock.checkTimeBtn')}</button>
              ` : ''}
              ${canSwitchLang ? `
                <button type="button" class="btn btn-sm" id="switch-q-lang-btn">
                  ${nextLang === 'ml' ? 'മലയാളം' : 'English'}
                </button>
              ` : ''}
              <button type="button" class="btn btn-sm ${slateOpen ? 'btn-primary' : ''}" id="toggle-slate-btn" aria-expanded="${slateOpen}">${t('quiz.roughWork')}</button>
              ${state.settings.readAloud ? `
                <button type="button" class="btn btn-sm" id="read-aloud-btn">${t('quiz.readAloud')}</button>
              ` : ''}
            </div>
          </div>

          ${!endless ? `
            <div class="progress-track" style="margin: 12px 0;" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Session progress">
              <div class="progress-fill" style="width: ${pct}%;"></div>
            </div>
          ` : ''}

          ${creditBannerHTML}

          <div class="question-meta">
            ${typeBadge}
            ${diffBadge}
            ${topicText ? `<span class="badge">${escapeHTML(topicText)}</span>` : ''}
            ${verifyBadge}
          </div>

          <h2 id="quiz-question-text" class="question-text" tabindex="-1">${escapeHTML(item.question)}</h2>
          ${figureHTML(item.image, 'Figure for this question')}

          ${confidenceHTML}

          <ol class="options-list" aria-label="Answer choices">
            ${optionsHTML}
          </ol>

          ${feedbackHTML}

          <div id="rough-work-host"></div>

          <div class="row-between" style="margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border-subtle);">
            <div class="row">
              <button type="button" class="btn btn-sm" id="bookmark-btn" aria-pressed="${bookmarked}">
                ${bookmarked ? `★ ${t('quiz.bookmarked')}` : `☆ ${t('quiz.bookmark')}`}
              </button>
              <button type="button" class="btn btn-sm" id="mark-review-btn" aria-pressed="${marked}">
                ${marked ? t('quiz.markedReview') : t('quiz.markReview')}
              </button>
              ${!isMock ? `<button type="button" class="btn btn-sm btn-ghost" id="report-issue-btn">${t('quiz.reportIssue')}</button>` : ''}
            </div>

            <div class="row">
              <button type="button" class="btn" id="prev-q-btn" ${idx === 0 ? 'disabled' : ''}>${t('quiz.prevBtn')}</button>
              ${idx < total - 1 ? `
                <button type="button" class="btn btn-primary" id="next-q-btn">
                  ${!isMock && !ans.locked ? t('quiz.skipBtn') : t('quiz.nextBtn')}
                </button>
              ` : ''}
              <button type="button" class="btn ${idx === total - 1 ? 'btn-primary' : 'btn-secondary'}" id="finish-session-btn">
                ${isMock ? t('mock.submitExamBtn') : t('quiz.finishBtn')}
              </button>
            </div>
          </div>
          <div id="bookmark-feedback-note" class="bookmark-feedback-note hidden" role="status"></div>
        </div>

        ${paletteHTML}
      </div>
    `;

    // Bind option selection
    container.querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => handleOptionSelect(Number(btn.dataset.optIdx)));
    });

    // Confidence buttons
    const sureBtn = container.querySelector('#conf-sure-btn');
    const guessBtn = container.querySelector('#conf-guess-btn');
    if (sureBtn && guessBtn) {
      sureBtn.addEventListener('click', () => {
        ans.guessed = false;
        sureBtn.classList.add('btn-primary');
        guessBtn.classList.remove('btn-primary');
        sureBtn.setAttribute('aria-pressed', 'true');
        guessBtn.setAttribute('aria-pressed', 'false');
        announce(t('quiz.confident'));
      });
      guessBtn.addEventListener('click', () => {
        ans.guessed = true;
        guessBtn.classList.add('btn-primary');
        sureBtn.classList.remove('btn-primary');
        guessBtn.setAttribute('aria-pressed', 'true');
        sureBtn.setAttribute('aria-pressed', 'false');
        announce(t('quiz.guessing'));
      });
    }

    // Switch question medium mid-question without losing progress or option order
    const langBtn = container.querySelector('#switch-q-lang-btn');
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        const targetLang = item.lang === 'en' ? 'ml' : 'en';
        session.currentLang = targetLang;
        items[idx] = buildQuizItem(item.raw, targetLang, item.order, false);
        persistProgress();
        renderQuestion({ focusQuestion: true });
        announce(targetLang === 'ml' ? 'Question switched to Malayalam.' : 'Question switched to English.');
      });
    }

    // Wire inline tip card buttons (Understood / Show Later / Save)
    wireTipCardActions(container, {
      onUpdate: () => renderQuestion({ focusQuestion: false }),
    });

    // Bookmark
    container.querySelector('#bookmark-btn').addEventListener('click', () => {
      const now = toggleBookmark(item.id);
      const bBtn = container.querySelector('#bookmark-btn');
      bBtn.setAttribute('aria-pressed', String(now));
      bBtn.textContent = now ? `★ ${t('quiz.bookmarked')}` : `☆ ${t('quiz.bookmark')}`;
      const noteEl = container.querySelector('#bookmark-feedback-note');
      if (noteEl) {
        noteEl.textContent = now ? `★ ${t('quiz.bookmarkSavedHint')}` : t('quiz.bookmarkRemovedHint');
        noteEl.classList.remove('hidden');
      }
      announce(now ? `Question bookmarked. ${t('quiz.bookmarkSavedHint')}` : t('quiz.bookmarkRemovedHint'));
    });

    // Mark for review
    container.querySelector('#mark-review-btn').addEventListener('click', () => {
      session.marked[idx] = !session.marked[idx];
      persistProgress();
      renderQuestion({ focusQuestion: false });
      restoreFocus(container, '#mark-review-btn');
      announce(session.marked[idx] ? 'Question marked for review.' : 'Review mark removed.');
    });

    // Rough work slate
    const slateHost = container.querySelector('#rough-work-host');
    const toggleSlate = () => {
      slateOpen = !slateOpen;
      if (slateOpen) {
        createRoughWorkPanel(slateHost, {
          onClose: () => {
            slateOpen = false;
            slateHost.innerHTML = '';
            const btn = container.querySelector('#toggle-slate-btn');
            if (btn) {
              btn.setAttribute('aria-expanded', 'false');
              btn.classList.remove('btn-primary');
              moveFocus(btn, { scroll: false });
            }
          },
        });
      } else {
        slateHost.innerHTML = '';
      }
      const btn = container.querySelector('#toggle-slate-btn');
      if (btn) {
        btn.setAttribute('aria-expanded', String(slateOpen));
        btn.classList.toggle('btn-primary', slateOpen);
      }
    };
    container.querySelector('#toggle-slate-btn').addEventListener('click', toggleSlate);
    if (slateOpen) {
      createRoughWorkPanel(slateHost, {
        onClose: () => {
          slateOpen = false;
          slateHost.innerHTML = '';
          const btn = container.querySelector('#toggle-slate-btn');
          if (btn) {
            btn.setAttribute('aria-expanded', 'false');
            btn.classList.remove('btn-primary');
            moveFocus(btn, { scroll: false });
          }
        },
      });
    }

    // Optional Read Aloud
    const readBtn = container.querySelector('#read-aloud-btn');
    if (readBtn) {
      readBtn.addEventListener('click', () => {
        if (isSpeaking) {
          stopSpeaking();
          isSpeaking = false;
          readBtn.textContent = t('quiz.readAloud');
          return;
        }
        const optText = item.options.map((o) => `Option ${o.letter}: ${o.text}`).join('. ');
        const fullText = `${item.question}. ${optText}${ans.locked && item.explanation ? `. Explanation: ${item.explanation}` : ''}`;
        speakText(fullText, item.lang, (status) => {
          if (status === 'speaking') {
            isSpeaking = true;
            readBtn.textContent = t('quiz.stopReading');
          } else if (status === 'ended') {
            isSpeaking = false;
            readBtn.textContent = t('quiz.readAloud');
          } else if (typeof status === 'string') {
            announce(status, 'polite');
          }
        });
      });
    }

    // Check remaining time button (Mock mode)
    const checkTimeBtn = container.querySelector('#check-time-btn');
    if (checkTimeBtn) {
      checkTimeBtn.addEventListener('click', () => {
        const mins = Math.floor(session.remainingSeconds / 60);
        const secs = session.remainingSeconds % 60;
        announce(`Remaining time: ${mins} minutes and ${secs} seconds.`, 'polite');
      });
    }

    // Report issue
    const reportBtn = container.querySelector('#report-issue-btn');
    if (reportBtn) {
      reportBtn.addEventListener('click', () => {
        openModal({
          title: t('quiz.reportIssue'),
          bodyHTML: `
            <p>Question ID: <strong>${escapeHTML(item.id)}</strong></p>
            <div class="field">
              <label for="issue-note">Describe the possible mistake (wrong answer key, typo, translation issue)</label>
              <textarea id="issue-note" class="textarea" placeholder="Write a short note..."></textarea>
            </div>
          `,
          actions: [
            { label: 'Cancel' },
            {
              label: 'Save Report Locally',
              variant: 'primary',
              onClick: (close) => {
                const note = document.getElementById('issue-note')?.value || '';
                reportQuestionIssue(item.id, note);
                announce('Issue saved locally. You can review reported questions in the Question Bank Manager.');
                close();
              },
            },
          ],
        });
      });
    }

    // Navigation buttons
    container.querySelector('#prev-q-btn').addEventListener('click', () => goToQuestion(idx - 1));
    const nextBtn = container.querySelector('#next-q-btn');
    if (nextBtn) nextBtn.addEventListener('click', () => goToQuestion(idx + 1));

    const handleFinishClick = () => {
      if (isMock) {
        const answered = session.answers.filter((a) => a.selectedDisplayIdx !== null).length;
        const unanswered = items.length - answered;
        const markedCount = session.marked.filter(Boolean).length;
        openModal({
          title: t('mock.confirmSubmitTitle'),
          bodyHTML: `<p>${escapeHTML(t('mock.confirmSubmitBody', { answered, unanswered, marked: markedCount }))}</p>`,
          actions: [
            { label: 'Continue Exam' },
            {
              label: t('mock.submitExamBtn'),
              variant: 'primary',
              onClick: (close) => {
                close();
                finishSession(false);
              },
            },
          ],
        });
      } else {
        finishSession(false);
      }
    };

    container.querySelector('#finish-session-btn').addEventListener('click', handleFinishClick);
    const paletteSubmit = container.querySelector('#palette-submit-btn');
    if (paletteSubmit) paletteSubmit.addEventListener('click', handleFinishClick);

    // Palette jump buttons
    container.querySelectorAll('[data-jump-idx]').forEach((btn) => {
      btn.addEventListener('click', () => goToQuestion(Number(btn.dataset.jumpIdx)));
    });

    if (focusQuestion) {
      session.questionStartedAt = Date.now();
      moveFocus(container.querySelector('#quiz-question-text'), { scrollTop: true });
    }
  }

  function handleOptionSelect(optIdx) {
    const idx = session.index;
    const item = items[idx];
    const ans = session.answers[idx];
    const opt = item.options[optIdx];
    const elapsed = Date.now() - session.questionStartedAt;

    if (isMock) {
      // In mock exam, user can freely change their selection until submission
      ans.selectedDisplayIdx = optIdx;
      ans.timeMs += elapsed;
      session.questionStartedAt = Date.now();
      ans.firstAttemptCorrect = opt.correct;
      ans.finalCorrect = opt.correct;
      playTone('click');
      persistProgress();
      renderQuestion({ focusQuestion: false });
      restoreFocus(container, `[data-opt-idx="${optIdx}"]`);
      announce(`Selected option ${opt.letter}.`);
      return;
    }

    if (ans.locked) return;
    ans.attempts += 1;
    ans.timeMs += elapsed;
    session.questionStartedAt = Date.now();

    if (opt.correct) {
      ans.selectedDisplayIdx = optIdx;
      if (ans.attempts === 1) ans.firstAttemptCorrect = true;
      ans.finalCorrect = true;
      ans.locked = true;
      playTone('correct');
      recordAnswerOutcome({
        questionId: item.id,
        firstAttemptCorrect: Boolean(ans.firstAttemptCorrect),
        finalCorrect: true,
        timeMs: ans.timeMs,
        guessed: ans.guessed,
      });
      trackBatchSource(item);
      persistProgress();
      renderQuestion({ focusQuestion: false });
      const fb = container.querySelector('#quiz-feedback');
      const tipTitleEl = container.querySelector('.tip-card .tip-card-title');
      const tipNote = tipTitleEl ? ` ${t('tips.announceTipAvailable', { title: tipTitleEl.textContent })}` : '';
      announce(`${t('quiz.correctFeedback')} ${item.explanation || ''}${tipNote}`);
      moveFocus(fb || container.querySelector('#next-q-btn'));

      if (autoAdvance && idx < items.length - 1) {
        autoAdvanceTimer = setTimeout(() => goToQuestion(idx + 1), 3200);
      }
    } else {
      // Wrong answer: if first attempt and hint exists, give a second chance!
      if (ans.attempts === 1 && item.hint) {
        ans.firstAttemptCorrect = false;
        ans.eliminatedDisplayIdx = optIdx;
        playTone('wrong');
        persistProgress();
        renderQuestion({ focusQuestion: false });
        announce(`${t('quiz.tryAgainHint')} ${item.hint}`);
        moveFocus(container.querySelector('#quiz-feedback'));
      } else {
        ans.selectedDisplayIdx = optIdx;
        if (ans.attempts === 1) ans.firstAttemptCorrect = false;
        ans.finalCorrect = false;
        ans.locked = true;
        playTone('wrong');
        recordAnswerOutcome({
          questionId: item.id,
          firstAttemptCorrect: false,
          finalCorrect: false,
          timeMs: ans.timeMs,
          guessed: ans.guessed,
        });
        trackBatchSource(item);
        persistProgress();
        renderQuestion({ focusQuestion: false });
        const rightOpt = item.options.find((o) => o.correct);
        const tipTitleEl = container.querySelector('.tip-card .tip-card-title');
        const tipNote = tipTitleEl ? ` ${t('tips.announceTipAvailable', { title: tipTitleEl.textContent })}` : '';
        announce(`${t('quiz.incorrectFeedback', { letter: rightOpt.letter, text: rightOpt.text })} ${item.explanation || ''}${tipNote}`);
        moveFocus(container.querySelector('#quiz-feedback'));
      }
    }
  }

  function trackBatchSource(item) {
    if (item.source) session.batchSources.push(item.source);
    const lockedCount = session.answers.filter((a) => a.locked).length;
    if (lockedCount > 0 && lockedCount % 15 === 0 && session.batchSources.length) {
      const unique = [...new Set(session.batchSources)].slice(0, 4);
      session.creditToastText = t('quiz.creditToast', { sources: unique.join(', ') });
      session.batchSources = [];
    } else {
      session.creditToastText = '';
    }
  }

  function goToQuestion(newIdx) {
    if (newIdx < 0 || newIdx >= items.length) return;
    session.index = newIdx;
    slateOpen = false;
    persistProgress();
    renderQuestion({ focusQuestion: true });
  }

  function finishSession(timedOut = false) {
    if (finished) return;
    finished = true;
    cleanup();
    clearActiveSession();

    const totalTimeMs = Date.now() - session.startedAt;

    // For mock exams, record outcomes now so stats/revision update cleanly
    if (isMock) {
      items.forEach((item, i) => {
        const a = session.answers[i];
        if (a.selectedDisplayIdx !== null) {
          recordAnswerOutcome({
            questionId: item.id,
            firstAttemptCorrect: Boolean(a.finalCorrect),
            finalCorrect: Boolean(a.finalCorrect),
            timeMs: a.timeMs || Math.round(totalTimeMs / Math.max(1, items.length)),
            guessed: false,
          });
        }
      });
    }

    // In endless mode, only evaluate questions actually answered (or at least 1)
    const evaluatedIndices = endless
      ? items.map((_, i) => i).filter((i) => session.answers[i].locked || session.answers[i].selectedDisplayIdx !== null)
      : items.map((_, i) => i);

    const evalCount = evaluatedIndices.length;
    let correctCount = 0;
    let firstAttemptCorrectCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    const topicMap = new Map();

    for (const i of evaluatedIndices) {
      const item = items[i];
      const a = session.answers[i];
      const topicName = pick(item.topic) || 'General';
      const tr = topicMap.get(topicName) || { topic: topicName, attempted: 0, correct: 0 };

      if (a.selectedDisplayIdx === null) {
        unansweredCount += 1;
      } else {
        tr.attempted += 1;
        if (a.finalCorrect) {
          correctCount += 1;
          tr.correct += 1;
        } else {
          wrongCount += 1;
        }
        if (a.firstAttemptCorrect) firstAttemptCorrectCount += 1;
      }
      topicMap.set(topicName, tr);
    }

    const attemptedCount = correctCount + wrongCount;
    const accuracyPct = attemptedCount ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const firstAttemptPct = attemptedCount ? Math.round((firstAttemptCorrectCount / attemptedCount) * 100) : 0;
    const officialScore = isMock && paper
      ? calculateOfficialScore(paper, { correctCount, wrongCount, unansweredCount })
      : null;

    saveHistoryEntry({
      mode,
      title,
      examId,
      paperId: paper?.id || null,
      totalQuestions: evalCount,
      attempted: attemptedCount,
      correct: correctCount,
      firstAttemptCorrect: firstAttemptCorrectCount,
      wrong: wrongCount,
      unanswered: unansweredCount,
      accuracyPct,
      firstAttemptPct,
      marks: officialScore ? officialScore.totalMarks : correctCount,
      maxMarks: officialScore ? officialScore.maxMarks : evalCount,
      negativeDeducted: officialScore ? officialScore.negativeDeducted : 0,
      extendedTimeApplied,
      timeMs: totalTimeMs,
    });

    playTone('complete');
    renderResults({
      timedOut,
      evaluatedIndices,
      evalCount,
      correctCount,
      firstAttemptCorrectCount,
      wrongCount,
      unansweredCount,
      accuracyPct,
      firstAttemptPct,
      officialScore,
      totalTimeMs,
      topicRows: [...topicMap.values()],
    });
  }

  function renderResults(summary) {
    let reviewFilter = 'all';
    const avgSecs = summary.evalCount ? Math.round(summary.totalTimeMs / 1000 / Math.max(1, summary.evalCount)) : 0;

    const weakestTopic = summary.topicRows
      .filter((r) => r.attempted >= 1)
      .map((r) => ({ ...r, pct: Math.round((r.correct / r.attempted) * 100) }))
      .sort((a, b) => a.pct - b.pct)[0];

    const renderView = () => {
      const filteredIndices = summary.evaluatedIndices.filter((i) => {
        if (reviewFilter === 'wrong') return session.answers[i].selectedDisplayIdx !== null && !session.answers[i].finalCorrect;
        if (reviewFilter === 'marked') return session.marked[i];
        if (reviewFilter === 'bookmarked') return isBookmarked(items[i].id);
        return true;
      });
      const totalBookmarksCount = getState().bookmarks.length;

      const scorePctRaw = summary.officialScore && summary.officialScore.maxMarks > 0
        ? (summary.officialScore.totalMarks / summary.officialScore.maxMarks) * 100
        : (summary.evalCount > 0 ? (summary.correctCount / summary.evalCount) * 100 : 0);
      // LBS rule: do not round up individual paper percentages (truncate to 2 decimals)
      const scorePct = Math.floor(scorePctRaw * 100) / 100;
      const scoreDisplay = summary.officialScore
        ? `${summary.officialScore.totalMarks} / ${summary.officialScore.maxMarks}`
        : `${summary.correctCount} / ${summary.evalCount}`;

      const examObj = examId ? getExamById(examId) : null;
      const benchmarks = summary.officialScore && examObj?.qualifyingBenchmarks?.categories?.length
        ? examObj.qualifyingBenchmarks
        : null;

      // Session weak-area tips + mistake reason + weak-topic practice (Features #1, #3)
      const tipsOn = areSmartTipsEnabled();
      const sessionWeaknesses = analyzeSessionWeaknesses(items, session.answers, { maxAreas: 3 });
      const shownResultTipIds = [];
      const resultTipBlocks = tipsOn
        ? sessionWeaknesses.map((w) => {
            const matchedTips = getTipsForContext({
              examId: w.examId || examId,
              subject: w.subject,
              topicText: w.topicEn,
              questionText: w.sampleSearchText || '',
              seed: w.key,
              reason: w.primaryReason,
              limit: 1,
              excludeIds: shownResultTipIds,
            });
            matchedTips.forEach((tp) => {
              shownResultTipIds.push(tp.id);
              recordTipShownOnce(tp.id);
            });
            return { area: w, tips: matchedTips, reasonInfo: getReasonAdvice(w.primaryReason) };
          })
        : [];
      const hasAnyResultTips = resultTipBlocks.some((b) => b.tips.length > 0);
      const resultTurnedOffHTML = !tipsOn ? renderTipsTurnedOffNoticeHTML() : '';

      container.innerHTML = `
        <section class="stack" aria-labelledby="result-heading">
          <div class="card result-hero">
            <h1 id="result-heading" tabindex="-1">${isMock ? t('result.mockTitle') : t('result.title')}</h1>
            <p>${escapeHTML(title)}${summary.timedOut ? ` — ${t('mock.timeUpTitle')}` : ''}</p>
            ${extendedTimeApplied ? `<p class="badge badge-info">Completed with Accessibility Extended Time (+20 min/hour)</p>` : ''}
            <div class="result-score-big" style="margin: 10px 0;">${scoreDisplay}${summary.officialScore ? ` <span style="font-size: var(--text-lg); font-weight: 600;">(${scorePct.toFixed(2)}%)</span>` : ''}</div>

            <div class="form-grid" style="margin-top: 16px; text-align: left;">
              <div class="card">
                <span class="field-hint">${t('result.correct')} / ${t('result.incorrect')} / ${t('result.unanswered')}</span>
                <div style="font-size: var(--text-lg); font-weight: 700;">${summary.correctCount} / ${summary.wrongCount} / ${summary.unansweredCount}</div>
              </div>
              <div class="card">
                <span class="field-hint">${t('result.firstAttemptAccuracy')}</span>
                <div style="font-size: var(--text-lg); font-weight: 700;">${summary.firstAttemptPct}%</div>
              </div>
              <div class="card">
                <span class="field-hint">${t('result.timeTaken')}</span>
                <div style="font-size: var(--text-lg); font-weight: 700;">${formatTime(summary.totalTimeMs / 1000)} (${avgSecs}s / Q)</div>
              </div>
              ${summary.officialScore && summary.officialScore.negativeDeducted > 0 ? `
                <div class="card">
                  <span class="field-hint">${t('result.negativeDeducted')}</span>
                  <div style="font-size: var(--text-lg); font-weight: 700; color: var(--status-error);">-${summary.officialScore.negativeDeducted}</div>
                </div>
              ` : ''}
            </div>

            <div class="row" style="justify-content: center; margin-top: 18px;">
              ${onRetry ? `<button type="button" class="btn btn-primary" id="result-retry-btn">${t('result.practiceAgain')}</button>` : ''}
              ${totalBookmarksCount > 0 ? `<button type="button" class="btn btn-secondary" id="result-bookmarks-btn">★ ${escapeHTML(t('result.viewBookmarks', { n: totalBookmarksCount }))}</button>` : ''}
              <button type="button" class="btn" id="result-home-btn">${t('result.backHome')}</button>
            </div>
          </div>

          ${benchmarks ? `
            <div class="card" aria-labelledby="benchmark-heading">
              <h2 id="benchmark-heading">${escapeHTML(pick(benchmarks.title))}</h2>
              <p class="field-hint">${escapeHTML(pick(benchmarks.note))}</p>
              <div class="table-wrap">
                <table class="data-table">
                  <caption>${escapeHTML(pick(benchmarks.title))}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">Paper Minimum</th>
                      <th scope="col">Combined Aggregate</th>
                      <th scope="col">Your Paper Score (${scorePct.toFixed(2)}%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${benchmarks.categories
                      .map((c) => {
                        const meetsPaper = scorePct >= c.paperMinPct;
                        const gap = (c.paperMinPct - scorePct).toFixed(2);
                        return `
                          <tr>
                            <th scope="row">${escapeHTML(pick(c.name))}</th>
                            <td>${c.paperMinPct}%</td>
                            <td>${c.aggregateMinPct}%</td>
                            <td>
                              <span class="badge ${meetsPaper ? 'badge-info' : ''}">
                                ${meetsPaper ? 'At / above paper minimum' : `${gap}% below paper minimum`}
                              </span>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          ${summary.topicRows.length > 1 ? `
            <div class="card">
              <h2>${t('result.topicBreakdown')}</h2>
              <div class="table-wrap">
                <table class="data-table">
                  <caption>${t('result.topicBreakdown')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">${t('result.topicCol')}</th>
                      <th scope="col">${t('result.attemptedCol')}</th>
                      <th scope="col">${t('result.correctCol')}</th>
                      <th scope="col">${t('result.accuracyCol')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${summary.topicRows
                      .map((r) => {
                        const p = r.attempted ? Math.round((r.correct / r.attempted) * 100) : 0;
                        return `<tr><th scope="row">${escapeHTML(r.topic)}</th><td>${r.attempted}</td><td>${r.correct}</td><td>${p}%</td></tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
              ${weakestTopic && weakestTopic.pct < 80 ? `
                <p class="alert alert-info" style="margin-top: 12px;">
                  ${escapeHTML(t('result.focusSuggestion', { topic: weakestTopic.topic, pct: weakestTopic.pct }))}
                </p>
              ` : ''}
            </div>
          ` : ''}

          ${resultTipBlocks.length && hasAnyResultTips ? `
            <div class="card stack" aria-labelledby="result-tips-heading">
              <div class="row-between" style="flex-wrap: wrap; gap: 8px;">
                <div>
                  <h2 id="result-tips-heading">💡 ${escapeHTML(t('tips.resultHeading'))}</h2>
                  <p class="field-hint" style="margin-bottom: 0;">${escapeHTML(t('tips.resultDesc'))}</p>
                </div>
                <button type="button" class="btn btn-sm" id="result-tips-book-btn">💡 ${escapeHTML(t('tips.openTipsBook'))}</button>
              </div>
              <div class="stack">
                ${resultTipBlocks
                  .filter((b) => b.tips.length > 0)
                  .map((b, bIdx) => `
                    <div class="weak-topic-block">
                      <div class="row-between" style="flex-wrap: wrap; gap: 8px; margin-bottom: 6px;">
                        <div>
                          <strong>${escapeHTML(b.area.topicLabel)}</strong>
                          <span class="badge ${b.reasonInfo.badgeClass}" style="margin-left: 6px;">${escapeHTML(b.reasonInfo.badge)}</span>
                        </div>
                        <button type="button" class="btn btn-sm btn-primary" data-result-practice-weak="${bIdx}">
                          ${escapeHTML(t('tips.practiceWeakBtn'))}
                        </button>
                      </div>
                      <p class="field-hint" style="margin-bottom: 8px;">${escapeHTML(b.reasonInfo.advice)}</p>
                      ${b.tips.map((tp) => renderTipCardHTML(tp, { compact: true, showSubject: false })).join('')}
                    </div>
                  `)
                  .join('')}
              </div>
              ${renderTipsCheckinHTML()}
            </div>
          ` : resultTurnedOffHTML}

          <div class="card">
            <div class="row-between" style="margin-bottom: 12px;">
              <h2>${t('result.reviewHeading')} (${filteredIndices.length})</h2>
              <div class="row" role="group" aria-label="Filter review questions">
                <button type="button" class="btn btn-sm ${reviewFilter === 'all' ? 'btn-primary' : ''}" data-rf="all">${t('result.filterAll')}</button>
                <button type="button" class="btn btn-sm ${reviewFilter === 'wrong' ? 'btn-primary' : ''}" data-rf="wrong">${t('result.filterWrong')}</button>
                <button type="button" class="btn btn-sm ${reviewFilter === 'marked' ? 'btn-primary' : ''}" data-rf="marked">${t('result.filterMarked')}</button>
                <button type="button" class="btn btn-sm ${reviewFilter === 'bookmarked' ? 'btn-primary' : ''}" data-rf="bookmarked">★ ${t('result.filterBookmarked')}</button>
              </div>
            </div>

            <div class="stack">
              ${filteredIndices.length === 0 ? `<p>No questions match this filter.</p>` : filteredIndices
                .map((i) => {
                  const it = items[i];
                  const a = session.answers[i];
                  const rightOpt = it.options.find((o) => o.correct);
                  const chosenOpt = a.selectedDisplayIdx !== null ? it.options[a.selectedDisplayIdx] : null;
                  const statusBadge = chosenOpt === null
                    ? `<span class="badge">${t('result.notAnswered')}</span>`
                    : a.finalCorrect
                      ? `<span class="badge badge-success">${t('result.correct')}</span>`
                      : `<span class="badge badge-error">${t('result.incorrect')}</span>`;
                  const bmNow = isBookmarked(it.id);
                  return `
                    <article class="review-item">
                      <div class="row-between" style="margin-bottom: 6px;">
                        <strong>Q${i + 1}. ${escapeHTML(pick(it.topic))}</strong>
                        <div class="row">
                          <button type="button" class="btn btn-sm" data-toggle-bm="${it.id}" aria-pressed="${bmNow}">
                            ${bmNow ? `★ ${t('quiz.bookmarked')}` : `☆ ${t('quiz.bookmark')}`}
                          </button>
                          ${statusBadge}
                        </div>
                      </div>
                      <p style="color: var(--text-primary); font-weight: 600; white-space: pre-line;">${escapeHTML(it.question)}</p>
                      ${figureHTML(it.image, 'Figure for this question')}
                      <p style="margin-bottom: 4px;"><strong>${t('result.yourAnswer')}:</strong> ${chosenOpt ? `${chosenOpt.letter}. ${escapeHTML(chosenOpt.text)}${figureHTML(chosenOpt.image, 'Figure for your answer')}` : t('result.notAnswered')}</p>
                      <p style="margin-bottom: 6px;"><strong>${t('result.correctAnswer')}:</strong> ${rightOpt.letter}. ${escapeHTML(rightOpt.text)}${figureHTML(rightOpt.image, 'Figure for the correct answer')}</p>
                      ${it.explanation ? `<p class="field-hint" style="white-space: pre-line; margin-bottom: 4px;"><strong>${t('quiz.explanationHeading')}:</strong> ${escapeHTML(it.explanation)}</p>` : ''}
                      ${it.source ? `<p class="field-hint" style="margin-bottom: 0;"><strong>${t('quiz.sourceLabel')}:</strong> ${escapeHTML(it.source)}</p>` : ''}
                    </article>
                  `;
                })
                .join('')}
            </div>
          </div>
        </section>
      `;

      container.querySelectorAll('[data-rf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          reviewFilter = btn.dataset.rf;
          renderView();
          restoreFocus(container, `[data-rf="${reviewFilter}"]`);
        });
      });

      container.querySelectorAll('[data-toggle-bm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qId = btn.dataset.toggleBm;
          const now = toggleBookmark(qId);
          announce(now ? `Question bookmarked. ${t('quiz.bookmarkSavedHint')}` : t('quiz.bookmarkRemovedHint'));
          renderView();
          restoreFocus(container, `[data-toggle-bm="${qId}"]`);
        });
      });

      const retryBtn = container.querySelector('#result-retry-btn');
      if (retryBtn && onRetry) retryBtn.addEventListener('click', () => onRetry());
      const bmBtn = container.querySelector('#result-bookmarks-btn');
      if (bmBtn) {
        bmBtn.addEventListener('click', () => {
          window.dispatchEvent(new CustomEvent('prepsphere:navigate', { detail: { route: 'bookmarks' } }));
        });
      }
      container.querySelector('#result-tips-book-btn')?.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('prepsphere:navigate', { detail: { route: 'study', tab: 'tips' } }));
      });
      const activeTipBlocks = resultTipBlocks.filter((b) => b.tips.length > 0);
      container.querySelectorAll('[data-result-practice-weak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const block = activeTipBlocks[Number(btn.dataset.resultPracticeWeak)];
          if (!block) return;
          const qList = getWeakTopicPracticeQuestions({
            examId: block.area.examId || examId,
            subject: block.area.subject,
            topicEn: block.area.topicEn,
            count: 10,
          });
          if (qList.length) {
            const qItems = qList.map((q) => buildQuizItem(q, questionLang));
            startQuizSession(container, {
              mode: 'revision',
              title: `${t('tips.weakPracticePrefix')}: ${block.area.topicLabel}`,
              examId: block.area.examId || examId,
              items: qItems,
              questionLang,
              onExit,
            });
          }
        });
      });
      wireTipCardActions(container, {
        onUpdate: () => renderView(),
      });
      container.querySelector('#result-home-btn').addEventListener('click', () => onExit());
    };

    renderView();
    moveFocus(container.querySelector('#result-heading'), { scrollTop: true });
    announce(`Session finished. Score: ${summary.officialScore ? `${summary.officialScore.totalMarks} out of ${summary.officialScore.maxMarks}` : `${summary.correctCount} out of ${summary.evalCount}`}.`);
  }

  startMockTimer();
  renderQuestion({ focusQuestion: true });

  return { destroy: cleanup };
}
