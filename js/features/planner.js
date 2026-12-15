// PREPSPHERE Offline Smart Study Planner
// Works 100% offline without any paid AI service. Generates realistic daily targets,
// revision blocks, and mock exams based on exam date, daily time, and selected subjects.

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import { getState, persistState } from '../core/storage.js';
import { announce, escapeHTML, restoreFocus } from '../core/a11y.js';

function generateOfflinePlan({ examId, examDate, dailyMinutes, subjectIds, preferredSlot }) {
  const exam = getExamById(examId);
  const subjects = (exam?.subjects || []).filter((s) => !subjectIds.length || subjectIds.includes(s.id));
  const pool = subjects.length ? subjects : (exam?.subjects || []);
  const days = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];

  const tasks = [];
  const practiceMin = Math.max(15, Math.round(dailyMinutes * 0.55));
  const revisionMin = Math.max(10, Math.round(dailyMinutes * 0.25));
  const notesMin = Math.max(10, dailyMinutes - practiceMin - revisionMin);

  days.forEach((dayLabel, idx) => {
    const subj = pool[idx % Math.max(1, pool.length)];
    const subjName = subj ? pick(subj.name) : 'General Paper';

    if (idx === 6) {
      tasks.push({
        id: `t-${idx}-mock`,
        day: dayLabel,
        title: `Full / Scaled Mock Examination (${pick(exam?.name)})`,
        type: 'mock',
        minutes: Math.max(30, dailyMinutes),
        done: false,
      });
      tasks.push({
        id: `t-${idx}-rev`,
        day: dayLabel,
        title: 'Review Mock Exam Mistakes & Weak Topics',
        type: 'revision',
        minutes: 20,
        done: false,
      });
    } else {
      tasks.push({
        id: `t-${idx}-prac`,
        day: dayLabel,
        title: `Practice Session: ${subjName}`,
        type: 'practice',
        minutes: practiceMin,
        done: false,
      });
      tasks.push({
        id: `t-${idx}-rev`,
        day: dayLabel,
        title: 'Smart Revision: Wrong Answers & Spaced Repetition',
        type: 'revision',
        minutes: revisionMin,
        done: false,
      });
      tasks.push({
        id: `t-${idx}-notes`,
        day: dayLabel,
        title: `Flashcards & Study Notes (${subjName})`,
        type: 'study',
        minutes: notesMin,
        done: false,
      });
    }
  });

  return {
    examId,
    examDate,
    dailyMinutes,
    subjectIds,
    preferredSlot,
    createdAt: new Date().toISOString(),
    tasks,
  };
}

