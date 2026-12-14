// PREPSPHERE Interface Language Manager (EN / ML)
// Interface language is deliberately kept SEPARATE from examination question medium.

const dicts = { en: {}, ml: {} };
let currentLang = 'en';
const listeners = new Set();

export async function initI18n(initialLang = 'en') {
  const [enRes, mlRes] = await Promise.all([
    fetch('data/lang/en.json'),
    fetch('data/lang/ml.json'),
  ]);
  dicts.en = await enRes.json();
  dicts.ml = await mlRes.json();
  setLang(initialLang, false);
}

export function getLang() {
  return currentLang;
}

export function setLang(lang, notify = true) {
  currentLang = lang === 'ml' ? 'ml' : 'en';
  document.documentElement.lang = currentLang;
  if (notify) {
    for (const fn of listeners) fn(currentLang);
  }
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Translate a dot-separated key like "home.welcome" with optional {placeholder} params.
 */
export function t(key, params = null) {
  const parts = key.split('.');
  let val = dicts[currentLang];
  for (const p of parts) val = val?.[p];
  if (val === undefined) {
    val = dicts.en;
    for (const p of parts) val = val?.[p];
  }
  if (typeof val !== 'string') return key;
  if (!params) return val;
  return val.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

/**
 * Pick localized text from a bilingual object { en: '...', ml: '...' } or plain string.
 */
export function pick(obj, preferredLang = currentLang) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[preferredLang] || obj.en || obj.ml || '';
}
