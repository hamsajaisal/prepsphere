// PREPSPHERE Smart Revision, Offline Spaced Repetition, Adaptive Recommendations & Bookmarks

import { t, pick } from '../core/i18n.js';
import { questionBank, buildQuizItem } from '../core/questions.js';
import { getState, toggleBookmark } from '../core/storage.js';
import { announce, escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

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
            ${bookmarkedList
              .map((q) => {
                const text = (q[qLang]?.question || q.en?.question || q.ml?.question || '').slice(0, 160);
                return `
                  <div class="row-between" style="padding: 10px 0; border-bottom: 1px solid var(--border-subtle);">
                    <span><strong>${escapeHTML(pick(q.topic))}:</strong> ${escapeHTML(text)}</span>
                    <button type="button" class="btn btn-sm" data-remove-bm="${q.id}">Remove</button>
                  </div>
                `;
              })
              .join('')}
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