export function renderPlannerView(container, { navigate }) {
  const state = getState();
  const exams = getExams();
  let editing = !state.studyPlan;

  function render() {
    const plan = state.studyPlan;

    if (editing || !plan) {
      const defExamId = plan?.examId || state.settings.preferredExam || exams[0]?.id;
      const exam = getExamById(defExamId);
      const defDate = plan?.examDate || new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
      const defMins = plan?.dailyMinutes || 60;
      const defSlot = plan?.preferredSlot || 'Morning';
      const checkedSubjs = new Set(plan?.subjectIds || (exam?.subjects || []).slice(0, 4).map((s) => s.id));

      container.innerHTML = `
        <section class="card stack" aria-labelledby="pl-heading">
          <div>
            <h1 id="pl-heading" tabindex="-1">${t('tiles.plannerTitle')}</h1>
            <p>${t('tiles.plannerDesc')}</p>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="pl-exam">Examination</label>
              <select id="pl-exam" class="select">
                ${exams.map((ex) => `<option value="${ex.id}" ${ex.id === defExamId ? 'selected' : ''}>${escapeHTML(pick(ex.name))}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="pl-date">Target Examination Date</label>
              <input type="date" id="pl-date" class="input" value="${escapeHTML(defDate)}">
            </div>

            <div class="field">
              <label for="pl-mins">Daily Study Time (minutes)</label>
              <select id="pl-mins" class="select">
                ${[30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${Number(defMins) === m ? 'selected' : ''}>${m} minutes / day</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="pl-slot">Preferred Study Schedule</label>
              <select id="pl-slot" class="select">
                ${['Morning', 'Afternoon', 'Evening', 'Night', 'Flexible'].map((sl) => `<option value="${sl}" ${defSlot === sl ? 'selected' : ''}>${sl}</option>`).join('')}
              </select>
            </div>
          </div>

          <fieldset style="border:1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 14px;">
            <legend style="font-weight:700; padding:0 6px;">Subjects to Focus On</legend>
            <div class="form-grid">
              ${(exam?.subjects || [])
                .map(
                  (s) => `
                    <label class="row" style="cursor:pointer;">
                      <input type="checkbox" class="pl-subj-cb" value="${s.id}" ${checkedSubjs.has(s.id) ? 'checked' : ''} style="width:20px; height:20px;">
                      <span>${escapeHTML(pick(s.name))}</span>
                    </label>
                  `
                )
                .join('')}
            </div>
          </fieldset>

          <div class="row">
            <button type="button" class="btn btn-primary btn-lg" id="pl-generate-btn">Generate Offline Study Plan</button>
            ${plan ? `<button type="button" class="btn btn-lg" id="pl-cancel-btn">Cancel</button>` : ''}
            <button type="button" class="btn btn-lg" id="pl-home-btn">${t('result.backHome')}</button>
          </div>
        </section>
      `;

      container.querySelector('#pl-exam').addEventListener('change', (e) => {
        state.studyPlan = { ...(plan || {}), examId: e.target.value, subjectIds: [] };
        render();
        restoreFocus(container, '#pl-exam');
      });

      container.querySelector('#pl-generate-btn').addEventListener('click', () => {
        const examId = container.querySelector('#pl-exam').value;
        const examDate = container.querySelector('#pl-date').value;
        const dailyMinutes = Number(container.querySelector('#pl-mins').value) || 60;
        const preferredSlot = container.querySelector('#pl-slot').value;
        const subjectIds = [...container.querySelectorAll('.pl-subj-cb:checked')].map((cb) => cb.value);

        state.studyPlan = generateOfflinePlan({ examId, examDate, dailyMinutes, subjectIds, preferredSlot });
        persistState();
        editing = false;
        announce('Your offline study plan has been created.');
        render();
      });

      container.querySelector('#pl-cancel-btn')?.addEventListener('click', () => {
        editing = false;
        render();
      });
      container.querySelector('#pl-home-btn').addEventListener('click', () => navigate('home'));
      return;
    }

    // Active Plan View
    const exam = getExamById(plan.examId);
    const totalTasks = plan.tasks.length;
    const completedTasks = plan.tasks.filter((tk) => tk.done).length;
    const pct = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const daysLeft = plan.examDate
      ? Math.max(0, Math.ceil((new Date(plan.examDate) - new Date()) / 86400000))
      : null;

    container.innerHTML = `
      <section class="stack" aria-labelledby="pl-active-heading">
        <div class="card">
          <div class="row-between">
            <div>
              <h1 id="pl-active-heading" tabindex="-1">${t('tiles.plannerTitle')} — ${escapeHTML(pick(exam?.name))}</h1>
              <p class="field-hint">
                Daily Target: ${plan.dailyMinutes} min · Preferred Time: ${escapeHTML(plan.preferredSlot)}
                ${daysLeft !== null ? ` · Target Date: ${escapeHTML(plan.examDate)} (${daysLeft} days left)` : ''}
              </p>
            </div>
            <button type="button" class="btn btn-sm" id="pl-edit-btn">Modify Plan</button>
          </div>

          <div style="margin-top: 12px;">
            <div class="row-between" style="margin-bottom: 6px;">
              <strong>Weekly Plan Progress</strong>
              <span>${completedTasks} / ${totalTasks} completed (${pct}%)</span>
            </div>
            <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-fill" style="width:${pct}%;"></div>
            </div>
          </div>
        </div>

        <div class="card">
          <h2>Your 7-Day Rolling Schedule</h2>
          <div class="stack">
            ${plan.tasks
              .map(
                (tk) => `
                  <label class="toggle-row" style="cursor:pointer;">
                    <span>
                      <span class="badge">${escapeHTML(tk.day)}</span>
                      <span class="badge">${tk.minutes} min</span>
                      <strong style="${tk.done ? 'text-decoration: line-through; opacity: 0.7;' : ''}">${escapeHTML(tk.title)}</strong>
                    </span>
                    <input type="checkbox" data-task-id="${tk.id}" ${tk.done ? 'checked' : ''}>
                  </label>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="row">
          <button type="button" class="btn btn-primary" id="pl-go-prac">Start Practice Now</button>
          <button type="button" class="btn" id="pl-home-btn">${t('result.backHome')}</button>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-task-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const task = plan.tasks.find((tk) => tk.id === cb.dataset.taskId);
        if (!task) return;
        task.done = cb.checked;
        persistState();
        announce(task.done ? `Marked completed: ${task.title}` : `Marked pending: ${task.title}`);
        render();
      });
    });

    container.querySelector('#pl-edit-btn').addEventListener('click', () => {
      editing = true;
      render();
    });
    container.querySelector('#pl-go-prac').addEventListener('click', () => navigate('practice'));
    container.querySelector('#pl-home-btn').addEventListener('click', () => navigate('home'));
  }

  render();
}
