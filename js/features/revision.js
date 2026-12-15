// PREPSPHERE Smart Revision, Offline Spaced Repetition, Adaptive Recommendations & Bookmarks

import { t, pick } from '../core/i18n.js';
import { questionBank, buildQuizItem, LETTERS } from '../core/questions.js';
import { getState, toggleBookmark } from '../core/storage.js';
import { announce, escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

function renderBookmarkCardsHTML(bookmarkedList, qLang) {
  return bookmarkedList
    .map((q) => {
      const langObj = q[qLang]?.question ? q[qLang] : (q.en?.question ? q.en : q.ml);
      const qText = langObj?.question || '';
      const ansIdx = LETTERS.indexOf(String(q.answer || '').toUpperCase());
      const ansText = ansIdx >= 0 && Array.isArray(langObj?.options) ? langObj.options[ansIdx] : '';
      const explanation = langObj?.explanation || '';
      const typeBadge = q.isPYQ
        ? `<span class="badge badge-primary">${t('quiz.pyqBadge')}${q.year ? ` (${q.year})` : ''}</span>`
        : `<span class="badge">${t('quiz.modelBadge')}</span>`;

      return `
        <article class="review-item">
          <div class="row-between" style="margin-bottom: 8px;">
            <div class="row">
              ${typeBadge}
              <span class="badge">${escapeHTML(pick(q.topic) || q.subject)}</span>
            </div>
            <button type="button" class="btn btn-sm" data-remove-bm="${q.id}">${t('bookmarks.removeBtn')}</button>
          </div>
          <p style="color: var(--text-primary); font-weight: 600; white-space: pre-line; margin-bottom: 6px;">${escapeHTML(qText)}</p>
          <details class="bookmark-answer-details">
            <summary>${t('bookmarks.showAnswer')}</summary>
            <div style="margin-top: 8px;">
              <p style="margin-bottom: 6px;"><strong>${t('result.correctAnswer')}:</strong> ${escapeHTML(q.answer)}${ansText ? `. ${escapeHTML(ansText)}` : ''}</p>
              ${explanation ? `<p class="field-hint" style="white-space: pre-line; margin-bottom: 4px;"><strong>${t('quiz.explanationHeading')}:</strong> ${escapeHTML(explanation)}</p>` : ''}
              ${q.source ? `<p class="field-hint" style="margin-bottom: 0;"><strong>${t('quiz.sourceLabel')}:</strong> ${escapeHTML(q.source)}</p>` : ''}
            </div>
          </details>
        </article>
      `;
    })
    .join('');
}

export function renderBookmarksView(container, { navigate }) {
  const state = getState();
  const qById = new Map(questionBank.all.map((q) => [q.id, q]));
  const bookmarkedList = state.bookmarks.map((id) => qById.get(id)).filter(Boolean);
  const qLang = state.settings.preferredQuestionLang || 'en';

  const startBookmarkedQuiz = () => {
    const items = bookmarkedList.map((q) => buildQuizItem(q, qLang));
    startQuizSession(container, {
      mode: 'revision',
      title: t('tiles.bookmarksTitle'),
      items,
      questionLang: qLang,
      onExit: () => navigate('bookmarks'),
    });
  };

  container.innerHTML = `
    <section class="stack" aria-labelledby="bm-heading">
      <div class="card">
        <h1 id="bm-heading" tabindex="-1">★ ${t('tiles.bookmarksTitle')} (${bookmarkedList.length})</h1>
        <p>${t('tiles.bookmarksDesc')}</p>
        <div class="alert alert-info" role="note" style="margin-top: 10px;">
          ${escapeHTML(t('bookmarks.noteVsReview'))}
        </div>
        <div class="row" style="margin-top: 14px;">
          <button type="button" class="btn btn-primary" id="bm-practise-btn" ${bookmarkedList.length === 0 ? 'disabled' : ''}>
            ${t('bookmarks.practiseBtn')} (${bookmarkedList.length})
          </button>
          <button type="button" class="btn" id="bm-revision-btn">${t('nav.revision')}</button>
          <button type="button" class="btn" id="bm-home-btn">${t('result.backHome')}</button>
        </div>
      </div>

      ${bookmarkedList.length ? `
        <div class="card">
          <h2>${t('tiles.bookmarksTitle')} (${bookmarkedList.length})</h2>
          <div class="stack">
            ${renderBookmarkCardsHTML(bookmarkedList, qLang)}
          </div>
        </div>
      ` : `
        <div class="card stack">
          <p style="margin-bottom: 0;">${escapeHTML(t('bookmarks.emptyHint'))}</p>
          <div class="row">
            <button type="button" class="btn btn-primary" id="bm-start-practice-btn">${t('tiles.practiceTitle')}</button>
            <button type="button" class="btn" id="bm-start-mock-btn">${t('tiles.mockTitle')}</button>
          </div>
        </div>
      `}
    </section>
  `;

  container.querySelector('#bm-practise-btn')?.addEventListener('click', startBookmarkedQuiz);
  container.querySelector('#bm-revision-btn')?.addEventListener('click', () => navigate('revision'));
  container.querySelector('#bm-home-btn')?.addEventListener('click', () => navigate('home'));
  container.querySelector('#bm-start-practice-btn')?.addEventListener('click', () => navigate('practice'));
  container.querySelector('#bm-start-mock-btn')?.addEventListener('click', () => navigate('mock'));

  container.querySelectorAll('[data-remove-bm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleBookmark(btn.dataset.removeBm);
      announce('Bookmark removed.');
      renderBookmarksView(container, { navigate });
    });
  });
}

