// PREPSPHERE Accessibility & Automatic Focus Management Engine
// Built for NVDA, JAWS, TalkBack, VoiceOver, and keyboard-only users.
// - Never duplicates speech or interrupts screen readers unexpectedly.
// - Automatically moves focus on route change, new question, results, and dialogs.
// - Traps focus inside open modal dialogs and restores focus when closed.

let politeRegion = null;
let assertiveRegion = null;
let lastPolite = '';
let lastPoliteTime = 0;

export function initA11y() {
  politeRegion = document.getElementById('sr-polite');
  assertiveRegion = document.getElementById('sr-assertive');
}

/**
 * Announce a message to screen readers via aria-live region.
 * @param {string} message - Human-readable text to announce
 * @param {'polite'|'assertive'} priority - Default 'polite'
 */
export function announce(message, priority = 'polite') {
  if (!message) return;
  const text = String(message).trim();
  if (!text) return;

  const now = Date.now();
  // Prevent accidental duplicate announcements within 350ms
  if (priority === 'polite' && text === lastPolite && now - lastPoliteTime < 350) {
    return;
  }
  if (priority === 'polite') {
    lastPolite = text;
    lastPoliteTime = now;
  }

  const region = priority === 'assertive' ? assertiveRegion : politeRegion;
  if (!region) return;
  region.textContent = '';
  setTimeout(() => {
    region.textContent = text;
  }, 50);
}

/**
 * Programmatically move keyboard & screen reader focus to an element cleanly.
 */
export function moveFocus(el, { scroll = true } = {}) {
  if (!el) return;
  if (!el.hasAttribute('tabindex') && !isNativelyFocusable(el)) {
    el.setAttribute('tabindex', '-1');
  }
  requestAnimationFrame(() => {
    try {
      el.focus({ preventScroll: !scroll });
    } catch {
      el.focus();
    }
  });
}

function isNativelyFocusable(el) {
  return /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !el.disabled;
}

function getFocusableElements(container) {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return [...container.querySelectorAll(selector)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

/**
 * Open an accessible modal dialog with focus trapping, Escape to close,
 * and automatic focus restoration to the triggering element on close.
 */
export function openModal({ title, bodyHTML, actions = [], onMount, onClose }) {
  const previousFocus = document.activeElement;
  const host = document.getElementById('modal-root');
  if (!host) return { close: () => {} };

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const titleId = `modal-title-${Date.now()}`;
  dialog.setAttribute('aria-labelledby', titleId);

  dialog.innerHTML = `
    <div class="modal-header">
      <h2 id="${titleId}" tabindex="-1">${escapeHTML(title)}</h2>
      <button type="button" class="btn btn-sm btn-ghost" data-modal-close aria-label="Close dialog">✕</button>
    </div>
    <div class="modal-body">${bodyHTML || ''}</div>
    <div class="modal-actions"></div>
  `;

  const actionsEl = dialog.querySelector('.modal-actions');
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    if (onClose) onClose();
    if (previousFocus && document.contains(previousFocus)) {
      moveFocus(previousFocus, { scroll: false });
    }
  };

  for (const act of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn ${act.variant ? 'btn-' + act.variant : ''}`;
    btn.textContent = act.label;
    btn.addEventListener('click', () => {
      if (act.onClick) act.onClick(close);
      else close();
    });
    actionsEl.appendChild(btn);
  }

  dialog.querySelector('[data-modal-close]').addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = getFocusableElements(dialog);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  document.addEventListener('keydown', onKeyDown, true);
  backdrop.appendChild(dialog);
  host.appendChild(backdrop);

  if (onMount) onMount(dialog, close);
  moveFocus(dialog.querySelector(`#${titleId}`), { scroll: false });

  return { close, dialog };
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
