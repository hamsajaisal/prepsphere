// PREPSPHERE Main Application Entry Point & Accessible Router

import { initA11y, moveFocus, announce, escapeHTML } from './core/a11y.js';
import { initI18n, t, setLang, getLang } from './core/i18n.js';
import { loadState, getState, updateSettings, applyVisualSettings, clearActiveSession } from './core/storage.js';
import { loadExams } from './core/exams.js';
import { loadManifest, ensureExamPacksLoaded, ensureStudiedPacksLoaded, questionBank, buildQuizItem } from './core/questions.js';
import { loadTips } from './core/tips.js';
import { initOfflineAndUpdates, applyPendingUpdate } from './core/offline.js';

import { renderHomeView } from './features/home.js';
import { renderPracticeView } from './features/practice.js';
import { renderMockExamView } from './features/mock-exam.js';
import { renderPyqView } from './features/pyq.js';
import { renderRevisionView, renderBookmarksView } from './features/revision.js';
import { renderDashboardView } from './features/dashboard.js';
import { renderPlannerView } from './features/planner.js';
import { renderStudyView } from './features/study.js';
import { renderFocusView } from './features/focus.js';
import { renderChallengesView } from './features/challenges.js';
import { renderFunZoneView } from './features/fun-zone.js';
import { renderDownloadsView } from './features/downloads.js';
import { renderSettingsView } from './features/settings.js';
import { renderCreditsView } from './features/credits.js';
import { startQuizSession } from './features/quiz-engine.js';

const NAV_ITEMS = [
  { id: 'home', key: 'nav.home' },
  { id: 'practice', key: 'nav.practice' },
  { id: 'mock', key: 'nav.mock' },
  { id: 'pyq', key: 'nav.pyq' },
  { id: 'revision', key: 'nav.revision' },
  { id: 'bookmarks', key: 'nav.bookmarks' },
  { id: 'dashboard', key: 'nav.dashboard' },
  { id: 'study', key: 'nav.study' },
  { id: 'fun', key: 'nav.fun' },
  { id: 'downloads', key: 'nav.downloads' },
  { id: 'settings', key: 'nav.settings' },
];

let currentRoute = 'home';

function updateShellText() {
  document.title = `${t('appName')} — ${t('appSubtitle')}`;
  document.getElementById('skip-link').textContent = t('skipToMain');
  document.getElementById('brand-title').textContent = t('appName');
  document.getElementById('brand-subtitle').textContent = t('appSubtitle');
  document.getElementById('quick-lang-btn').textContent = t('switchLangLabel');
  document.getElementById('install-app-btn').textContent = t('installApp');
  document.getElementById('footer-tagline').textContent = t('tagline');
  document.getElementById('footer-credits-btn').textContent = t('tiles.creditsTitle');
  document.getElementById('footer-settings-btn').textContent = t('nav.settings');

  const theme = getState().settings.theme;
  const themeBtn = document.getElementById('quick-theme-btn');
  themeBtn.textContent = theme === 'dark' ? 'Dark' : theme === 'high-contrast' ? 'High Contrast' : 'Light';

  const navRoot = document.getElementById('nav-links');
  navRoot.innerHTML = NAV_ITEMS.map(
    (item) => `<button type="button" class="nav-link" data-route="${item.id}" ${item.id === currentRoute ? 'aria-current="page"' : ''}>${escapeHTML(t(item.key))}</button>`
  ).join('');

  navRoot.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
}