export function renderRevisionView(container, { navigate }) {
  const state = getState();
  const qById = new Map(questionBank.all.map((q) => [q.id, q]));

  // 1. Wrong answers sorted by repeat mistake count (highest first)
  const wrongList = Object.entries(state.wrong)
    .filter(([, v]) => v && v.count > 0)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([id]) => qById.get(id))
    .filter(Boolean);

  // 2. Spaced repetition due now (includes guessed questions!)
  const now = Date.now();
  const dueSrs = Object.entries(state.srs)
    .filter(([, v]) => v && v.nextReviewAt <= now)
    .sort((a, b) => a[1].nextReviewAt - b[1].nextReviewAt)
    .map(([id]) => qById.get(id))
    .filter(Boolean);

  // 3. Bookmarked questions
  const bookmarkedList = state.bookmarks.map((id) => qById.get(id)).filter(Boolean);

  // 4. Adaptive weak-topic recommendation
  const topicPerf = new Map();
  for (const [id, srs] of Object.entries(state.srs)) {
    const q = qById.get(id);
    if (!q) continue;
    const tp = pick(q.topic) || q.subject;
    const row = topicPerf.get(tp) || { topic: tp, total: 0, struggling: 0 };
    row.total += 1;
    if (srs.reps === 0 || srs.guessed || state.wrong[id]) row.struggling += 1;
    topicPerf.set(tp, row);
  }
  const weakAreas = [...topicPerf.values()]
    .filter((r) => r.struggling > 0)
    .sort((a, b) => b.struggling / b.total - a.struggling / a.total)
    .slice(0, 3);

  const qLang = state.settings.preferredQuestionLang || 'en';

  const startList = (list, title) => {
    const items = list.map((q) => buildQuizItem(q, qLang));
    startQuizSession(container, {
      mode: 'revision',
      title,
      items,
      questionLang: qLang,
      onExit: () => renderRevisionView(container, { navigate }),
    });
  };

  container.innerHTML = `
    <section class="stack" aria-labelledby="rev-heading">
      <div class="card">
        <h1 id="rev-heading" tabindex="-1">${t('tiles.revisionTitle')}</h1>
        <p>${t('tiles.revisionDesc')}</p>
      </div>

      ${weakAreas.length ? `
        <div class="card">
          <h2>Adaptive Learning Recommendations</h2>
          <p>Based on your recent mistakes and guessed answers, focusing on these topics will give the highest improvement:</p>
          <ul>
            ${weakAreas.map((w) => `<li><strong>${escapeHTML(w.topic)}</strong> — ${w.struggling} of ${w.total} studied questions need reinforcement</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div class="form-grid">
        <article class="card stack">
          <div>
            <h2>Wrong-Answer Revision</h2>
            <p class="field-hint">Questions you previously answered incorrectly, prioritised by most repeated mistakes.</p>
          </div>
          <div style="font-size: var(--text-2xl); font-weight: 800; color: var(--status-error);">${wrongList.length}</div>
          <button type="button" class="btn btn-primary" id="rev-wrong-btn" ${wrongList.length === 0 ? 'disabled' : ''}>
            Practise Wrong Answers
          </button>
        </article>

        <article class="card stack">
          <div>
            <h2>Spaced Repetition Queue</h2>
            <p class="field-hint">Offline smart schedule bringing back difficult or guessed questions at optimal intervals.</p>
          </div>
          <div style="font-size: var(--text-2xl); font-weight: 800; color: var(--brand-primary);">${dueSrs.length}</div>
          <button type="button" class="btn btn-primary" id="rev-srs-btn" ${dueSrs.length === 0 ? 'disabled' : ''}>
            Start Due Revision
          </button>
        </article>

        <article class="card stack">
          <div>
            <h2>${t('tiles.bookmarksTitle')}</h2>
            <p class="field-hint">Important or challenging questions you saved for review.</p>
          </div>
          <div style="font-size: var(--text-2xl); font-weight: 800; color: var(--brand-secondary);">${bookmarkedList.length}</div>
          <button type="button" class="btn btn-secondary" id="rev-bm-btn" ${bookmarkedList.length === 0 ? 'disabled' : ''}>
            Practise Bookmarked
          </button>
        </article>
      </div>

      ${bookmarkedList.length ? `
        <div class="card">
          <h2>Saved Bookmarks (${bookmarkedList.length})</h2>
          <div class="stack">
            ${renderBookmarkCardsHTML(bookmarkedList, qLang)}
          </div>
        </div>
      ` : ''}

      <div>
        <button type="button" class="btn" id="rev-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelector('#rev-wrong-btn').addEventListener('click', () => startList(wrongList, 'Wrong-Answer Revision'));
  container.querySelector('#rev-srs-btn').addEventListener('click', () => startList(dueSrs, 'Spaced Repetition Review'));
  container.querySelector('#rev-bm-btn').addEventListener('click', () => startList(bookmarkedList, 'Bookmarked Questions'));
  container.querySelector('#rev-back-btn').addEventListener('click', () => navigate('home'));

  container.querySelectorAll('[data-remove-bm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleBookmark(btn.dataset.removeBm);
      announce('Bookmark removed.');
      renderRevisionView(container, { navigate });
    });
  });
}
