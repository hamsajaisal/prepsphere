// PREPSPHERE Previous Year Questions (PYQ) Section
// Strictly separates verified PYQs from model questions — never labels model questions as PYQs.

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import { filterQuestions, selectQuestions, buildQuizItem } from '../core/questions.js';
import { getState } from '../core/storage.js';
import { escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

export function renderPyqView(container, { navigate }) {
  const exams = getExams();
  let selectedExamId = getState().settings.preferredExam || exams[0]?.id;
  let selectedYear = 'all';
  let selectedSession = 'all';

  function render() {
    const exam = getExamById(selectedExamId);
    const allPyqs = filterQuestions({ examId: selectedExamId, pyqOnly: true });
    const years = [...new Set(allPyqs.map((q) => q.year).filter(Boolean))].sort((a, b) => b - a);
    const yearFiltered = filterQuestions({ examId: selectedExamId, pyqOnly: true, year: selectedYear });
    const sessions = [...new Set(yearFiltered.map((q) => q.session).filter(Boolean))];
    if (selectedSession !== 'all' && !sessions.includes(selectedSession)) selectedSession = 'all';
    const filtered = selectedSession === 'all'
      ? yearFiltered
      : yearFiltered.filter((q) => q.session === selectedSession);

    container.innerHTML = `
      <section class="card stack" aria-labelledby="pyq-heading">
        <div>
          <h1 id="pyq-heading" tabindex="-1">${t('pyq.title')}</h1>
          <p>${t('pyq.subtitle')}</p>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="pyq-exam">${t('pyq.filterExam')}</label>
            <select id="pyq-exam" class="select">
              ${exams
                .map((ex) => {
                  const n = filterQuestions({ examId: ex.id, pyqOnly: true }).length;
                  return `<option value="${ex.id}" ${ex.id === selectedExamId ? 'selected' : ''}>${escapeHTML(pick(ex.name))} (${n} PYQs)</option>`;
                })
                .join('')}
            </select>
          </div>

          <div class="field">
            <label for="pyq-year">${t('pyq.filterYear')}</label>
            <select id="pyq-year" class="select">
              <option value="all" ${selectedYear === 'all' ? 'selected' : ''}>${t('pyq.allYears')}</option>
              ${years.map((y) => `<option value="${y}" ${String(selectedYear) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
          </div>

          ${sessions.length ? `
            <div class="field">
              <label for="pyq-session">Question Paper / Session</label>
              <select id="pyq-session" class="select">
                <option value="all" ${selectedSession === 'all' ? 'selected' : ''}>All Sessions (${yearFiltered.length})</option>
                ${sessions.map((s) => {
                  const cnt = yearFiltered.filter((q) => q.session === s).length;
                  return `<option value="${escapeHTML(s)}" ${selectedSession === s ? 'selected' : ''}>${escapeHTML(s)} (${cnt})</option>`;
                }).join('')}
              </select>
            </div>
          ` : ''}
        </div>

        ${filtered.length === 0 ? `
          <div class="alert alert-info">
            <p style="margin-bottom: 10px;">${t('pyq.noPyq')}</p>
            <a href="tools/manager.html" class="btn btn-sm btn-primary">${t('tiles.managerTitle')}</a>
          </div>
        ` : `
          <div class="alert alert-success">
            <strong>${filtered.length}</strong> verified Previous Year Questions available for ${escapeHTML(pick(exam.name))}${selectedSession !== 'all' ? ` — ${escapeHTML(selectedSession)}` : selectedYear !== 'all' ? ` (${selectedYear})` : ''}.
          </div>
          <div class="row">
            <button type="button" class="btn btn-primary btn-lg" id="pyq-practice-btn">${t('pyq.modePractice')}</button>
            <button type="button" class="btn btn-secondary btn-lg" id="pyq-original-btn">${t('pyq.modeOriginal')}</button>
          </div>
        `}

        <div>
          <button type="button" class="btn" id="pyq-back-btn">${t('result.backHome')}</button>
        </div>
      </section>
    `;

    container.querySelector('#pyq-exam').addEventListener('change', (e) => {
      selectedExamId = e.target.value;
      selectedYear = 'all';
      selectedSession = 'all';
      render();
    });

    container.querySelector('#pyq-year').addEventListener('change', (e) => {
      selectedYear = e.target.value;
      selectedSession = 'all';
      render();
    });

    const sessSel = container.querySelector('#pyq-session');
    if (sessSel) {
      sessSel.addEventListener('change', (e) => {
        selectedSession = e.target.value;
        render();
      });
    }

    container.querySelector('#pyq-back-btn').addEventListener('click', () => navigate('home'));

    const pracBtn = container.querySelector('#pyq-practice-btn');
    if (pracBtn) {
      pracBtn.addEventListener('click', () => {
        const qLang = getState().settings.preferredQuestionLang || 'en';
        const picked = selectQuestions(filtered, filtered.length, getState().seen, { originalOrder: true });
        const items = picked.map((q) => buildQuizItem(q, qLang, null, false));
        startQuizSession(container, {
          mode: 'pyq',
          title: `${pick(exam.name)} — Previous Year Questions${selectedYear !== 'all' ? ` (${selectedYear})` : ''}`,
          examId: selectedExamId,
          items,
          questionLang: qLang,
          onExit: () => navigate('home'),
        });
      });
    }

    const origBtn = container.querySelector('#pyq-original-btn');
    if (origBtn) {
      origBtn.addEventListener('click', () => {
        const qLang = getState().settings.preferredQuestionLang || 'en';
        const paper = exam.papers[0];
        const picked = selectQuestions(filtered, filtered.length, getState().seen, { originalOrder: true });
        const items = picked.map((q) => buildQuizItem(q, qLang, null, false));
        const mins = Math.max(5, Math.round((paper.durationMinutes * items.length) / paper.totalQuestions));
        startQuizSession(container, {
          mode: 'mock',
          title: `${pick(exam.name)} — PYQ Original Order${selectedYear !== 'all' ? ` (${selectedYear})` : ''}`,
          examId: selectedExamId,
          paper,
          items,
          questionLang: qLang,
          durationSeconds: mins * 60,
          onExit: () => navigate('home'),
        });
      });
    }
  }

  render();
}
