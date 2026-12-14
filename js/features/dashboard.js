// PREPSPHERE Performance Dashboard & Learning History
// Universal Design: Visual SVG charts for sighted users + equivalent accessible HTML tables & text summaries.

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import { questionBank } from '../core/questions.js';
import { getState } from '../core/storage.js';
import { escapeHTML } from '../core/a11y.js';

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.round((ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function renderDashboardView(container, { navigate }) {
  const state = getState();
  const stats = state.stats;
  const history = state.history || [];

  const attempted = stats.totalAttempted || 0;
  const firstAcc = attempted ? Math.round((stats.totalFirstAttemptCorrect / attempted) * 100) : 0;
  const overallAcc = attempted ? Math.round((stats.totalCorrect / attempted) * 100) : 0;
  const avgSec = attempted ? Math.round((stats.totalTimeMs / 1000) / attempted) : 0;
  const wrongPending = Object.keys(state.wrong || {}).length;
  const dueRevision = Object.values(state.srs || {}).filter((v) => v && v.nextReviewAt <= Date.now()).length;

  // Compute subject-wise & topic-wise breakdown from SRS + seen + wrong
  const subjectMap = new Map();
  const qById = new Map(questionBank.all.map((q) => [q.id, q]));

  for (const [qId, timesSeen] of Object.entries(state.seen || {})) {
    const q = qById.get(qId);
    if (!q || !timesSeen) continue;
    const exam = getExamById(q.exams[0]);
    const subjObj = exam?.subjects?.find((s) => s.id === q.subject);
    const subjLabel = subjObj ? pick(subjObj.name) : q.subject;
    const row = subjectMap.get(subjLabel) || { subject: subjLabel, studied: 0, mastered: 0, needsWork: 0 };
    row.studied += 1;
    const srs = state.srs[qId];
    if (state.wrong[qId] || (srs && (srs.reps === 0 || srs.guessed))) {
      row.needsWork += 1;
    } else {
      row.mastered += 1;
    }
    subjectMap.set(subjLabel, row);
  }

  const subjectRows = [...subjectMap.values()]
    .map((r) => ({ ...r, pct: r.studied ? Math.round((r.mastered / r.studied) * 100) : 0 }))
    .sort((a, b) => b.studied - a.studied);

  const strongest = subjectRows.slice().sort((a, b) => b.pct - a.pct)[0];
  const weakest = subjectRows.slice().sort((a, b) => a.pct - b.pct)[0];

  // Mock exam stats & personal best
  const mockHistory = history.filter((h) => h.mode === 'mock');
  const bestMock = mockHistory.slice().sort((a, b) => (b.accuracyPct || 0) - (a.accuracyPct || 0))[0];

  // Build accessible SVG bar chart for recent 10 sessions
  const recentSessions = history.slice(0, 10).reverse();
  const chartSVG = recentSessions.length
    ? `
      <svg viewBox="0 0 600 180" style="width:100%; max-width:600px; height:auto; display:block;" role="img" aria-label="Bar chart showing accuracy percentage across your last ${recentSessions.length} sessions">
        <title>Recent Sessions Accuracy Trend</title>
        ${recentSessions
          .map((s, i) => {
            const barW = Math.floor(520 / recentSessions.length) - 10;
            const x = 40 + i * (520 / recentSessions.length);
            const h = Math.max(6, Math.round(((s.accuracyPct || 0) / 100) * 120));
            const y = 145 - h;
            return `
              <g>
                <rect x="${x}" y="${y}" width="${Math.max(16, barW)}" height="${h}" rx="5" fill="var(--brand-primary)"></rect>
                <text x="${x + Math.max(16, barW) / 2}" y="${y - 6}" text-anchor="middle" font-size="11" fill="var(--text-primary)">${s.accuracyPct || 0}%</text>
                <text x="${x + Math.max(16, barW) / 2}" y="166" text-anchor="middle" font-size="11" fill="var(--text-muted)">#${i + 1}</text>
              </g>
            `;
          })
          .join('')}
        <line x1="32" y1="146" x2="570" y2="146" stroke="var(--border-strong)" stroke-width="1.5"></line>
      </svg>
    `
    : '<p class="field-hint">Complete a practice session or mock examination to see your progress chart here.</p>';

  container.innerHTML = `
    <section class="stack" aria-labelledby="dash-heading">
      <div class="card">
        <h1 id="dash-heading" tabindex="-1">${t('tiles.dashboardTitle')}</h1>
        <p>${t('tiles.dashboardDesc')}</p>

        <div class="form-grid" style="margin-top: 14px;">
          <div class="card">
            <span class="field-hint">Total Questions Attempted</span>
            <div style="font-size: var(--text-2xl); font-weight: 800;">${attempted}</div>
          </div>
          <div class="card">
            <span class="field-hint">First-Attempt Accuracy</span>
            <div style="font-size: var(--text-2xl); font-weight: 800; color: var(--brand-primary);">${firstAcc}%</div>
            <span class="field-hint">Overall (incl. 2nd try): ${overallAcc}%</span>
          </div>
          <div class="card">
            <span class="field-hint">Total Study Time</span>
            <div style="font-size: var(--text-2xl); font-weight: 800;">${formatDuration(stats.totalTimeMs)}</div>
            <span class="field-hint">Average: ${avgSec}s / question</span>
          </div>
          <div class="card">
            <span class="field-hint">Needs Revision</span>
            <div style="font-size: var(--text-2xl); font-weight: 800; color: var(--status-warning);">${wrongPending} wrong · ${dueRevision} due</div>
          </div>
        </div>

        ${strongest || weakest || bestMock ? `
          <div class="alert alert-info" style="margin-top: 14px;">
            <ul style="margin:0; padding-left: 18px;">
              ${strongest ? `<li><strong>Strongest Area:</strong> ${escapeHTML(strongest.subject)} (${strongest.pct}% confidence/mastery)</li>` : ''}
              ${weakest && weakest !== strongest ? `<li><strong>Area Needing Attention:</strong> ${escapeHTML(weakest.subject)} (${weakest.pct}% mastery)</li>` : ''}
              ${bestMock ? `<li><strong>Personal Best Mock Exam:</strong> ${escapeHTML(bestMock.title)} — ${bestMock.marks} / ${bestMock.maxMarks} (${bestMock.accuracyPct}%)</li>` : ''}
            </ul>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h2>Performance Trend (Recent Sessions)</h2>
        ${chartSVG}
      </div>

      ${subjectRows.length ? `
        <div class="card">
          <h2>Subject-wise Mastery</h2>
          <div class="table-wrap">
            <table class="data-table">
              <caption>Subject-wise questions studied and mastery</caption>
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Studied</th>
                  <th scope="col">Confident / Mastered</th>
                  <th scope="col">Needs Revision</th>
                  <th scope="col">Mastery %</th>
                </tr>
              </thead>
              <tbody>
                ${subjectRows
                  .map(
                    (r) => `
                      <tr>
                        <th scope="row">${escapeHTML(r.subject)}</th>
                        <td>${r.studied}</td>
                        <td>${r.mastered}</td>
                        <td>${r.needsWork}</td>
                        <td>${r.pct}%</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <h2>Recent Practice &amp; Mock Examination History</h2>
        ${history.length === 0 ? '<p>No completed sessions yet. Start a Quick Practice or Mock Exam to record your progress.</p>' : `
          <div class="table-wrap">
            <table class="data-table">
              <caption>Recent completed sessions</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Session</th>
                  <th scope="col">Mode</th>
                  <th scope="col">Score / Marks</th>
                  <th scope="col">First-Try Accuracy</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                ${history
                  .slice(0, 20)
                  .map(
                    (h) => `
                      <tr>
                        <td>${new Date(h.finishedAt).toLocaleDateString()}</td>
                        <th scope="row">${escapeHTML(h.title || h.mode)}${h.extendedTimeApplied ? ' (Extended Time)' : ''}</th>
                        <td>${escapeHTML(h.mode)}</td>
                        <td>${h.marks} / ${h.maxMarks}</td>
                        <td>${h.firstAttemptPct ?? h.accuracyPct}%</td>
                        <td>${formatDuration(h.timeMs)}</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="row">
        <button type="button" class="btn btn-primary" id="dash-rev-btn">Go to Smart Revision</button>
        <button type="button" class="btn" id="dash-home-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelector('#dash-rev-btn').addEventListener('click', () => navigate('revision'));
  container.querySelector('#dash-home-btn').addEventListener('click', () => navigate('home'));
}
