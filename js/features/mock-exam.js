// PREPSPHERE Realistic Mock Examination Mode
// Enforces exact official examination rules, negative marking, duration, and PwBD extended time.

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById, getPaperById } from '../core/exams.js';
import { filterQuestions, selectQuestions, buildQuizItem } from '../core/questions.js';
import { getState, updateSettings } from '../core/storage.js';
import { escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

export function renderMockExamView(container, { navigate }) {
  const state = getState();
  const exams = getExams();

  let selectedExamId = state.settings.preferredExam || exams[0]?.id;
  let selectedPaperId = getExamById(selectedExamId)?.papers[0]?.id;
  let selectedQLang = state.settings.preferredQuestionLang || 'en';
  let extendedTime = false;
  let untimedCustom = false;

  function renderSetup() {
    const exam = getExamById(selectedExamId);
    const paper = getPaperById(selectedExamId, selectedPaperId);
    const permittedLangs = paper?.permittedLanguages || exam?.permittedLanguages || ['en'];
    if (!permittedLangs.includes(selectedQLang)) selectedQLang = permittedLangs[0];

    const pool = filterQuestions({ examId: selectedExamId, lang: selectedQLang });
    const actualCount = Math.min(pool.length, paper.totalQuestions);
    const isScaled = pool.length > 0 && pool.length < paper.totalQuestions;

    // Proportional timer when bank has fewer questions than full official paper
    const baseMinutes = isScaled
      ? Math.max(5, Math.round((paper.durationMinutes * actualCount) / paper.totalQuestions))
      : paper.durationMinutes;

    const extraMinutes = extendedTime
      ? Math.round((baseMinutes / 60) * (paper.extendedTimePerHourMinutes || 20))
      : 0;
    const totalMinutes = baseMinutes + extraMinutes;

    container.innerHTML = `
      <section class="card stack" aria-labelledby="mock-heading">
        <div>
          <h1 id="mock-heading" tabindex="-1">${t('mock.title')}</h1>
          <p>${t('mock.subtitle')}</p>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="mk-exam">${t('mock.selectExam')}</label>
            <select id="mk-exam" class="select">
              ${exams
                .map((ex) => `<option value="${ex.id}" ${ex.id === selectedExamId ? 'selected' : ''}>${escapeHTML(pick(ex.name))}</option>`)
                .join('')}
            </select>
          </div>

          <div class="field">
            <label for="mk-paper">${t('mock.selectPaper')}</label>
            <select id="mk-paper" class="select">
              ${(exam?.papers || [])
                .map((p) => `<option value="${p.id}" ${p.id === paper.id ? 'selected' : ''}>${escapeHTML(pick(p.name))}</option>`)
                .join('')}
            </select>
          </div>

          <div class="field">
            <label for="mk-lang">${t('practice.questionLang')}</label>
            <select id="mk-lang" class="select" ${permittedLangs.length === 1 ? 'disabled' : ''}>
              ${permittedLangs.includes('en') ? `<option value="en" ${selectedQLang === 'en' ? 'selected' : ''}>English</option>` : ''}
              ${permittedLangs.includes('ml') ? `<option value="ml" ${selectedQLang === 'ml' ? 'selected' : ''}>മലയാളം (Malayalam)</option>` : ''}
            </select>
          </div>

          <div class="field">
            <label for="mk-ext">${t('mock.extendedTimeLabel')}</label>
            <select id="mk-ext" class="select" ${untimedCustom ? 'disabled' : ''}>
              <option value="none" ${!extendedTime ? 'selected' : ''}>${t('mock.extendedTimeNone')}</option>
              <option value="20" ${extendedTime ? 'selected' : ''}>${t('mock.extendedTime20')}</option>
            </select>
            <span class="field-hint">${t('mock.extendedTimeNote')}</span>
          </div>
        </div>

        <label class="toggle-row">
          <span>
            <strong>Untimed Relaxed Mode (Custom Practice Test — No Timer)</strong><br>
            <span class="field-hint">Attempt this paper at your own pace with no countdown timer. Clearly labelled as a Custom Practice Test rather than an official timed simulation.</span>
          </span>
          <input type="checkbox" id="mk-untimed" ${untimedCustom ? 'checked' : ''}>
        </label>

        <div class="table-wrap">
          <table class="data-table">
            <caption>${t('mock.rulesHeading')} — ${escapeHTML(pick(exam.name))} (${escapeHTML(pick(paper.name))})</caption>
            <tbody>
              <tr><th scope="row">${t('mock.questions')}</th><td>${paper.totalQuestions} MCQs</td></tr>
              <tr><th scope="row">${t('mock.duration')}</th><td>${paper.durationMinutes} minutes${extendedTime ? ` (+${extraMinutes} min extended = ${totalMinutes} min for this attempt)` : ''}</td></tr>
              <tr><th scope="row">${t('mock.maxMarks')}</th><td>${paper.maxMarks} marks</td></tr>
              <tr><th scope="row">${t('mock.correctMark')}</th><td>+${paper.marksCorrect}</td></tr>
              <tr><th scope="row">${t('mock.negativeMark')}</th><td>${escapeHTML(pick(paper.negativeMarkLabel))}</td></tr>
              <tr><th scope="row">${t('mock.unanswered')}</th><td>0 marks</td></tr>
              <tr><th scope="row">${t('mock.allowedLangs')}</th><td>${permittedLangs.map((l) => (l === 'ml' ? 'Malayalam' : 'English')).join(' / ')}</td></tr>
            </tbody>
          </table>
        </div>

        ${paper.officialDurationNote ? `<p class="field-hint">${escapeHTML(pick(paper.officialDurationNote))}</p>` : ''}

        ${isScaled ? `
          <div class="alert alert-info" role="note">
            ${escapeHTML(t('mock.customNotice', { available: pool.length, standard: paper.totalQuestions }))}
            (Scaled mock timer: ${totalMinutes} minutes)
          </div>
        ` : ''}

        <div class="row">
          <button type="button" class="btn btn-primary btn-lg" id="mk-start-btn" ${actualCount === 0 ? 'disabled' : ''}>
            ${t('mock.startMockBtn')} (${actualCount} Qs · ${totalMinutes} min)
          </button>
          <button type="button" class="btn btn-lg" id="mk-back-btn">${t('result.backHome')}</button>
        </div>
      </section>
    `;

    container.querySelector('#mk-exam').addEventListener('change', (e) => {
      selectedExamId = e.target.value;
      selectedPaperId = getExamById(selectedExamId)?.papers[0]?.id;
      updateSettings({ preferredExam: selectedExamId });
      renderSetup();
    });

    container.querySelector('#mk-paper').addEventListener('change', (e) => {
      selectedPaperId = e.target.value;
      renderSetup();
    });

    container.querySelector('#mk-lang').addEventListener('change', (e) => {
      selectedQLang = e.target.value;
      renderSetup();
    });

    container.querySelector('#mk-ext').addEventListener('change', (e) => {
      extendedTime = e.target.value === '20';
      renderSetup();
    });

    container.querySelector('#mk-untimed').addEventListener('change', (e) => {
      untimedCustom = e.target.checked;
      renderSetup();
    });

    container.querySelector('#mk-back-btn').addEventListener('click', () => navigate('home'));

    container.querySelector('#mk-start-btn').addEventListener('click', () => {
      // Mock exam does NOT force easy-to-hard progression (follows realistic random/exam mix)
      const picked = selectQuestions(pool, actualCount, getState().seen, { progressive: false });
      const items = picked.map((q) => buildQuizItem(q, selectedQLang));

      startQuizSession(container, {
        mode: 'mock',
        title: `${pick(exam.name)} — ${pick(paper.name)}${untimedCustom ? ' (Custom Untimed Practice Test)' : isScaled ? ' (Scaled Mock)' : ''}`,
        examId: selectedExamId,
        paper,
        items,
        questionLang: selectedQLang,
        durationSeconds: untimedCustom ? 0 : totalMinutes * 60,
        extendedTimeApplied: untimedCustom ? false : extendedTime,
        onExit: () => navigate('home'),
        onRetry: () => renderMockExamView(container, { navigate }),
      });
    });
  }

  renderSetup();
}
