// PREPSPHERE Offline PWA, Selective Pack Downloads & Non-Intrusive Update Manager

const PACK_CACHE = 'prepsphere-packs-v1';
let deferredInstallPrompt = null;
let waitingWorker = null;
let isExamInProgress = false;

export function setExamInProgress(flag) {
  isExamInProgress = Boolean(flag);
  if (!isExamInProgress && waitingWorker) {
    showUpdateBanner();
  }
}

export function initOfflineAndUpdates({ onStatusBanner }) {
  // Capture PWA Install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('install-app-btn');
    if (btn) {
      btn.classList.remove('hidden');
      btn.onclick = async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        btn.classList.add('hidden');
      };
    }
  });

  // Offline / Online listeners
  const notifyConnection = () => {
    if (!navigator.onLine) {
      onStatusBanner?.('offline');
    } else if (!waitingWorker) {
      onStatusBanner?.('clear');
    }
  };
  window.addEventListener('online', notifyConnection);
  window.addEventListener('offline', notifyConnection);
  if (!navigator.onLine) notifyConnection();

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      if (reg.waiting) {
        waitingWorker = reg.waiting;
        if (!isExamInProgress) onStatusBanner?.('update');
      }
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = newWorker;
            if (!isExamInProgress) onStatusBanner?.('update');
          }
        });
      });
    }).catch((err) => {
      console.warn('Service Worker registration skipped:', err.message);
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });
  }
}

export function applyPendingUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'APPLY_UPDATE' });
  }
}

function showUpdateBanner() {
  window.dispatchEvent(new CustomEvent('prepsphere:update-ready'));
}

/**
 * Cache a specific question pack offline without affecting user progress.
 */
export async function downloadPackOffline(file) {
  if (!('caches' in window)) return false;
  const cache = await caches.open(PACK_CACHE);
  const url = `data/questions/${file}`;
  const res = await fetch(url, { cache: 'reload' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await cache.put(url, res);
  return true;
}

export async function removePackOffline(file) {
  if (!('caches' in window)) return false;
  const cache = await caches.open(PACK_CACHE);
  return cache.delete(`data/questions/${file}`, { ignoreSearch: true });
}

export async function isPackCachedOffline(file) {
  if (!('caches' in window)) return false;
  const cache = await caches.open(PACK_CACHE);
  const match = await cache.match(`data/questions/${file}`, { ignoreSearch: true });
  return Boolean(match);
}
