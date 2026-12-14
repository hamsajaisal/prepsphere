// PREPSPHERE Focus Mode & Study Break Timer
// - 15, 25, 30 minute and custom study/break durations.
// - Never spams screen reader speech every second (Check Remaining Time button + end alerts).
// - Explains browser background-tab/closed-app reminder limitations transparently.

import { t } from '../core/i18n.js';
import { announce } from '../core/a11y.js';
import { playTone } from '../core/sound.js';

let timerState = {
  phase: 'study',        // 'study' | 'break'
  studyMinutes: 25,
  breakMinutes: 5,
  remainingSeconds: 25 * 60,
  running: false,
  intervalId: null,
};

function formatClock(secs) {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function renderFocusView(container, { navigate }) {
  function syncClockDisplay() {
    const el = container.querySelector('#focus-clock-display');
    if (el) el.textContent = formatClock(timerState.remainingSeconds);
    const bar = container.querySelector('#focus-progress-fill');
    if (bar) {
      const total = (timerState.phase === 'study' ? timerState.studyMinutes : timerState.breakMinutes) * 60;
      const donePct = total ? Math.round(((total - timerState.remainingSeconds) / total) * 100) : 0;
      bar.style.width = `${Math.max(0, Math.min(100, donePct))}%`;
    }
  }

  function startTicking() {
    if (timerState.intervalId) clearInterval(timerState.intervalId);
    timerState.running = true;
    timerState.intervalId = setInterval(() => {
      timerState.remainingSeconds -= 1;
      syncClockDisplay();
      if (timerState.remainingSeconds <= 0) {
        clearInterval(timerState.intervalId);
        timerState.intervalId = null;
        timerState.running = false;
        playTone('complete');

        // Do not interrupt an active mock examination
        const isMockActive = document.documentElement.getAttribute('data-mode') === 'exam';
        if (timerState.phase === 'study') {
          timerState.phase = 'break';
          timerState.remainingSeconds = timerState.breakMinutes * 60;
          if (!isMockActive) {
            announce(`Focus study session complete! Time to take a ${timerState.breakMinutes}-minute break.`, 'assertive');
          }
        } else {
          timerState.phase = 'study';
          timerState.remainingSeconds = timerState.studyMinutes * 60;
          if (!isMockActive) {
            announce('Break finished! Ready to return to studying.', 'assertive');
          }
        }
        if (document.contains(container.querySelector('#focus-clock-display'))) {
          render();
        }
      }
    }, 1000);
  }

  function render() {
    const phaseLabel = timerState.phase === 'study' ? 'Focus Study Session' : 'Healthy Study Break';

    container.innerHTML = `
      <section class="stack" aria-labelledby="focus-heading">
        <div class="card" style="text-align:center;">
          <h1 id="focus-heading" tabindex="-1">${t('tiles.focusTitle')}</h1>
          <p>${t('tiles.focusDesc')}</p>

          <div style="margin: 18px 0;">
            <span class="badge ${timerState.phase === 'study' ? 'badge-primary' : 'badge-success'}">${phaseLabel}</span>
            <div id="focus-clock-display" style="font-family: var(--font-mono); font-size: calc(3.2rem * var(--text-scale)); font-weight: 800; margin: 12px 0; color: var(--brand-primary);" aria-label="Timer display">
              ${formatClock(timerState.remainingSeconds)}
            </div>
            <div class="progress-track" style="max-width: 420px; margin: 0 auto;">
              <div id="focus-progress-fill" class="progress-fill" style="width: 0%;"></div>
            </div>
          </div>

          <div class="row" style="justify-content:center; margin-top: 16px;">
            <button type="button" class="btn btn-primary btn-lg" id="fc-toggle-btn">
              ${timerState.running ? 'Pause Timer' : 'Start Timer'}
            </button>
            <button type="button" class="btn btn-lg" id="fc-reset-btn">Reset</button>
            <button type="button" class="btn btn-lg" id="fc-check-btn">Check Remaining Time</button>
            <button type="button" class="btn btn-secondary btn-lg" id="fc-switch-btn">
              Switch to ${timerState.phase === 'study' ? 'Break' : 'Study'}
            </button>
          </div>
        </div>

        <div class="card">
          <h2>Customise Study &amp; Break Durations</h2>
          <div class="row" style="margin-bottom: 14px;">
            <button type="button" class="btn btn-sm" data-preset="15,5">15 min study / 5 min break</button>
            <button type="button" class="btn btn-sm" data-preset="25,5">25 min study / 5 min break</button>
            <button type="button" class="btn btn-sm" data-preset="30,5">30 min study / 5 min break</button>
            <button type="button" class="btn btn-sm" data-preset="45,10">45 min study / 10 min break</button>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="fc-study-min">Study Duration (minutes)</label>
              <input type="number" id="fc-study-min" class="input" min="1" max="180" value="${timerState.studyMinutes}">
            </div>
            <div class="field">
              <label for="fc-break-min">Break Duration (minutes)</label>
              <input type="number" id="fc-break-min" class="input" min="1" max="60" value="${timerState.breakMinutes}">
            </div>
          </div>

          <div class="alert alert-info" style="margin-top: 14px;">
            <strong>Note about background reminders:</strong> Because PREPSPHERE runs locally in your web browser without external servers, break reminders work reliably while this browser tab is open. If you completely close the browser or lock your phone for a long time, the browser may pause background timers.
          </div>
        </div>

        <div class="row">
          <button type="button" class="btn btn-secondary" id="fc-fun-btn">Take a Break in Fun Zone</button>
          <button type="button" class="btn" id="fc-home-btn">${t('result.backHome')}</button>
        </div>
      </section>
    `;

    syncClockDisplay();

    container.querySelector('#fc-toggle-btn').addEventListener('click', () => {
      if (timerState.running) {
        clearInterval(timerState.intervalId);
        timerState.intervalId = null;
        timerState.running = false;
        announce('Focus timer paused.');
      } else {
        startTicking();
        announce(`Started ${timerState.phase === 'study' ? 'focus study' : 'break'} timer for ${Math.ceil(timerState.remainingSeconds / 60)} minutes.`);
      }
      render();
    });

    container.querySelector('#fc-reset-btn').addEventListener('click', () => {
      if (timerState.intervalId) clearInterval(timerState.intervalId);
      timerState.intervalId = null;
      timerState.running = false;
      timerState.remainingSeconds = (timerState.phase === 'study' ? timerState.studyMinutes : timerState.breakMinutes) * 60;
      announce('Timer reset.');
      render();
    });

    container.querySelector('#fc-check-btn').addEventListener('click', () => {
      const m = Math.floor(timerState.remainingSeconds / 60);
      const s = timerState.remainingSeconds % 60;
      announce(`${phaseLabel}: ${m} minutes and ${s} seconds remaining.`);
    });

    container.querySelector('#fc-switch-btn').addEventListener('click', () => {
      if (timerState.intervalId) clearInterval(timerState.intervalId);
      timerState.intervalId = null;
      timerState.running = false;
      timerState.phase = timerState.phase === 'study' ? 'break' : 'study';
      timerState.remainingSeconds = (timerState.phase === 'study' ? timerState.studyMinutes : timerState.breakMinutes) * 60;
      announce(`Switched to ${timerState.phase === 'study' ? 'Focus Study' : 'Study Break'} mode.`);
      render();
    });

    container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [st, br] = btn.dataset.preset.split(',').map(Number);
        if (timerState.intervalId) clearInterval(timerState.intervalId);
        timerState.intervalId = null;
        timerState.running = false;
        timerState.studyMinutes = st;
        timerState.breakMinutes = br;
        timerState.phase = 'study';
        timerState.remainingSeconds = st * 60;
        announce(`Preset applied: ${st} minutes study, ${br} minutes break.`);
        render();
      });
    });

    container.querySelector('#fc-study-min').addEventListener('change', (e) => {
      timerState.studyMinutes = Math.max(1, Math.min(180, Number(e.target.value) || 25));
      if (!timerState.running && timerState.phase === 'study') {
        timerState.remainingSeconds = timerState.studyMinutes * 60;
        syncClockDisplay();
      }
    });

    container.querySelector('#fc-break-min').addEventListener('change', (e) => {
      timerState.breakMinutes = Math.max(1, Math.min(60, Number(e.target.value) || 5));
      if (!timerState.running && timerState.phase === 'break') {
        timerState.remainingSeconds = timerState.breakMinutes * 60;
        syncClockDisplay();
      }
    });

    container.querySelector('#fc-fun-btn').addEventListener('click', () => navigate('fun'));
    container.querySelector('#fc-home-btn').addEventListener('click', () => navigate('home'));
  }

  render();
}
