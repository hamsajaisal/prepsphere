// PREPSPHERE Previous Year Questions (PYQ) Section
// Strictly separates verified PYQs from model questions — never labels model questions as PYQs.

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import {
  filterQuestions,
  selectQuestions,
  buildQuizItem,
  ensureExamPacksLoaded,
  hasOfflineMissingForExam,
  questionBank,
} from '../core/questions.js';
import { getState } from '../core/storage.js';
import { escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

export async function renderPyqView(container, { navigate }) {
  const exams = getExams();
  let selectedExamId = getState().settings.preferredExam || exams[0]?.id;
  let selectedYear = 'all';
  let selectedSession = 'all';
  // '' = Paper I. Exams with subject-wise papers (Kerala SET) load one Paper II subject at a time.
  let selectedSubjectId = '';
  // Exams with "levels" (Kerala PSC: 10th / Degree) show one level at a time.
  let selectedLevelId = '';
  let loadToken = 0;

  container.innerHTML = `<section class="card"><p>${escapeHTML(t('loadingQuestions'))}</p></section>`;
  await ensureExamPacksLoaded(selectedExamId, { subjectId: selectedSubjectId });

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
              .map((ex) => `<option value="${ex.id}" ${ex.id === selectedExamId ? 'selected' : ''}>${escapeHTML(pick(ex.name))}</option>`)
              .join('')}
          </select>
        </div>

        <div class="field hidden" id="pyq-subject-field">
          <label for="pyq-subject">${escapeHTML(pick({ en: 'Paper / Subject', ml: 'പേപ്പർ / വിഷയം' }))}</label>
          <select id="pyq-subject" class="select"></select>
        </div>

        <div class="field">
          <label for="pyq-year">${t('pyq.filterYear')}</label>
          <select id="pyq-year" class="select"></select>
        </div>

        <div class="field hidden" id="pyq-session-field">
          <label for="pyq-session">Question Paper / Session</label>
          <select id="pyq-session" class="select"></select>
        </div>
      </div>

      <div id="pyq-results" class="stack"></div>

      <div>
        <button type="button" class="btn" id="pyq-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  const examSel = container.querySelector('#pyq-exam');
  const yearSel = container.querySelector('#pyq-year');
  const sessField = container.querySelector('#pyq-session-field');
  const sessSel = container.querySelector('#pyq-session');
  const resultsEl = container.querySelector('#pyq-results');
  const subjectField = container.querySelector('#pyq-subject-field');
  const subjectSel = container.querySelector('#pyq-subject');

  let currentExam = null;
  let currentFiltered = [];

  const isSubjectWise = (exam) => Boolean(exam?.papers.some((p) => p.subjectWise));

  const subjectLabel = subjectField.querySelector('label');

  function syncSubjectControl() {
    const exam = getExamById(selectedExamId);
    const levels = exam?.levels || [];
    subjectField.classList.toggle('hidden', !isSubjectWise(exam) && !levels.length);
    subjectLabel.textContent = levels.length
      ? pick({ en: 'Level', ml: 'ലെവൽ' })
      : pick({ en: 'Paper / Subject', ml: 'പേപ്പർ / വിഷയം' });
    if (levels.length) {
      if (!levels.some((l) => l.paperId === selectedLevelId)) selectedLevelId = levels[0].paperId;
      subjectSel.innerHTML = levels
        .map((l) => `<option value="${l.paperId}">${escapeHTML(pick(l.name))}</option>`)
        .join('');
      subjectSel.value = selectedLevelId;
      return;
    }
    if (!isSubjectWise(exam)) {
      subjectSel.innerHTML = '';
      return;
    }
    const packs = questionBank.manifest?.packs || [];
    const subjects = exam.subjects.filter(
      (s) => s.id.startsWith('set-p2-') && packs.some((p) => p.examId === exam.id && p.id.startsWith(s.id))
    );
    subjectSel.innerHTML = [
      `<option value="">${escapeHTML(pick(exam.papers[0].name))}</option>`,
      ...subjects.map((s) => `<option value="${s.id}">${escapeHTML(pick(s.name))}</option>`),
    ].join('');
    subjectSel.value = selectedSubjectId;
  }

  // PYQs for the current exam (and, for subject-wise exams, the chosen paper/subject only).
  function getPyqs(year = null) {
    const list = filterQuestions({ examId: selectedExamId, pyqOnly: true, year });
    const exam = getExamById(selectedExamId);
    if (exam?.levels) return list.filter((q) => q.papers.includes(selectedLevelId));
    if (!isSubjectWise(exam)) return list;
    return list.filter((q) =>
      selectedSubjectId ? q.subject === selectedSubjectId : !String(q.subject).startsWith('set-p2-'));
  }

  async function reload() {
    const token = ++loadToken;
    const busy = [subjectSel, yearSel, sessSel];
    busy.forEach((el) => { el.disabled = true; });
    currentFiltered = [];
    resultsEl.innerHTML = `<div class="alert alert-info">${escapeHTML(t('loadingQuestions'))}</div>`;
    await ensureExamPacksLoaded(selectedExamId, { subjectId: selectedSubjectId });
    if (token !== loadToken) return; // a newer selection is already loading
    busy.forEach((el) => { el.disabled = false; });
    syncSubjectControl();
    syncDependentControls({ updateYears: true, updateSessions: true });
  }

  function syncDependentControls({ updateYears = true, updateSessions = true } = {}) {
    const exam = getExamById(selectedExamId);
    currentExam = exam;
    const allPyqs = getPyqs();
    const years = [...new Set(allPyqs.map((q) => q.year).filter(Boolean))].sort((a, b) => b - a);

    if (updateYears) {
      yearSel.innerHTML = [
        `<option value="all">${t('pyq.allYears')}</option>`,
        ...years.map((y) => `<option value="${y}">${y}</option>`),
      ].join('');
      yearSel.value = String(selectedYear);
    }

    const yearFiltered = getPyqs(selectedYear);
    const sessions = [...new Set(yearFiltered.map((q) => q.session).filter(Boolean))];
    if (selectedSession !== 'all' && !sessions.includes(selectedSession)) selectedSession = 'all';

    if (updateSessions) {
      if (sessions.length) {
        sessField.classList.remove('hidden');
        sessSel.innerHTML = [
          `<option value="all">All Sessions (${yearFiltered.length})</option>`,
          ...sessions.map((s) => {
            const cnt = yearFiltered.filter((q) => q.session === s).length;
            return `<option value="${escapeHTML(s)}">${escapeHTML(s)} (${cnt})</option>`;
          }),
        ].join('');
        sessSel.value = selectedSession;
      } else {
        sessField.classList.add('hidden');
        sessSel.innerHTML = '';
      }
    }

    const filtered = selectedSession === 'all'
      ? yearFiltered
      : yearFiltered.filter((q) => q.session === selectedSession);
    currentFiltered = filtered;

    const offlineMissing = filtered.length === 0 && hasOfflineMissingForExam(selectedExamId, { subjectId: selectedSubjectId });
    resultsEl.innerHTML = filtered.length === 0
      ? `
        <div class="alert ${offlineMissing ? 'alert-warning' : 'alert-info'}">
          <p style="margin-bottom: 10px;">${offlineMissing ? escapeHTML(t('offlinePackNotDownloaded')) : t('pyq.noPyq')}</p>
          <a href="tools/manager.html" class="btn btn-sm btn-primary">${t('tiles.managerTitle')}</a>
        </div>
      `
      : `
        <div class="alert alert-success">
          <strong>${filtered.length}</strong> verified Previous Year Questions available for ${escapeHTML(pick(exam.name))}${selectedSession !== 'all' ? ` — ${escapeHTML(selectedSession)}` : selectedYear !== 'all' ? ` (${selectedYear})` : ''}.
        </div>
        <div class="row">
          <button type="button" class="btn btn-primary btn-lg" id="pyq-practice-btn">${t('pyq.modePractice')}</button>
          <button type="button" class="btn btn-secondary btn-lg" id="pyq-original-btn">${t('pyq.modeOriginal')}</button>
        </div>
      `;

    const pracBtn = resultsEl.querySelector('#pyq-practice-btn');
    if (pracBtn) {
      pracBtn.addEventListener('click', () => {
        const qLang = getState().settings.preferredQuestionLang || 'en';
        const picked = selectQuestions(currentFiltered, currentFiltered.length, getState().seen, { originalOrder: true });
        const items = picked.map((q) => buildQuizItem(q, qLang, null, false));
        startQuizSession(container, {
          mode: 'pyq',
          title: `${pick(currentExam.name)} — Previous Year Questions${selectedYear !== 'all' ? ` (${selectedYear})` : ''}`,
          examId: selectedExamId,
          items,
          questionLang: qLang,
          onExit: () => navigate('home'),
        });
      });
    }

    const origBtn = resultsEl.querySelector('#pyq-original-btn');
    if (origBtn) {
      origBtn.addEventListener('click', () => {
        const qLang = getState().settings.preferredQuestionLang || 'en';
        const paper = currentExam.papers.find((p) => p.id === selectedLevelId) || currentExam.papers[0];
        const picked = selectQuestions(currentFiltered, currentFiltered.length, getState().seen, { originalOrder: true });
        const items = picked.map((q) => buildQuizItem(q, qLang, null, false));
        const mins = Math.max(5, Math.round((paper.durationMinutes * items.length) / paper.totalQuestions));
        startQuizSession(container, {
          mode: 'mock',
          title: `${pick(currentExam.name)} — PYQ Original Order${selectedYear !== 'all' ? ` (${selectedYear})` : ''}`,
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

  examSel.addEventListener('change', (e) => {
    selectedExamId = e.target.value;
    selectedSubjectId = '';
    selectedYear = 'all';
    selectedSession = 'all';
    subjectField.classList.add('hidden');
    reload();
  });

  subjectSel.addEventListener('change', (e) => {
    if (getExamById(selectedExamId)?.levels) selectedLevelId = e.target.value;
    else selectedSubjectId = e.target.value;
    selectedYear = 'all';
    selectedSession = 'all';
    reload();
  });

  yearSel.addEventListener('change', (e) => {
    selectedYear = e.target.value;
    selectedSession = 'all';
    syncDependentControls({ updateYears: false, updateSessions: true });
  });

  sessSel.addEventListener('change', (e) => {
    selectedSession = e.target.value;
    syncDependentControls({ updateYears: false, updateSessions: false });
  });

  container.querySelector('#pyq-back-btn').addEventListener('click', () => navigate('home'));

  syncSubjectControl();
  syncDependentControls({ updateYears: true, updateSessions: true });
}
