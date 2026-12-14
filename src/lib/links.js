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

/**
 * Static product page for JiYue, the standalone native iPhone app (iOS 18+).
 * The browser extension only links here; JiYue is not bundled with it.
 */
export const JIYUE_INFO_URL = `${SITE_BASE}/en/jiyue/`;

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

/**
 * Builds the "paper reading card" URL. Opening this link is the one documented
 * step that carries the detected paper from the extension into the JiYue
 * iPhone workflow: the page renders a reading card that JiYue can import.
 * Empty fields are omitted so the card is never polluted with blanks.
 * @param {object} meta
 * @param {'en'|'zh'} lang
 */
export function buildReadingCardUrl(meta = {}, lang = 'en') {
  const pairs = [];
  const add = (key, value) => {
    if (value === undefined || value === null || String(value).trim() === '') return;
    pairs.push(`${key}=${encode(value)}`);
  };
  add('doi', meta.doi);
  add('pmid', meta.pmid);
  add('title', meta.title);
  add('journal', meta.journal);
  add('year', meta.year);
  add('url', meta.canonicalUrl || meta.url);

  const path = `${SITE_BASE}${localePrefix(lang)}/tools/paper-reading-card/`;
  return pairs.length ? `${path}?${pairs.join('&')}` : path;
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

/**
 * Catalog of the 37 MCP-backed research actions surfaced by the extension.
 *
 * "MCP-backed" means these actions mirror read-only Jikeyan MCP tools; the
 * extension itself never calls an MCP endpoint. `target` names the Jikeyan
 * workbench, reading card, JiYue page, or clinical tool the action belongs to,
 * and {@link researchActionUrl} turns it into a plain outbound link. `scope`
 * is either `read-only` (views a result) or `local` (runs in the popup).
 */
export const MCP_RESEARCH_ACTIONS = [
  { id: 'detect-identifiers', mcp: 'scholar.detect_identifiers', en: 'Detect paper identifiers', zh: '识别文献编号', scope: 'local', target: 'workbench' },
  { id: 'save-to-workbench', mcp: 'workbench.save_paper', en: 'Save paper to Workbench', zh: '存入工作台', scope: 'read-only', target: 'workbench' },
  { id: 'search-workbench', mcp: 'workbench.search', en: 'Search saved papers', zh: '检索已存文献', scope: 'read-only', target: 'workbench' },
  { id: 'workbench-library', mcp: 'workbench.list_library', en: 'List library items', zh: '查看文献库', scope: 'read-only', target: 'workbench' },
  { id: 'workbench-dedup', mcp: 'workbench.find_duplicates', en: 'Find duplicate records', zh: '查找重复记录', scope: 'read-only', target: 'workbench' },
  { id: 'citation-vancouver', mcp: 'citation.format_vancouver', en: 'Format Vancouver citation', zh: '生成 Vancouver 引用', scope: 'read-only', target: 'workbench' },
  { id: 'citation-apa', mcp: 'citation.format_apa', en: 'Format APA 7 citation', zh: '生成 APA 7 引用', scope: 'read-only', target: 'workbench' },
  { id: 'citation-gbt7714', mcp: 'citation.format_gbt7714', en: 'Format GB/T 7714 citation', zh: '生成 GB/T 7714 引用', scope: 'read-only', target: 'workbench' },
  { id: 'export-bibtex-ris', mcp: 'workbench.export_citations', en: 'Export BibTeX / RIS', zh: '导出 BibTeX / RIS', scope: 'read-only', target: 'workbench' },
  { id: 'reading-card-create', mcp: 'reading_card.create', en: 'Build a reading card', zh: '生成阅读卡', scope: 'local', target: 'paper-reading-card' },
  { id: 'reading-card-metadata', mcp: 'reading_card.metadata', en: 'Fill card metadata', zh: '填充阅读卡元数据', scope: 'local', target: 'paper-reading-card' },
  { id: 'reading-card-share', mcp: 'reading_card.share', en: 'Share a reading card', zh: '分享阅读卡', scope: 'read-only', target: 'paper-reading-card' },
  { id: 'reading-card-archive', mcp: 'reading_card.archive', en: 'Archive a reading card', zh: '归档阅读卡', scope: 'read-only', target: 'paper-reading-card' },
  { id: 'send-reading-card-jiyue', mcp: 'reading_card.handoff_jiyue', en: 'Carry card to JiYue iPhone', zh: '阅读卡转至极阅 iPhone', scope: 'read-only', target: 'jiyue' },
  { id: 'open-jiyue-guide', mcp: 'jiyue.open_guide', en: 'Open the JiYue guide', zh: '打开极阅使用指南', scope: 'read-only', target: 'jiyue' },
  { id: 'screen-title-abstract', mcp: 'screening.review_title_abstract', en: 'Screen titles and abstracts', zh: '初筛标题与摘要', scope: 'read-only', target: 'screening-workbench' },
  { id: 'screen-fulltext', mcp: 'screening.review_fulltext', en: 'Screen full texts', zh: '全文筛选', scope: 'read-only', target: 'screening-workbench' },
  { id: 'screen-conflict', mcp: 'screening.resolve_conflict', en: 'Resolve reviewer conflicts', zh: '处理筛选分歧', scope: 'read-only', target: 'screening-workbench' },
  { id: 'screen-export', mcp: 'screening.export_log', en: 'Export screening log', zh: '导出筛选记录', scope: 'read-only', target: 'screening-workbench' },
  { id: 'consort-checklist', mcp: 'consort.list_items', en: 'List CONSORT items', zh: '查看 CONSORT 条目', scope: 'read-only', target: 'consort-2025' },
  { id: 'consort-flow', mcp: 'consort.flow_diagram', en: 'Map the CONSORT flow', zh: '绘制 CONSORT 流程图', scope: 'read-only', target: 'consort-2025' },
  { id: 'consort-report', mcp: 'consort.check_report', en: 'Check a trial report', zh: '核对试验报告', scope: 'read-only', target: 'consort-2025' },
  { id: 'prisma-flow', mcp: 'prisma.flow_diagram', en: 'Build the PRISMA flow', zh: '绘制 PRISMA 流程图', scope: 'read-only', target: 'prisma-2020' },
  { id: 'prisma-checklist', mcp: 'prisma.list_items', en: 'List PRISMA items', zh: '查看 PRISMA 条目', scope: 'read-only', target: 'prisma-2020' },
  { id: 'prisma-protocol', mcp: 'prisma.protocol_check', en: 'Check the review protocol', zh: '核对综述方案', scope: 'read-only', target: 'prisma-2020' },
  { id: 'table1-build', mcp: 'table1.build', en: 'Build a Table 1', zh: '生成 Table 1', scope: 'read-only', target: 'table-1' },
  { id: 'table1-import', mcp: 'table1.import_rows', en: 'Import baseline rows', zh: '导入基线数据', scope: 'read-only', target: 'table-1' },
  { id: 'table1-export', mcp: 'table1.export', en: 'Export Table 1', zh: '导出 Table 1', scope: 'read-only', target: 'table-1' },
  { id: 'rob2-assess', mcp: 'rob2.assess', en: 'Assess risk of bias', zh: '评估偏倚风险', scope: 'read-only', target: 'rob-2' },
  { id: 'rob2-summary', mcp: 'rob2.summary', en: 'Summarise RoB 2 results', zh: '汇总 RoB 2 结果', scope: 'read-only', target: 'rob-2' },
  { id: 'rob2-export', mcp: 'rob2.export', en: 'Export RoB 2 table', zh: '导出 RoB 2 表', scope: 'read-only', target: 'rob-2' },
  { id: 'forest-plot-build', mcp: 'forest_plot.build', en: 'Build a forest plot', zh: '绘制森林图', scope: 'read-only', target: 'forest-plot' },
  { id: 'forest-plot-export', mcp: 'forest_plot.export', en: 'Export a forest plot', zh: '导出森林图', scope: 'read-only', target: 'forest-plot' },
  { id: 'km-curve', mcp: 'kaplan_meier.plot', en: 'Plot Kaplan–Meier curves', zh: '绘制 Kaplan–Meier 曲线', scope: 'read-only', target: 'kaplan-meier' },
  { id: 'km-export', mcp: 'kaplan_meier.export', en: 'Export survival curves', zh: '导出生存曲线', scope: 'read-only', target: 'kaplan-meier' },
  { id: 'roc-curve', mcp: 'roc_dca.roc', en: 'Plot an ROC curve', zh: '绘制 ROC 曲线', scope: 'read-only', target: 'roc-dca' },
  { id: 'dca-curve', mcp: 'roc_dca.dca', en: 'Plot a decision curve', zh: '绘制决策曲线', scope: 'read-only', target: 'roc-dca' }
];

/** Resolves an MCP research action to its public Jikeyan link. */
export function researchActionUrl(action, lang = 'en') {
  const target = typeof action === 'string' ? action : action.target;
  if (target === 'jiyue') return JIYUE_INFO_URL;
  if (target === 'workbench') return `${SITE_BASE}${localePrefix(lang)}/workbench/`;
  return buildToolsUrl(target, lang);
}
