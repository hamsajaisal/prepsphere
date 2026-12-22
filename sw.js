// PREPSPHERE Service Worker
// - Caches the application shell for reliable offline use.
// - Keeps downloadable question packs in a separate cache ("prepsphere-packs")
//   so users can download or remove individual exams without touching user progress.
// - Never interrupts an active exam/quiz: waits for client message { type: 'APPLY_UPDATE' }
//   before activating a new version.

const APP_VERSION = 'prepsphere-v1.11.0';
const SHELL_CACHE = `${APP_VERSION}:shell`;
const PACK_CACHE = 'prepsphere-packs-v1';

const SHELL_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/icons/icon-192.svg',
  'assets/icons/icon-512.svg',
  'css/tokens.css',
  'css/base.css',
  'css/components.css',
  'css/views.css',
  'css/fun-zone.css',
  'data/lang/en.json',
  'data/lang/ml.json',
  'data/exams/exams.json',
  'data/questions/manifest.json',
  'data/study/flashcards.json',
  'data/study/notes.json',
  'data/study/tips.json',
  'js/app.js',
  'js/core/a11y.js',
  'js/core/i18n.js',
  'js/core/storage.js',
  'js/core/sound.js',
  'js/core/exams.js',
  'js/core/questions.js',
  'js/core/tips.js',
  'js/core/offline.js',
  'js/features/home.js',
  'js/features/practice.js',
  'js/features/quiz-engine.js',
  'js/features/mock-exam.js',
  'js/features/pyq.js',
  'js/features/slate.js',
  'js/features/revision.js',
  'js/features/dashboard.js',
  'js/features/planner.js',
  'js/features/study.js',
  'js/features/focus.js',
  'js/features/challenges.js',
  'js/features/fun-zone.js',
  'js/features/downloads.js',
  'js/features/settings.js',
  'js/features/credits.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    for (const url of SHELL_FILES) {
      try {
        await cache.add(url);
      } catch (err) {
        // Skip files not yet present during incremental development
      }
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    for (const key of keys) {
      if ((key.startsWith('prepsphere-v') || key.startsWith('lakshyam-v')) && key !== SHELL_CACHE) {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'APPLY_UPDATE') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Question packs and study packs use cache-first if downloaded, else network
  if (url.pathname.includes('/data/questions/') && !url.pathname.endsWith('manifest.json')) {
    event.respondWith(packFetchStrategy(req));
    return;
  }

  // App shell uses network-first with fast cache fallback so updates arrive cleanly
  event.respondWith(shellFetchStrategy(req));
});

async function packFetchStrategy(req) {
  const packCache = await caches.open(PACK_CACHE);
  const cached = await packCache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const res = await fetch(req);
    return res;
  } catch (err) {
    return new Response(JSON.stringify({ error: 'offline_pack_not_downloaded' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

async function shellFetchStrategy(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) {
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (req.mode === 'navigate') {
      const fallback = await cache.match('index.html');
      if (fallback) return fallback;
    }
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}
