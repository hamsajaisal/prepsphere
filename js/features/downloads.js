// PREPSPHERE Selective Offline Content Download Manager
// Lets candidates download only the exam packs they need without losing bookmarks or history.

import { t, pick } from '../core/i18n.js';
import { questionBank, loadQuestionPacks } from '../core/questions.js';
import { downloadPackOffline, removePackOffline, isPackCachedOffline } from '../core/offline.js';
import { announce, escapeHTML } from '../core/a11y.js';

export async function renderDownloadsView(container, { navigate }) {
  const packs = questionBank.manifest?.packs || [];
  const cachedStatus = new Map();
  let totalCachedKB = 0;

  for (const p of packs) {
    const ok = await isPackCachedOffline(p.file);
    cachedStatus.set(p.id, ok);
    if (ok) totalCachedKB += p.sizeKB || 0;
  }

  container.innerHTML = `
    <section class="stack" aria-labelledby="dl-heading">
      <div class="card">
        <h1 id="dl-heading" tabindex="-1">${t('tiles.downloadsTitle')}</h1>
        <p>${t('tiles.downloadsDesc')}</p>
        <p class="badge badge-primary">Estimated Offline Pack Storage: ${totalCachedKB} KB</p>
        <p class="field-hint" style="margin-top:8px;">Removing an offline pack only clears cached question files — your bookmarks, scores, and revision history are always preserved.</p>
      </div>

      <div class="stack">
        ${packs
          .map((p) => {
            const isCached = cachedStatus.get(p.id);
            const loadedCount = questionBank.all.filter((q) => q._packId === p.id).length;
            return `
              <article class="card">
                <div class="row-between">
                  <div>
                    <h2 style="font-size: var(--text-lg); margin-bottom: 4px;">${escapeHTML(pick(p.title))}</h2>
                    <p style="margin-bottom: 6px;">${escapeHTML(pick(p.description))}</p>
                    <div class="row">
                      <span class="badge">${loadedCount} questions</span>
                      <span class="badge">~${p.sizeKB || 20} KB</span>
                      <span class="badge">v${escapeHTML(p.version)}</span>
                      ${isCached ? `<span class="badge badge-success">Available Offline</span>` : `<span class="badge">Online Only</span>`}
                    </div>
                  </div>
                  <div class="row">
                    <button type="button" class="btn btn-primary btn-sm" data-dl-pack="${p.id}">
                      ${isCached ? 'Re-download / Update' : 'Download Offline'}
                    </button>
                    ${isCached ? `<button type="button" class="btn btn-sm" data-rm-pack="${p.id}">Remove Offline Copy</button>` : ''}
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>

      <div>
        <button type="button" class="btn" id="dl-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-dl-pack]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pack = packs.find((p) => p.id === btn.dataset.dlPack);
      if (!pack) return;
      btn.disabled = true;
      try {
        await downloadPackOffline(pack.file);
        await loadQuestionPacks([pack.id]);
        announce(`${pick(pack.title)} downloaded for offline use.`);
      } catch (err) {
        announce(`Could not download pack: ${err.message}`, 'assertive');
      }
      renderDownloadsView(container, { navigate });
    });
  });

  container.querySelectorAll('[data-rm-pack]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pack = packs.find((p) => p.id === btn.dataset.rmPack);
      if (!pack) return;
      await removePackOffline(pack.file);
      announce(`Removed offline copy of ${pick(pack.title)}. Your scores and bookmarks are untouched.`);
      renderDownloadsView(container, { navigate });
    });
  });

  container.querySelector('#dl-back-btn').addEventListener('click', () => navigate('home'));
}
