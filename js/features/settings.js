// PREPSPHERE Settings, Accessibility Preferences & Backup/Restore

import { t, setLang } from '../core/i18n.js';
import {
  getState,
  updateSettings,
  exportBackupJSON,
  importBackupJSON,
  resetAllProgress,
} from '../core/storage.js';
import { announce, openModal, restoreFocus } from '../core/a11y.js';

export function renderSettingsView(container, { navigate, refreshShell }) {
  const s = getState().settings;

  container.innerHTML = `
    <section class="stack" aria-labelledby="settings-heading">
      <div class="card">
        <h1 id="settings-heading" tabindex="-1">${t('settings.title')}</h1>
        <p>${t('settings.subtitle')}</p>

        <div class="form-grid" style="margin-top: 16px;">
          <div class="field">
            <label for="st-lang">${t('settings.interfaceLang')}</label>
            <select id="st-lang" class="select">
              <option value="en" ${s.uiLang === 'en' ? 'selected' : ''}>English</option>
              <option value="ml" ${s.uiLang === 'ml' ? 'selected' : ''}>മലയാളം (Malayalam)</option>
            </select>
          </div>

          <div class="field">
            <label for="st-theme">${t('settings.theme')}</label>
            <select id="st-theme" class="select">
              <option value="light" ${s.theme === 'light' ? 'selected' : ''}>${t('settings.themeLight')}</option>
              <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>${t('settings.themeDark')}</option>
              <option value="high-contrast" ${s.theme === 'high-contrast' ? 'selected' : ''}>${t('settings.themeHC')}</option>
            </select>
          </div>

          <div class="field">
            <label for="st-font">${t('settings.fontSize')}</label>
            <select id="st-font" class="select">
              <option value="small" ${s.fontSize === 'small' ? 'selected' : ''}>${t('settings.sizeSmall')}</option>
              <option value="normal" ${s.fontSize === 'normal' ? 'selected' : ''}>${t('settings.sizeNormal')}</option>
              <option value="large" ${s.fontSize === 'large' ? 'selected' : ''}>${t('settings.sizeLarge')}</option>
              <option value="xlarge" ${s.fontSize === 'xlarge' ? 'selected' : ''}>${t('settings.sizeXLarge')}</option>
            </select>
          </div>

          <div class="field">
            <label for="st-mode">${t('settings.expMode')}</label>
            <select id="st-mode" class="select">
              <option value="engaging" ${s.mode === 'engaging' ? 'selected' : ''}>${t('settings.modeEngaging')}</option>
              <option value="minimal" ${s.mode === 'minimal' ? 'selected' : ''}>${t('settings.modeMinimal')}</option>
              <option value="exam" ${s.mode === 'exam' ? 'selected' : ''}>${t('settings.modeExam')}</option>
            </select>
          </div>
        </div>

        <div style="margin-top: 16px;">
          <label class="toggle-row">
            <span>${t('settings.reducedMotion')}</span>
            <input type="checkbox" id="st-motion" ${s.reducedMotion ? 'checked' : ''}>
          </label>
          <label class="toggle-row">
            <span>${t('settings.soundEffects')}</span>
            <input type="checkbox" id="st-sound" ${s.soundEffects ? 'checked' : ''}>
          </label>
          <label class="toggle-row">
            <span>${t('settings.vibration')}</span>
            <input type="checkbox" id="st-vib" ${s.vibration ? 'checked' : ''}>
          </label>
          <label class="toggle-row">
            <span>
              <strong>${t('settings.smartTips')}</strong><br>
              <span class="field-hint">${t('settings.smartTipsHint')}</span>
            </span>
            <input type="checkbox" id="st-smart-tips" ${s.showSmartTips !== false ? 'checked' : ''}>
          </label>
          <label class="toggle-row">
            <span>
              <strong>${t('settings.readAloud')}</strong><br>
              <span class="field-hint">${t('settings.readAloudHint')}</span>
            </span>
            <input type="checkbox" id="st-readaloud" ${s.readAloud ? 'checked' : ''}>
          </label>
        </div>
      </div>

      <div class="card">
        <h2>${t('settings.backupHeading')}</h2>
        <p>${t('settings.backupNote')}</p>
        <div class="row" style="margin-top: 12px;">
          <button type="button" class="btn btn-primary" id="st-export-btn">${t('settings.exportBtn')}</button>
          <label class="btn" for="st-import-file" tabindex="0" role="button">${t('settings.importBtn')}</label>
          <input type="file" id="st-import-file" accept=".json,application/json" class="sr-only">
          <button type="button" class="btn btn-danger" id="st-reset-btn">${t('settings.resetBtn')}</button>
        </div>
      </div>

      <div>
        <button type="button" class="btn" id="st-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelector('#st-lang').addEventListener('change', (e) => {
    updateSettings({ uiLang: e.target.value });
    setLang(e.target.value);
    refreshShell();
    renderSettingsView(container, { navigate, refreshShell });
    restoreFocus(container, '#st-lang');
    announce(e.target.value === 'ml' ? 'ഇന്റർഫേസ് ഭാഷ മലയാളമാക്കി മാറ്റി.' : 'Interface language changed to English.');
  });

  container.querySelector('#st-theme').addEventListener('change', (e) => {
    updateSettings({ theme: e.target.value });
    announce(`Colour theme changed to ${e.target.value}.`);
  });

  container.querySelector('#st-font').addEventListener('change', (e) => {
    updateSettings({ fontSize: e.target.value });
    announce(`Text size changed to ${e.target.value}.`);
  });

  container.querySelector('#st-mode').addEventListener('change', (e) => {
    updateSettings({ mode: e.target.value });
    announce(`Experience mode changed to ${e.target.value}.`);
  });

  container.querySelector('#st-motion').addEventListener('change', (e) => {
    updateSettings({ reducedMotion: e.target.checked });
    announce(e.target.checked ? 'Animations reduced.' : 'Animations enabled.');
  });

  container.querySelector('#st-sound').addEventListener('change', (e) => {
    updateSettings({ soundEffects: e.target.checked });
    announce(e.target.checked ? 'Sound effects enabled.' : 'Sound effects muted.');
  });

  container.querySelector('#st-vib').addEventListener('change', (e) => {
    updateSettings({ vibration: e.target.checked });
  });

  container.querySelector('#st-smart-tips').addEventListener('change', (e) => {
    updateSettings({ showSmartTips: e.target.checked });
    announce(e.target.checked ? t('tips.announceTurnedOn') : t('tips.turnedOffNotice'));
  });

  container.querySelector('#st-readaloud').addEventListener('change', (e) => {
    updateSettings({ readAloud: e.target.checked });
    announce(e.target.checked ? 'Optional Read Aloud controls enabled.' : 'Optional Read Aloud controls disabled.');
  });

  container.querySelector('#st-export-btn').addEventListener('click', () => {
    const json = exportBackupJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prepsphere-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    announce('Backup file downloaded.');
  });

  const importLabel = container.querySelector('label[for="st-import-file"]');
  importLabel.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      container.querySelector('#st-import-file').click();
    }
  });

  container.querySelector('#st-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importBackupJSON(text);
      setLang(getState().settings.uiLang);
      refreshShell();
      announce('Backup restored successfully.');
      renderSettingsView(container, { navigate, refreshShell });
    } catch (err) {
      announce(`Could not restore backup: ${err.message}`, 'assertive');
    }
  });

  container.querySelector('#st-reset-btn').addEventListener('click', () => {
    openModal({
      title: 'Reset All Local Progress?',
      bodyHTML: '<p>This will permanently remove your local scores, bookmarks, revision queue, and study history on this device. Your accessibility settings will be kept.</p>',
      actions: [
        { label: 'Cancel' },
        {
          label: 'Yes, Reset Progress',
          variant: 'danger',
          onClick: (close) => {
            resetAllProgress();
            close();
            announce('All local study progress has been reset.');
            navigate('home');
          },
        },
      ],
    });
  });

  container.querySelector('#st-back-btn').addEventListener('click', () => navigate('home'));
}
