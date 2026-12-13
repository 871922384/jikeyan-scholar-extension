/**
 * Jikeyan Scholar — outbound deep links.
 *
 * Builds the workbench save link and the clinical-tools launcher. Every URL
 * points at the public Jikeyan site; nothing is loaded inside the extension.
 */

export const SITE_BASE = 'https://global.jikeyan.cn';

export const PRIVACY_URL = `${SITE_BASE}/privacy/jiyan-journal-companion/`;
export const SUPPORT_URL = `${SITE_BASE}/jiyan-journal-companion/support/`;
export const HOME_URL = `${SITE_BASE}/jiyan-journal-companion/`;

export function localePrefix(lang = 'en') {
  return lang === 'zh' ? '' : '/en';
}

function encode(value = '') {
  return encodeURIComponent(String(value).replace(/\s+/g, ' ').trim());
}

/**
 * Builds the one-click "save to workbench" URL.
 * @param {object} meta
 * @param {'en'|'zh'} lang
 */
export function buildWorkbenchUrl(meta = {}, lang = 'en') {
  const pairs = [];
  const add = (key, value) => {
    if (value === undefined || value === null || String(value).trim() === '') return;
    pairs.push(`${key}=${encode(value)}`);
  };
  add('save_doi', meta.doi);
  add('save_title', meta.title);
  add('save_year', meta.year);
  add('save_journal', meta.journal);
  add('save_url', meta.canonicalUrl || meta.url);

  const path = `${SITE_BASE}${localePrefix(lang)}/workbench/`;
  return pairs.length ? `${path}?${pairs.join('&')}` : path;
}

export function buildToolsUrl(slug = '', lang = 'en') {
  const base = `${SITE_BASE}${localePrefix(lang)}/tools/`;
  return slug ? `${base}${slug}/` : base;
}

/** Clinical research tools available in the launcher grid. */
export const CLINICAL_TOOLS = [
  { id: 'screening-workbench', icon: '🧭', en: 'Screening Workbench', zh: '文献筛选工作台' },
  { id: 'consort-2025', icon: '📐', en: 'CONSORT 2025', zh: 'CONSORT 2025' },
  { id: 'prisma-2020', icon: '🗂️', en: 'PRISMA 2020', zh: 'PRISMA 2020' },
  { id: 'table-1', icon: '📊', en: 'Table 1 Builder', zh: 'Table 1 生成器' },
  { id: 'rob-2', icon: '⚖️', en: 'RoB 2', zh: 'RoB 2 偏倚评估' },
  { id: 'forest-plot', icon: '🌲', en: 'Forest Plot', zh: '森林图' },
  { id: 'kaplan-meier', icon: '📈', en: 'Kaplan–Meier', zh: 'Kaplan–Meier 曲线' },
  { id: 'roc-dca', icon: '🎯', en: 'ROC / DCA', zh: 'ROC / DCA' }
];

export function clinicalToolUrl(tool, lang = 'en') {
  return buildToolsUrl(typeof tool === 'string' ? tool : tool.id, lang);
}
