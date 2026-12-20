// PREPSPHERE Daily Challenge, Weekly Challenge, Rapid Fire & Meaningful Achievements
// Encourages consistent personal improvement without childish visuals or guilt when missing a day.

import { t } from '../core/i18n.js';
import { questionBank, buildQuizItem, ensureExamPacksLoaded } from '../core/questions.js';
import { getState } from '../core/storage.js';
import { escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

function deterministicSample(list, count, seedStr) {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

function getAchievements(state) {
  const attempted = state.stats.totalAttempted || 0;
  const mocks = (state.history || []).filter((h) => h.mode === 'mock').length;
  const bestAcc = Math.max(0, ...(state.history || []).map((h) => h.firstAttemptPct || 0));
  const streak = state.stats.streakDays || 0;

  return [
    {
      title: 'First Step',
      desc: 'Complete your first practice question',
      unlocked: attempted >= 1,
    },
    {
      title: 'Steady Learner',
      desc: 'Practise 25 or more questions',
      unlocked: attempted >= 25,
    },
    {
      title: 'Mock Exam Ready',
      desc: 'Complete a realistic mock examination',
      unlocked: mocks >= 1,
    },
    {
      title: 'High Precision',
      desc: 'Achieve 80%+ first-attempt accuracy in a session',
      unlocked: bestAcc >= 80,
    },
    {
      title: 'Consistent Habit',
      desc: 'Maintain a 3-day study streak',
      unlocked: streak >= 3,
    },
  ];
}

export async function renderChallengesView(container, { navigate }) {
  const state = getState();
  await ensureExamPacksLoaded(state.settings.preferredExam || 'kerala-set');
  const qLang = state.settings.preferredQuestionLang || 'en';
  const today = new Date().toISOString().slice(0, 10);
  const weekNum = Math.ceil(new Date().getDate() / 7);
  const weekKey = `${today.slice(0, 7)}-W${weekNum}`;

  const pool = questionBank.all.filter((q) => !q.needsReview);
  const achievements = getAchievements(state);

  container.innerHTML = `
    <section class="stack" aria-labelledby="ch-heading">
      <div class="card">
        <h1 id="ch-heading" tabindex="-1">${t('tiles.challengesTitle')}</h1>
        <p>${t('tiles.challengesDesc')}</p>
        <p class="badge badge-primary">Current Study Streak: ${state.stats.streakDays || 0} ${t('home.days')}</p>
      </div>

      <div class="form-grid">
        <article class="card stack">
          <div>
            <h2>Daily Challenge (${today})</h2>
            <p class="field-hint">A fresh 5-question mixed set every day to keep your preparation sharp.</p>
          </div>
          <button type="button" class="btn btn-primary" id="ch-daily-btn" ${pool.length === 0 ? 'disabled' : ''}>Start Daily Challenge (5 Qs)</button>
        </article>

        <article class="card stack">
          <div>
            <h2>Weekly Challenge</h2>
            <p class="field-hint">A broader 10-question cross-topic challenge for the week.</p>
          </div>
          <button type="button" class="btn btn-primary" id="ch-weekly-btn" ${pool.length === 0 ? 'disabled' : ''}>Start Weekly Challenge (10 Qs)</button>
        </article>

        <article class="card stack">
          <div>
            <h2>Rapid Fire Sprint</h2>
            <p class="field-hint">Answer as many questions as you can in 3 minutes — great for exam speed.</p>
          </div>
          <button type="button" class="btn btn-secondary" id="ch-rapid-btn" ${pool.length === 0 ? 'disabled' : ''}>Start 3-Minute Rapid Fire</button>
        </article>
      </div>

      <div class="card">
        <h2>Personal Milestones &amp; Achievements</h2>
        <div class="form-grid">
          ${achievements
            .map(
              (a) => `
                <div class="card" style="${a.unlocked ? 'border-color: var(--status-success); background: var(--status-success-bg);' : 'opacity: 0.78;'}">
                  <div class="row-between">
                    <strong>${escapeHTML(a.title)}</strong>
                    <span class="badge ${a.unlocked ? 'badge-success' : ''}">${a.unlocked ? 'Unlocked' : 'In Progress'}</span>
                  </div>
                  <p class="field-hint" style="margin: 6px 0 0;">${escapeHTML(a.desc)}</p>
                </div>
              `
            )
            .join('')}
        </div>
      </div>

      <div>
        <button type="button" class="btn" id="ch-home-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelector('#ch-daily-btn').addEventListener('click', () => {
    const items = deterministicSample(pool, Math.min(5, pool.length), `daily-${today}`).map((q) => buildQuizItem(q, qLang));
    startQuizSession(container, {
      mode: 'practice',
      title: `Daily Challenge (${today})`,
      items,
      questionLang: qLang,
      onExit: () => renderChallengesView(container, { navigate }),
    });
  });

  container.querySelector('#ch-weekly-btn').addEventListener('click', () => {
    const items = deterministicSample(pool, Math.min(10, pool.length), `weekly-${weekKey}`).map((q) => buildQuizItem(q, qLang));
    startQuizSession(container, {
      mode: 'practice',
      title: `Weekly Challenge (${weekKey})`,
      items,
      questionLang: qLang,
      onExit: () => renderChallengesView(container, { navigate }),
    });
  });

  container.querySelector('#ch-rapid-btn').addEventListener('click', () => {
    const items = deterministicSample(pool, Math.min(20, pool.length), `rapid-${Date.now()}`).map((q) => buildQuizItem(q, qLang));
    startQuizSession(container, {
      mode: 'mock',
      title: '3-Minute Rapid Fire Sprint',
      items,
      questionLang: qLang,
      durationSeconds: 180,
      onExit: () => renderChallengesView(container, { navigate }),
    });
  });

  container.querySelector('#ch-home-btn').addEventListener('click', () => navigate('home'));
}
