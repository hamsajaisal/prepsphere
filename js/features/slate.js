// PREPSPHERE Dual Digital Rough Work Area
// - Tab 1: Accessible Text Pad + Safe Expression Calculator (ideal for screen readers & keyboard)
// - Tab 2: Smooth HTML5 Drawing Slate (ideal for touchscreen/mouse hand calculations)
// Does not interfere with question navigation; clears cleanly on new question or manual clear.

import { t } from '../core/i18n.js';
import { announce, moveFocus } from '../core/a11y.js';

export function createRoughWorkPanel(container, { onClose } = {}) {
  let activeTab = 'text';
  let strokes = [];
  let currentStroke = null;
  let activePointer = null;

  container.innerHTML = `
    <section class="slate-panel" aria-label="${t('quiz.slateTitle')}">
      <div class="row-between" style="margin-bottom: 10px;">
        <h3 style="margin: 0;">${t('quiz.slateTitle')}</h3>
        <div class="row" role="tablist" aria-label="Rough work mode">
          <button type="button" class="btn btn-sm btn-primary" role="tab" id="slate-tab-text" aria-selected="true">${t('quiz.slateTabText')}</button>
          <button type="button" class="btn btn-sm" role="tab" id="slate-tab-draw" aria-selected="false">${t('quiz.slateTabDraw')}</button>
          <button type="button" class="btn btn-sm btn-ghost" id="slate-close-btn">${t('quiz.slateCloseBtn')}</button>
        </div>
      </div>

      <div id="slate-panel-text" role="tabpanel" aria-labelledby="slate-tab-text">
        <div class="field">
          <label for="slate-textarea">${t('quiz.slateTextLabel')}</label>
          <textarea id="slate-textarea" class="textarea" placeholder="Example: 120 * 15 / 100"></textarea>
        </div>
        <div class="row" style="margin-top: 8px;">
          <button type="button" class="btn btn-sm btn-secondary" id="slate-eval-btn">${t('quiz.slateEvalBtn')}</button>
          <button type="button" class="btn btn-sm" id="slate-text-clear">${t('quiz.slateClearBtn')}</button>
          <span id="slate-calc-out" class="badge" aria-live="polite"></span>
        </div>
      </div>

      <div id="slate-panel-draw" class="hidden" role="tabpanel" aria-labelledby="slate-tab-draw">
        <div class="slate-canvas-wrap">
          <canvas id="slate-canvas" class="slate-canvas" aria-label="Drawing rough work canvas"></canvas>
        </div>
        <div class="row" style="margin-top: 8px;">
          <button type="button" class="btn btn-sm" id="slate-undo-btn">${t('quiz.slateUndoBtn')}</button>
          <button type="button" class="btn btn-sm" id="slate-draw-clear">${t('quiz.slateClearBtn')}</button>
        </div>
      </div>
    </section>
  `;

  const tabText = container.querySelector('#slate-tab-text');
  const tabDraw = container.querySelector('#slate-tab-draw');
  const panelText = container.querySelector('#slate-panel-text');
  const panelDraw = container.querySelector('#slate-panel-draw');
  const textarea = container.querySelector('#slate-textarea');
  const calcOut = container.querySelector('#slate-calc-out');
  const canvas = container.querySelector('#slate-canvas');
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }

  function redraw() {
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      if (s.length < 2) {
        ctx.beginPath();
        ctx.arc(s[0][0], s[0][1], 1.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s[0][0], s[0][1]);
      for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1]);
      ctx.stroke();
    }
  }

  function switchTab(mode) {
    activeTab = mode;
    const isText = mode === 'text';
    tabText.setAttribute('aria-selected', String(isText));
    tabDraw.setAttribute('aria-selected', String(!isText));
    tabText.classList.toggle('btn-primary', isText);
    tabDraw.classList.toggle('btn-primary', !isText);
    panelText.classList.toggle('hidden', !isText);
    panelDraw.classList.toggle('hidden', isText);
    if (!isText) fitCanvas();
    else moveFocus(textarea, { scroll: false });
  }

  tabText.addEventListener('click', () => switchTab('text'));
  tabDraw.addEventListener('click', () => switchTab('draw'));

  container.querySelector('#slate-close-btn').addEventListener('click', () => {
    onClose?.();
  });

  // Safe arithmetic calculator (strictly numbers, + - * / ( ) . % ^)
  container.querySelector('#slate-eval-btn').addEventListener('click', () => {
    const lines = textarea.value.trim().split('\n').filter(Boolean);
    const expr = (lines[lines.length - 1] || '').trim();
    if (!expr) {
      calcOut.textContent = 'Enter a math expression first.';
      announce(calcOut.textContent);
      return;
    }
    if (!/^[0-9+\-*/().%\s]+$/.test(expr)) {
      calcOut.textContent = 'Only numbers and + - * / ( ) are supported for calculation.';
      announce(calcOut.textContent);
      return;
    }
    try {
      const result = Function(`"use strict"; return (${expr});`)();
      if (typeof result === 'number' && Number.isFinite(result)) {
        const formatted = Number(result.toFixed(6));
        calcOut.textContent = `${expr} = ${formatted}`;
        textarea.value = `${textarea.value.trim()}\n= ${formatted}\n`;
        announce(`Result: ${formatted}`);
      } else {
        calcOut.textContent = 'Could not evaluate expression.';
        announce(calcOut.textContent);
      }
    } catch {
      calcOut.textContent = 'Invalid arithmetic expression.';
      announce(calcOut.textContent);
    }
  });

  container.querySelector('#slate-text-clear').addEventListener('click', () => {
    textarea.value = '';
    calcOut.textContent = '';
    announce('Rough work text cleared.');
    moveFocus(textarea, { scroll: false });
  });

  // Drawing pointer events
  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (activePointer !== null) return;
    e.preventDefault();
    activePointer = e.pointerId;
    canvas.setPointerCapture(activePointer);
    currentStroke = [getPos(e)];
    strokes.push(currentStroke);
    redraw();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointer || !currentStroke) return;
    e.preventDefault();
    currentStroke.push(getPos(e));
    redraw();
  });

  const endStroke = (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    currentStroke = null;
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  container.querySelector('#slate-undo-btn').addEventListener('click', () => {
    strokes.pop();
    redraw();
    announce('Undid last stroke.');
  });

  container.querySelector('#slate-draw-clear').addEventListener('click', () => {
    strokes = [];
    redraw();
    announce('Drawing slate cleared.');
  });

  moveFocus(textarea, { scroll: false });

  return {
    clear() {
      textarea.value = '';
      calcOut.textContent = '';
      strokes = [];
      if (activeTab === 'draw') redraw();
    },
  };
}
