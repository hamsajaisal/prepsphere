// PREPSPHERE Home Screen — Clean, Adult-Oriented, Universally Accessible Dashboard

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import { filterQuestions, questionBank } from '../core/questions.js';
import { getState, updateSettings, clearActiveSession } from '../core/storage.js';
import { announce, escapeHTML } from '../core/a11y.js';

export function renderHomeView(container, { navigate, resumeSession }) {
  const state = getState();
  const exams = getExams();
  const preferredExam = getExamById(state.settings.preferredExam);
  const acc = state.stats.totalAttempted
    ? Math.round((state.stats.totalFirstAttemptCorrect / state.stats.totalAttempted) * 100)
    : 0;

  const active = state.activeSession;
  const resumeHTML = active
    ? `
      <div class="alert alert-info" role="region" aria-label="${t('home.resumeBanner')}">
        <div class="row-between">
          <div>
            <strong>${t('home.resumeBanner')}</strong>
            <p style="margin: 4px 0 0;">${escapeHTML(t('home.resumeDesc', {
              mode: active.title || active.mode,
              answered: active.answeredCount || 0,
              total: active.totalCount || 0,
            }))}</p>
          </div>
          <div class="row">
            <button type="button" class="btn btn-primary btn-sm" id="resume-session-btn">${t('home.resumeBtn')}</button>
            <button type="button" class="btn btn-sm" id="discard-session-btn">${t('home.discardBtn')}</button>
          </div>
        </div>
      </div>
    `
    : '';

  const examCardsHTML = exams
    .map((ex) => {
      // packs load only when needed, so take the total from the manifest
      const listed = (questionBank.manifest?.packs || [])
        .filter((p) => p.examId === ex.id)
        .reduce((sum, p) => sum + (p.questionCount || 0), 0);
      const count = Math.max(listed, filterQuestions({ examId: ex.id }).length);
      const isSelected = preferredExam?.id === ex.id;
      return `
        <article class="card card-interactive exam-card ${isSelected ? 'selected' : ''}">
          <div class="row-between">
            <h3 style="margin:0;">${escapeHTML(pick(ex.name))}</h3>
            ${isSelected ? `<span class="badge badge-primary">${t('home.selectedBadge')}</span>` : ''}
          </div>
          <p class="field-hint" style="margin:0;">${escapeHTML(pick(ex.fullName))}</p>
          <p style="font-size: var(--text-sm); margin:0;">${escapeHTML(pick(ex.description))}</p>
          <div class="row-between" style="margin-top:auto; padding-top:8px;">
            <span class="badge">${escapeHTML(t('home.questionsAvailable', { n: count }))}</span>
            <div class="row">
              <button type="button" class="btn btn-sm ${isSelected ? 'btn-primary' : ''}" data-select-exam="${ex.id}">
                ${isSelected ? t('nav.practice') : t('home.changeExam')}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  container.innerHTML = `
    <section class="hero-card" aria-labelledby="home-heading">
      <h1 id="home-heading" tabindex="-1">${t('home.welcome')}</h1>
      <p class="hero-subtitle">${t('home.heroDesc')}</p>
      <div class="row" style="margin-top: 14px;">
        <button type="button" class="btn btn-lg" style="background:#ffffff; color:#0f172a; border-color:#ffffff;" data-nav="practice">
          ${t('tiles.practiceTitle')} — ${escapeHTML(pick(preferredExam?.name))}
        </button>
        <button type="button" class="btn btn-lg" style="background:rgba(255,255,255,0.16); color:#ffffff; border-color:rgba(255,255,255,0.4);" data-nav="mock">
          ${t('tiles.mockTitle')}
        </button>
      </div>

      <div class="hero-stats" aria-label="Study summary">
        <div class="hero-stat">
          <span class="hero-stat-label">${t('home.statAttempted')}</span>
          <span class="hero-stat-value">${state.stats.totalAttempted}</span>
        </div>
        <div class="hero-stat">
          <span class="hero-stat-label">${t('home.statAccuracy')}</span>
          <span class="hero-stat-value">${acc}%</span>
        </div>
        <div class="hero-stat">
          <span class="hero-stat-label">${t('home.statStreak')}</span>
          <span class="hero-stat-value">${state.stats.streakDays} ${t('home.days')}</span>
        </div>
        <button type="button" class="hero-stat hero-stat-btn" data-nav="bookmarks" aria-label="${escapeHTML(t('home.statBookmarks'))}: ${state.bookmarks.length}. ${escapeHTML(t('tiles.bookmarksDesc'))}">
          <span class="hero-stat-label">${t('home.statBookmarks')} ↗</span>
          <span class="hero-stat-value">${state.bookmarks.length}</span>
        </button>
      </div>
    </section>

    ${resumeHTML}

    <section class="section-block" aria-labelledby="sec-exams-h">
      <div class="section-heading">
        <h2 id="sec-exams-h">${t('home.sectionExams')}</h2>
      </div>
      <div class="exam-grid">${examCardsHTML}</div>
    </section>

    <section class="section-block" aria-labelledby="sec-core-h">
      <div class="section-heading">
        <h2 id="sec-core-h">${t('home.sectionCore')}</h2>
      </div>
      <div class="feature-grid">
        <button type="button" class="feature-tile" data-nav="practice">
          <span class="feature-tile-title">${t('tiles.practiceTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.practiceDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="mock">
          <span class="feature-tile-title">${t('tiles.mockTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.mockDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="pyq">
          <span class="feature-tile-title">${t('tiles.pyqTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.pyqDesc')}</span>
        </button>
      </div>
    </section>

    <section class="section-block" aria-labelledby="sec-tools-h">
      <div class="section-heading">
        <h2 id="sec-tools-h">${t('home.sectionTools')}</h2>
      </div>
      <div class="feature-grid">
        <button type="button" class="feature-tile" data-nav="revision">
          <span class="feature-tile-title">${t('tiles.revisionTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.revisionDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="bookmarks">
          <span class="feature-tile-title">★ ${t('tiles.bookmarksTitle')}${state.bookmarks.length ? ` (${state.bookmarks.length})` : ''}</span>
          <span class="feature-tile-desc">${t('tiles.bookmarksDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="dashboard">
          <span class="feature-tile-title">${t('tiles.dashboardTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.dashboardDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="planner">
          <span class="feature-tile-title">${t('tiles.plannerTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.plannerDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="study">
          <span class="feature-tile-title">${t('tiles.studyTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.studyDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="challenges">
          <span class="feature-tile-title">${t('tiles.challengesTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.challengesDesc')}</span>
        </button>
      </div>
    </section>

    <section class="section-block" aria-labelledby="sec-more-h">
      <div class="section-heading">
        <h2 id="sec-more-h">${t('home.sectionMore')}</h2>
      </div>
      <div class="feature-grid">
        <button type="button" class="feature-tile" data-nav="focus">
          <span class="feature-tile-title">${t('tiles.focusTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.focusDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="fun">
          <span class="feature-tile-title">${t('tiles.funTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.funDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="downloads">
          <span class="feature-tile-title">${t('tiles.downloadsTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.downloadsDesc')}</span>
        </button>
        <a class="feature-tile" href="tools/manager.html" style="text-decoration:none;">
          <span class="feature-tile-title">${t('tiles.managerTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.managerDesc')}</span>
        </a>
        <button type="button" class="feature-tile" data-nav="settings">
          <span class="feature-tile-title">${t('tiles.settingsTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.settingsDesc')}</span>
        </button>
        <button type="button" class="feature-tile" data-nav="credits">
          <span class="feature-tile-title">${t('tiles.creditsTitle')}</span>
          <span class="feature-tile-desc">${t('tiles.creditsDesc')}</span>
        </button>
      </div>
    </section>

    <section class="support-help-section" aria-label="${escapeHTML(t('home.supportLink'))}">
      <a class="support-help-link" href="https://hamsajaisal.github.io/support/?project=prepsphere" target="_blank" rel="noopener">
        <span aria-hidden="true">❓</span> ${escapeHTML(t('home.supportLink'))}
      </a>
    </section>
  `;

  container.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  container.querySelectorAll('[data-select-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectExam;
      const already = state.settings.preferredExam === id;
      updateSettings({ preferredExam: id });
      if (already) {
        navigate('practice');
      } else {
        const ex = getExamById(id);
        announce(`Preferred examination set to ${pick(ex?.name)}.`);
        renderHomeView(container, { navigate, resumeSession });
      }
    });
  });

  const resumeBtn = container.querySelector('#resume-session-btn');
  if (resumeBtn) resumeBtn.addEventListener('click', () => resumeSession());

  const discardBtn = container.querySelector('#discard-session-btn');
  if (discardBtn) {
    discardBtn.addEventListener('click', () => {
      clearActiveSession();
      announce('Unfinished session discarded.');
      renderHomeView(container, { navigate, resumeSession });
    });
  }
}