function showStatusBanner(type) {
  const banner = document.getElementById('status-banner');
  const textEl = document.getElementById('status-banner-text');
  const actEl = document.getElementById('status-banner-actions');
  if (!banner) return;

  if (type === 'clear') {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  actEl.innerHTML = '';

  if (type === 'offline') {
    textEl.textContent = t('youAreOffline');
  } else if (type === 'update') {
    textEl.textContent = t('updateAvailable');
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'btn btn-sm btn-primary';
    applyBtn.textContent = t('applyUpdate');
    applyBtn.onclick = () => applyPendingUpdate();

    const laterBtn = document.createElement('button');
    laterBtn.type = 'button';
    laterBtn.className = 'btn btn-sm';
    laterBtn.textContent = t('later');
    laterBtn.onclick = () => banner.classList.add('hidden');

    actEl.append(applyBtn, laterBtn);
  }
}

function renderUpcomingPlaceholder(container, titleKey, descKey) {
  container.innerHTML = `
    <section class="card stack" aria-labelledby="ph-heading">
      <h1 id="ph-heading" tabindex="-1">${escapeHTML(t(titleKey))}</h1>
      <p>${escapeHTML(t(descKey))}</p>
      <div class="alert alert-info">
        This module is scheduled for the next build phase and will be added cleanly without affecting your existing progress.
      </div>
      <div>
        <button type="button" class="btn btn-primary" id="ph-home-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;
  container.querySelector('#ph-home-btn').addEventListener('click', () => navigate('home'));
}

async function resumeSavedSession() {
  const saved = getState().activeSession;
  if (!saved || !Array.isArray(saved.itemIds)) {
    clearActiveSession();
    navigate('home');
    return;
  }
  await ensureStudiedPacksLoaded(getState());
  const byId = new Map(questionBank.all.map((q) => [q.id, q]));
  const items = saved.itemIds
    .map((id, i) => {
      const q = byId.get(id);
      return q ? buildQuizItem(q, saved.questionLang || 'en', saved.itemOrders?.[i] || null, false) : null;
    })
    .filter(Boolean);

  if (!items.length) {
    clearActiveSession();
    navigate('home');
    return;
  }

  const main = document.getElementById('main-content');
  startQuizSession(main, {
    mode: saved.mode,
    title: saved.title,
    examId: saved.examId,
    paper: saved.paper,
    items,
    questionLang: saved.questionLang,
    endless: saved.endless,
    confidenceEnabled: saved.confidenceEnabled,
    autoAdvance: saved.autoAdvance,
    durationSeconds: saved.durationSeconds,
    extendedTimeApplied: saved.extendedTimeApplied,
    restoredState: saved.session,
    onExit: () => navigate('home'),
  });
}

async function navigate(route, { moveFocusToHeading = true, tab = null } = {}) {
  currentRoute = route;
  updateShellText();
  const main = document.getElementById('main-content');

  try {
    switch (route) {
      case 'home':
        renderHomeView(main, { navigate, resumeSession: resumeSavedSession });
        break;
      case 'practice':
        await renderPracticeView(main, { navigate });
        break;
      case 'mock':
        await renderMockExamView(main, { navigate });
        break;
      case 'pyq':
        await renderPyqView(main, { navigate });
        break;
      case 'revision':
        await renderRevisionView(main, { navigate });
        break;
      case 'bookmarks':
        await renderBookmarksView(main, { navigate });
        break;
      case 'downloads':
        await renderDownloadsView(main, { navigate });
        break;
      case 'settings':
        renderSettingsView(main, { navigate, refreshShell: updateShellText });
        break;
      case 'credits':
        renderCreditsView(main, { navigate });
        break;
      case 'dashboard':
        await renderDashboardView(main, { navigate });
        break;
      case 'planner':
        renderPlannerView(main, { navigate });
        break;
      case 'study':
        await renderStudyView(main, { navigate, initialTab: tab });
        break;
      case 'focus':
        renderFocusView(main, { navigate });
        break;
      case 'challenges':
        await renderChallengesView(main, { navigate });
        break;
      case 'fun':
        renderFunZoneView(main, { navigate });
        break;
      default:
        renderHomeView(main, { navigate, resumeSession: resumeSavedSession });
    }
  } catch (err) {
    console.error('View render error:', err);
    main.innerHTML = `
      <section class="card">
        <h1 tabindex="-1">Something went wrong</h1>
        <p>This section could not be loaded cleanly. Your study progress is safe.</p>
        <button type="button" class="btn btn-primary" id="err-home-btn">Return to Home</button>
      </section>
    `;
    main.querySelector('#err-home-btn')?.addEventListener('click', () => navigate('home'));
  }

  if (moveFocusToHeading) {
    const heading = main.querySelector('h1');
    moveFocus(heading || main, { scrollTop: true });
  }
}

async function bootstrap() {
  initA11y();
  const state = loadState();
  applyVisualSettings();
  await initI18n(state.settings.uiLang || 'en');
  await Promise.all([loadExams(), loadManifest(), loadTips()]);
  // Fast startup: load ONLY the user's preferred exam base pack(s) (~0.7–1 MB instead of all 9.2 MB!)
  await ensureExamPacksLoaded(state.settings.preferredExam || 'kerala-set');

  // Wire header controls
  document.getElementById('brand-home-btn').addEventListener('click', () => navigate('home'));

  document.getElementById('quick-lang-btn').addEventListener('click', () => {
    const next = getLang() === 'en' ? 'ml' : 'en';
    updateSettings({ uiLang: next });
    setLang(next);
    updateShellText();
    navigate(currentRoute, { moveFocusToHeading: false });
    announce(next === 'ml' ? 'ഇന്റർഫേസ് ഭാഷ മലയാളമാക്കി മാറ്റി.' : 'Interface language switched to English.');
  });

  document.getElementById('quick-theme-btn').addEventListener('click', () => {
    const order = ['light', 'dark', 'high-contrast'];
    const cur = getState().settings.theme || 'light';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updateSettings({ theme: next });
    updateShellText();
    announce(`Colour theme switched to ${next}.`);
  });

  document.querySelectorAll('footer [data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  initOfflineAndUpdates({ onStatusBanner: showStatusBanner });
  window.addEventListener('prepsphere:update-ready', () => showStatusBanner('update'));
  window.addEventListener('prepsphere:navigate', (e) => {
    const targetRoute = e.detail?.route;
    if (targetRoute) navigate(targetRoute, { tab: e.detail?.tab || null });
  });

  updateShellText();
  navigate('home', { moveFocusToHeading: false });
}

bootstrap();
