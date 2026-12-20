// PREPSPHERE Practice Mode Setup & Launcher

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById, getPermittedLanguages } from '../core/exams.js';
import {
  filterQuestions,
  getTopicsFor,
  selectQuestions,
  buildQuizItem,
  ensureExamPacksLoaded,
  hasOfflineMissingForExam,
} from '../core/questions.js';
import { getState, updateSettings } from '../core/storage.js';
import { announce, escapeHTML } from '../core/a11y.js';
import { startQuizSession } from './quiz-engine.js';

export async function renderPracticeView(container, { navigate }) {
  const state = getState();
  const exams = getExams();

  let selectedExamId = state.settings.preferredExam || exams[0]?.id;
  await ensureExamPacksLoaded(selectedExamId);
  let selectedPaperId = 'all';
  let selectedSubjectId = 'all';
  let selectedTopic = 'all';
  let selectedDifficulty = 'progressive';
  let selectedCount = '10';
  let customCount = 15;
  let selectedQLang = state.settings.preferredQuestionLang || 'en';
  let confidenceOpt = Boolean(state.settings.confidenceTracking);
  let autoAdvanceOpt = Boolean(state.settings.autoAdvance);

  container.innerHTML = `
    <section class="card stack" aria-labelledby="practice-heading">
      <div>
        <h1 id="practice-heading" tabindex="-1">${t('practice.title')}</h1>
        <p>${t('practice.subtitle')}</p>
      </div>

      <div class="form-grid">
        <div class="field">
          <label for="pr-exam">${t('practice.exam')}</label>
          <select id="pr-exam" class="select">
            ${exams
              .map((ex) => `<option value="${ex.id}" ${ex.id === selectedExamId ? 'selected' : ''}>${escapeHTML(pick(ex.name))}</option>`)
              .join('')}
          </select>
        </div>

        <div class="field">
          <label for="pr-paper">${t('practice.category')}</label>
          <select id="pr-paper" class="select"></select>
        </div>

        <div class="field">
          <label for="pr-subject">${t('practice.subject')}</label>
          <select id="pr-subject" class="select"></select>
        </div>

        <div class="field">
          <label for="pr-topic">${t('practice.topic')}</label>
          <select id="pr-topic" class="select"></select>
        </div>

        <div class="field">
          <label for="pr-difficulty">${t('practice.difficulty')}</label>
          <select id="pr-difficulty" class="select">
            <option value="progressive" ${selectedDifficulty === 'progressive' ? 'selected' : ''}>${t('practice.diffProgressive')}</option>
            <option value="mixed" ${selectedDifficulty === 'mixed' ? 'selected' : ''}>${t('practice.diffMixed')}</option>
            <option value="easy" ${selectedDifficulty === 'easy' ? 'selected' : ''}>${t('practice.diffEasy')}</option>
            <option value="medium" ${selectedDifficulty === 'medium' ? 'selected' : ''}>${t('practice.diffMedium')}</option>
            <option value="hard" ${selectedDifficulty === 'hard' ? 'selected' : ''}>${t('practice.diffHard')}</option>
          </select>
        </div>

        <div class="field">
          <label for="pr-count">${t('practice.count')}</label>
          <select id="pr-count" class="select">
            <option value="10" ${selectedCount === '10' ? 'selected' : ''}>10</option>
            <option value="20" ${selectedCount === '20' ? 'selected' : ''}>20</option>
            <option value="50" ${selectedCount === '50' ? 'selected' : ''}>50</option>
            <option value="100" ${selectedCount === '100' ? 'selected' : ''}>100</option>
            <option value="custom" ${selectedCount === 'custom' ? 'selected' : ''}>${t('practice.customCount')}</option>
            <option value="0" ${selectedCount === '0' ? 'selected' : ''}>${t('practice.untilStop')}</option>
          </select>
        </div>

        <div class="field hidden" id="pr-custom-count-field">
          <label for="pr-custom-count">${t('practice.customCount')}</label>
          <input id="pr-custom-count" type="number" class="input" min="1" max="500" value="${customCount}">
        </div>

        <div class="field">
          <label for="pr-qlang">${t('practice.questionLang')}</label>
          <select id="pr-qlang" class="select"></select>
          <span class="field-hint hidden" id="pr-qlang-note">${t('practice.langNoteEnglishOnly')}</span>
        </div>
      </div>

      <div>
        <label class="toggle-row">
          <span>${t('practice.confidenceOpt')}</span>
          <input type="checkbox" id="pr-conf-opt" ${confidenceOpt ? 'checked' : ''}>
        </label>
        <label class="toggle-row">
          <span>${t('practice.autoAdvanceOpt')}</span>
          <input type="checkbox" id="pr-auto-opt" ${autoAdvanceOpt ? 'checked' : ''}>
        </label>
      </div>

      <div id="pr-status-alert" class="alert alert-info" role="status"></div>

      <div class="row">
        <button type="button" class="btn btn-primary btn-lg" id="pr-start-btn">${t('practice.startBtn')}</button>
        <button type="button" class="btn btn-lg" id="pr-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  const examSel = container.querySelector('#pr-exam');
  const paperSel = container.querySelector('#pr-paper');
  const subjectSel = container.querySelector('#pr-subject');
  const topicSel = container.querySelector('#pr-topic');
  const diffSel = container.querySelector('#pr-difficulty');
  const countSel = container.querySelector('#pr-count');
  const customField = container.querySelector('#pr-custom-count-field');
  const customInput = container.querySelector('#pr-custom-count');
  const qlangSel = container.querySelector('#pr-qlang');
  const qlangNote = container.querySelector('#pr-qlang-note');
  const statusAlert = container.querySelector('#pr-status-alert');
  const startBtn = container.querySelector('#pr-start-btn');

  let currentExam = null;
  let currentMatchingPool = [];

  function syncSetup({ updatePapers = true, updateSubjects = true, updateTopics = true, updateLangs = true } = {}) {
    const exam = getExamById(selectedExamId);
    currentExam = exam;
    const permittedLangs = getPermittedLanguages(selectedExamId, selectedSubjectId === 'all' ? null : selectedSubjectId);
    if (!permittedLangs.includes(selectedQLang)) {
      selectedQLang = permittedLangs[0];
    }

    if (updatePapers) {
      paperSel.innerHTML = [
        `<option value="all">All Categories / Papers</option>`,
        ...(exam?.papers || []).map((p) => `<option value="${p.id}">${escapeHTML(pick(p.name))}</option>`),
      ].join('');
      paperSel.value = selectedPaperId;
    }

    if (updateSubjects) {
      subjectSel.innerHTML = [
        `<option value="all">${t('practice.allSubjects')} (${filterQuestions({ examId: selectedExamId, lang: selectedQLang }).length})</option>`,
        ...(exam?.subjects || []).map((s) => {
          const n = filterQuestions({ examId: selectedExamId, subjectId: s.id, lang: selectedQLang }).length;
          return `<option value="${s.id}">${escapeHTML(pick(s.name))}${n > 0 ? ` (${n})` : ''}</option>`;
        }),
      ].join('');
      subjectSel.value = selectedSubjectId;
    }

    if (updateTopics) {
      const topics = getTopicsFor(selectedExamId, selectedSubjectId === 'all' ? null : selectedSubjectId, selectedQLang);
      topicSel.innerHTML = [
        `<option value="all">${t('practice.allTopics')}</option>`,
        ...topics.map((tp) => `<option value="${escapeHTML(tp.key)}">${escapeHTML(pick(tp.label))} (${tp.count})</option>`),
      ].join('');
      topicSel.value = selectedTopic;
    }

    if (updateLangs) {
      qlangSel.disabled = permittedLangs.length === 1;
      qlangSel.innerHTML = [
        permittedLangs.includes('en') ? `<option value="en">English</option>` : '',
        permittedLangs.includes('ml') ? `<option value="ml">മലയാളം (Malayalam)</option>` : '',
      ].join('');
      qlangSel.value = selectedQLang;
      qlangNote.classList.toggle('hidden', !(permittedLangs.length === 1 && permittedLangs[0] === 'en'));
    }

    customField.classList.toggle('hidden', selectedCount !== 'custom');

    const matchingPool = filterQuestions({
      examId: selectedExamId,
      paperId: selectedPaperId === 'all' ? null : selectedPaperId,
      subjectId: selectedSubjectId,
      topic: selectedTopic,
      difficulty: selectedDifficulty,
      lang: selectedQLang,
    });
    currentMatchingPool = matchingPool;

    const requestedCount = selectedCount === 'custom' ? Number(customCount) : Number(selectedCount);
    const showFewerNotice = requestedCount > 0 && matchingPool.length > 0 && matchingPool.length < requestedCount;

    const offlineMissing = matchingPool.length === 0 && hasOfflineMissingForExam(selectedExamId, { subjectId: selectedSubjectId });
    statusAlert.className = `alert ${matchingPool.length ? 'alert-info' : 'alert-warning'}`;
    statusAlert.textContent = offlineMissing
      ? t('offlinePackNotDownloaded')
      : matchingPool.length === 0
        ? t('practice.noQuestions')
        : showFewerNotice
          ? t('practice.fewerNotice', { available: matchingPool.length, requested: requestedCount })
          : t('practice.availableInfo', { n: matchingPool.length });

    startBtn.disabled = matchingPool.length === 0;
  }

  examSel.addEventListener('change', async (e) => {
    selectedExamId = e.target.value;
    selectedPaperId = 'all';
    selectedSubjectId = 'all';
    selectedTopic = 'all';
    updateSettings({ preferredExam: selectedExamId });
    statusAlert.className = 'alert alert-info';
    statusAlert.textContent = t('loadingQuestions');
    startBtn.disabled = true;
    await ensureExamPacksLoaded(selectedExamId);
    syncSetup({ updatePapers: true, updateSubjects: true, updateTopics: true, updateLangs: true });
  });

  paperSel.addEventListener('change', (e) => {
    selectedPaperId = e.target.value;
    syncSetup({ updatePapers: false, updateSubjects: false, updateTopics: false, updateLangs: false });
  });

  subjectSel.addEventListener('change', async (e) => {
    selectedSubjectId = e.target.value;
    selectedTopic = 'all';
    let loadedNewPack = false;
    if (selectedExamId === 'kerala-set' && selectedSubjectId.startsWith('set-p2-')) {
      statusAlert.className = 'alert alert-info';
      statusAlert.textContent = t('loadingQuestions');
      startBtn.disabled = true;
      await ensureExamPacksLoaded(selectedExamId, { subjectId: selectedSubjectId });
      loadedNewPack = true;
    }
    syncSetup({ updatePapers: false, updateSubjects: loadedNewPack, updateTopics: true, updateLangs: true });
  });

  topicSel.addEventListener('change', (e) => {
    selectedTopic = e.target.value;
    syncSetup({ updatePapers: false, updateSubjects: false, updateTopics: false, updateLangs: false });
  });

  diffSel.addEventListener('change', (e) => {
    selectedDifficulty = e.target.value;
    syncSetup({ updatePapers: false, updateSubjects: false, updateTopics: false, updateLangs: false });
  });

  countSel.addEventListener('change', (e) => {
    selectedCount = e.target.value;
    syncSetup({ updatePapers: false, updateSubjects: false, updateTopics: false, updateLangs: false });
  });

  customInput.addEventListener('input', (e) => {
    customCount = Math.max(1, Number(e.target.value) || 1);
    syncSetup({ updatePapers: false, updateSubjects: false, updateTopics: false, updateLangs: false });
  });

  qlangSel.addEventListener('change', (e) => {
    selectedQLang = e.target.value;
    updateSettings({ preferredQuestionLang: selectedQLang });
    syncSetup({ updatePapers: false, updateSubjects: true, updateTopics: true, updateLangs: false });
  });

  container.querySelector('#pr-conf-opt').addEventListener('change', (e) => {
    confidenceOpt = e.target.checked;
    updateSettings({ confidenceTracking: confidenceOpt });
  });

  container.querySelector('#pr-auto-opt').addEventListener('change', (e) => {
    autoAdvanceOpt = e.target.checked;
    updateSettings({ autoAdvance: autoAdvanceOpt });
  });

  container.querySelector('#pr-back-btn').addEventListener('click', () => navigate('home'));

  startBtn.addEventListener('click', () => {
    const count = selectedCount === 'custom' ? Math.max(1, Number(customCount) || 10) : Number(selectedCount);
    const endless = count === 0;
    const progressive = selectedDifficulty === 'progressive';
    const picked = selectQuestions(currentMatchingPool, count, getState().seen, { progressive, endless });
    const items = picked.map((q) => buildQuizItem(q, selectedQLang));

    if (!items.length) {
      announce(t('practice.noQuestions'));
      return;
    }

    const subjectObj = currentExam?.subjects?.find((s) => s.id === selectedSubjectId);
    const sessionTitle = `${pick(currentExam?.name)} · ${subjectObj ? pick(subjectObj.name) : t('practice.allSubjects')}`;

    startQuizSession(container, {
      mode: 'practice',
      title: sessionTitle,
      examId: selectedExamId,
      items,
      questionLang: selectedQLang,
      endless,
      confidenceEnabled: confidenceOpt,
      autoAdvance: autoAdvanceOpt,
      onExit: () => navigate('home'),
      onRetry: () => renderPracticeView(container, { navigate }),
    });
  });

  syncSetup({ updatePapers: true, updateSubjects: true, updateTopics: true, updateLangs: true });
}
