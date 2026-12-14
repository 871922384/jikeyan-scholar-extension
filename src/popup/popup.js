/**
 * Jikeyan Scholar — popup controller.
 *
 * Everything runs locally in the popup. The only network calls are explicit
 * user actions against public scholarly APIs, and they require a one-time
 * optional host-permission grant.
 */

import { extractIdentifiers, normalizeDoi } from '../lib/extractor.js';
import { formatCitation, CITATION_STYLES } from '../lib/citation.js';
import {
  buildReadingCardUrl,
  buildWorkbenchUrl,
  clinicalToolUrl,
  CLINICAL_TOOLS,
  JIYUE_INFO_URL,
  MCP_RESEARCH_ACTIONS,
  PRIVACY_URL,
  researchActionUrl,
  SUPPORT_URL
} from '../lib/links.js';
import { API_ORIGINS, lookupOpenAccess, crossrefLookup, europePmcLookup, normalizeLicense } from '../lib/api.js';

const ext = globalThis.browser ?? globalThis.chrome;
const $ = (id) => document.getElementById(id);

const I18N = {
  en: {
    tagline: 'Free OA papers · citations · workbench',
    detecting: 'Detecting this page…',
    emptyHint: 'No paper identifier found on this tab. Paste a DOI, PMID, or NCT ID below.',
    manualToggle: 'Not an article page? Enter an identifier manually',
    manualPlaceholder: '10.1056/NEJMoa2034577 · 33301246 · NCT04368728',
    manualApply: 'Use ID',
    saveAction: 'Save to Workbench',
    oaAction: 'Find legal OA full text',
    readingCardAction: 'Reading card → JiYue',
    readingCardHint: 'One step: open the reading card, then import it in JiYue for iPhone (iOS 18+).',
    jiyueInfo: 'About JiYue',
    mcpHeading: 'MCP-backed research actions',
    mcpToggle: 'Browse all research actions',
    mcpCount: '{n} actions',
    mcpLocal: 'Local',
    mcpReadOnly: 'Read-only',
    oaHeading: 'Open-access full text',
    citeHeading: 'Copy citation',
    copyAction: 'Copy citation',
    toolsHeading: 'Clinical research tools',
    settingsTitle: 'Local academic settings',
    settingsHint: 'Optional. Stored only in this browser — never sent to Jikeyan servers.',
    openalexKeyLabel: 'OpenAlex API key (optional)',
    unpaywallEmailLabel: 'Unpaywall email (optional)',
    saveSettings: 'Save settings',
    apiNote: 'OA lookup calls public APIs directly from your browser. No research data or browsing history is collected.',
    privacy: 'Privacy',
    support: 'Support',
    statusReady: 'Detected',
    statusNoId: 'No identifier',
    statusManual: 'Manual entry',
    notArticleTitle: 'No paper detected on this tab',
    citeEmpty: 'Detect a paper first to build a citation.',
    noIds: 'Detect or enter a paper identifier first.',
    oaSearching: 'Searching Europe PMC, OpenAlex…',
    oaNone: 'No legal open-access copy found.',
    oaDenied: 'API access was not granted. Click again and allow the four public API origins.',
    oaError: 'Lookup failed. Check your connection and try again.',
    oaFound: '{n} legal OA links found',
    oaHintEmail: 'Add an Unpaywall email in settings for one more source.',
    manualToggleAlt: 'Wrong paper? Enter an identifier manually',
    licenseOA: 'Open Access',
    licenseFree: 'Free to read',
    toastCopied: 'Citation copied',
    toastSave: 'Opening workbench…',
    toastReadingCard: 'Opening reading card…',
    toastSettings: 'Settings saved',
    toastBadId: 'Could not read that identifier',
    manualFilled: 'Paper details filled in',
    manualSource: 'Manual entry',
    openEpmc: 'Search Europe PMC',
  },
  zh: {
    tagline: '免费 OA 全文 · 引用复制 · 工作台',
    detecting: '正在识别当前页面…',
    emptyHint: '未在当前标签页识别到文献编号。可在下方粘贴 DOI、PMID 或 NCT 编号。',
    manualToggle: '不是文献页面？手动输入编号',
    manualPlaceholder: '10.1056/NEJMoa2034577 · 33301246 · NCT04368728',
    manualApply: '使用该编号',
    saveAction: '存入工作台',
    oaAction: '查找合法 OA 全文',
    readingCardAction: '阅读卡 → 极阅 iPhone',
    readingCardHint: '一步完成：打开阅读卡，在极阅 iPhone（iOS 18+）中导入即可。',
    jiyueInfo: '了解极阅',
    mcpHeading: 'MCP 支持的科研动作',
    mcpToggle: '展开全部科研动作',
    mcpCount: '{n} 个动作',
    mcpLocal: '本地',
    mcpReadOnly: '只读',
    oaHeading: '开放获取全文',
    citeHeading: '复制引用',
    copyAction: '复制引用',
    toolsHeading: '临床研究工具',
    settingsTitle: '本地学术设置',
    settingsHint: '可选，仅保存在当前浏览器，绝不上传至极科研服务器。',
    openalexKeyLabel: 'OpenAlex API Key（可选）',
    unpaywallEmailLabel: 'Unpaywall 邮箱（可选）',
    saveSettings: '保存设置',
    apiNote: 'OA 检索由浏览器直连公共 API，不收集任何研究数据或浏览记录。',
    privacy: '隐私政策',
    support: '帮助与支持',
    statusReady: '已识别',
    statusNoId: '未识别到编号',
    statusManual: '手动输入',
    notArticleTitle: '未识别到文献',
    citeEmpty: '识别到文献后可生成引用。',
    noIds: '请先识别或输入文献编号。',
    oaSearching: '正在检索 Europe PMC、OpenAlex…',
    oaNone: '未找到合法的开放获取副本。',
    oaDenied: '未获得公共 API 访问权限。请再次点击并允许 4 个 API 域名。',
    oaError: '检索失败，请检查网络后重试。',
    oaFound: '找到 {n} 个合法 OA 链接',
    oaHintEmail: '在设置中填写 Unpaywall 邮箱可增加一个检索来源。',
    manualToggleAlt: '识别有误？手动输入编号',
    licenseOA: '开放获取',
    licenseFree: '免费阅读',
    toastCopied: '引用已复制',
    toastSave: '正在打开工作台…',
    toastReadingCard: '正在打开阅读卡…',
    toastSettings: '设置已保存',
    toastBadId: '无法识别该编号',
    manualFilled: '已填充文献信息',
    manualSource: '手动输入',
    openEpmc: '在 Europe PMC 中检索',
  }
};

const OA_LABELS = {
  en: {
    epmcPdf: 'Europe PMC PDF',
    pmcFull: 'PMC full text',
    pdf: 'PDF',
    fullText: 'Full text',
    pdfBest: 'PDF · best OA location',
    landing: 'Landing page',
    oaCopy: 'Open access copy',
    pdfOa: 'OA PDF',
    publishedPdf: 'PDF · published version',
    acceptedPdf: 'PDF · accepted version',
    repository: 'Repository copy',
    publisher: 'Publisher page'
  },
  zh: {
    epmcPdf: 'Europe PMC PDF',
    pmcFull: 'PMC 全文',
    pdf: 'PDF',
    fullText: '全文',
    pdfBest: 'PDF · 最佳 OA 位置',
    landing: '原文页面',
    oaCopy: '开放获取副本',
    pdfOa: 'OA PDF',
    publishedPdf: 'PDF · 正式版',
    acceptedPdf: 'PDF · 接收稿',
    repository: '机构库副本',
    publisher: '出版商页面'
  }
};

const ID_LABELS = [
  ['doi', 'DOI'],
  ['pmid', 'PMID'],
  ['pmcid', 'PMCID'],
  ['arxivId', 'arXiv'],
  ['nctId', 'NCT']
];

const state = {
  lang: 'en',
  format: 'vancouver',
  meta: null,
  tab: null,
  settings: { unpaywallEmail: '', openalexKey: '' },
  manual: false,
  oaBusy: false,
  oaPayload: null
};

const t = (key, vars = {}) => {
  const table = I18N[state.lang] ?? I18N.en;
  let value = table[key] ?? I18N.en[key] ?? key;
  for (const [name, replacement] of Object.entries(vars)) {
    value = value.replace(`{${name}}`, String(replacement));
  }
  return value;
};

function toast(message, kind = 'ok') {
  const node = $('toast');
  node.textContent = message;
  node.classList.toggle('error', kind === 'error');
  node.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => node.classList.remove('show'), 2200);
}

function haptic() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* ignore */
  }
}

function hasIdentifier(meta) {
  return Boolean(meta && (meta.doi || meta.pmid || meta.pmcid || meta.arxivId || meta.nctId));
}

function hasAnything(meta) {
  return Boolean(meta && (hasIdentifier(meta) || meta.title || meta.journal));
}

/* ---------------------------------------------------------------- rendering */

function applyTranslations() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder));
  }
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.classList.toggle('active', button.dataset.lang === state.lang);
  }
}

function renderPaper() {
  const meta = state.meta;
  const titleNode = $('paper-title');
  const metaNode = $('paper-meta');
  const badge = $('source-badge');
  const chips = $('id-chips');
  const empty = $('empty-hint');
  const status = $('status');

  chips.textContent = '';
  metaNode.textContent = '';
  metaNode.hidden = true;

  if (!meta) {
    titleNode.textContent = t('detecting');
    badge.hidden = true;
    empty.hidden = true;
    status.textContent = '';
    syncActions();
    return;
  }

  const fallbackId = meta.doi
    ? `DOI ${meta.doi}`
    : meta.pmid
      ? `PMID ${meta.pmid}`
      : meta.pmcid
        ? meta.pmcid
        : meta.arxivId
          ? `arXiv:${meta.arxivId}`
          : meta.nctId
            ? meta.nctId
            : '';
  titleNode.textContent = meta.title || fallbackId || t('notArticleTitle');

  const parts = [];
  if (Array.isArray(meta.authors) && meta.authors.length) {
    const shown = meta.authors.slice(0, 3).join(', ');
    parts.push(meta.authors.length > 3 ? `${shown}, et al.` : shown);
  }
  if (meta.journal) parts.push(meta.journal);
  if (meta.year) parts.push(meta.year);
  if (meta.volume) parts.push(`${meta.volume}${meta.issue ? `(${meta.issue})` : ''}${meta.pages ? `:${meta.pages}` : ''}`);
  if (parts.length) {
    metaNode.textContent = parts.join(' · ');
    metaNode.hidden = false;
  }

  for (const [key, label] of ID_LABELS) {
    const value = meta[key];
    if (!value) continue;
    const chip = document.createElement('span');
    chip.className = 'chip';
    const labelNode = document.createElement('b');
    labelNode.textContent = label;
    const valueNode = document.createElement('span');
    valueNode.textContent = value;
    valueNode.title = value;
    chip.append(labelNode, valueNode);
    chips.append(chip);
  }

  if (meta.source && meta.source.id !== 'web') {
    badge.textContent = meta.source.label;
    badge.hidden = false;
  } else if (state.manual || meta.isArticle) {
    badge.textContent = t('manualSource');
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }

  empty.hidden = hasIdentifier(meta);
  $('manual-toggle').textContent = t(meta.isArticle || hasIdentifier(meta) ? 'manualToggleAlt' : 'manualToggle');
  status.textContent = hasIdentifier(meta) ? (state.manual ? t('statusManual') : t('statusReady')) : t('statusNoId');
  syncActions();
}

function renderCitation() {
  const preview = $('citation-preview');
  const maybeEmpty = !state.meta || !hasAnything(state.meta);
  preview.dataset.empty = maybeEmpty ? 'true' : 'false';
  let text = maybeEmpty ? '' : formatCitation(state.meta, state.format);
  if (!text && state.meta) {
    const id = ID_LABELS.find(([key]) => state.meta[key]);
    if (id) text = `${id[1]}: ${state.meta[id[0]]}`;
  }
  preview.textContent = maybeEmpty ? t('citeEmpty') : text || t('citeEmpty');
  syncActions();
}

function syncActions() {
  const meta = state.meta;
  const canSave = Boolean(meta && hasAnything(meta));
  const canLookup = Boolean(meta && (meta.doi || meta.pmid || meta.title));
  $('save-btn').disabled = !canSave;
  $('oa-btn').disabled = !canLookup || state.oaBusy;
  $('reading-card-btn').disabled = !canSave;
  $('copy-btn').disabled = !(meta && hasAnything(meta));
}

function licenseLabel(raw) {
  const normalized = normalizeLicense(raw);
  if (normalized === 'Open Access') return t('licenseOA');
  if (normalized === 'Free to read') return t('licenseFree');
  return normalized;
}

function buildFormatRow() {
  const row = $('format-row');
  row.textContent = '';
  for (const style of CITATION_STYLES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.format = style.id;
    button.textContent = style.label;
    button.classList.toggle('active', style.id === state.format);
    button.addEventListener('click', () => {
      state.format = style.id;
      for (const sibling of row.children) sibling.classList.toggle('active', sibling.dataset.format === style.id);
      renderCitation();
      void saveSettings({ citationFormat: style.id });
    });
    row.append(button);
  }
}

function renderTools() {
  const grid = $('tools-grid');
  grid.textContent = '';
  for (const tool of CLINICAL_TOOLS) {
    const link = document.createElement('a');
    link.className = 'tool';
    link.href = clinicalToolUrl(tool, state.lang);
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = tool[state.lang] || tool.en;
    const icon = document.createElement('span');
    icon.className = 'tool-icon';
    icon.textContent = tool.icon;
    const label = document.createElement('span');
    label.textContent = tool[state.lang] || tool.en;
    link.append(icon, label);
    grid.append(link);
  }
}

function renderMcp() {
  const list = $('mcp-list');
  list.textContent = '';
  $('mcp-count').textContent = t('mcpCount', { n: MCP_RESEARCH_ACTIONS.length });
  for (const action of MCP_RESEARCH_ACTIONS) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'mcp-item';
    link.href = researchActionUrl(action, state.lang);
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = action.mcp;
    link.textContent = action[state.lang] || action.en;
    const scope = document.createElement('span');
    scope.className = 'mcp-scope';
    scope.textContent = t(action.scope === 'local' ? 'mcpLocal' : 'mcpReadOnly');
    li.append(link, scope);
    list.append(li);
  }
}

function renderOaResults(payload) {
  const list = $('oa-list');
  const note = $('oa-note');
  list.textContent = '';
  note.textContent = '';

  if (!payload) return;

  if (!payload.results.length) {
    note.textContent = payload.errors.length ? t('oaError') : t('oaNone');
    if (state.meta?.doi || state.meta?.title) {
      const link = document.createElement('a');
      link.href = `https://europepmc.org/search?query=${encodeURIComponent(
        state.meta.doi ? `DOI:"${state.meta.doi}"` : `TITLE:"${state.meta.title}"`
      )}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.className = 'link-btn';
      link.textContent = t('openEpmc');
      note.append(' ', link);
    }
    return;
  }

  note.textContent = `${t('oaFound', { n: payload.results.length })} · ${payload.providers.join(' · ')}`;
  if (!state.settings.unpaywallEmail && state.meta?.doi) note.textContent += ` ${t('oaHintEmail')}`;

  for (const item of payload.results) {
    const li = document.createElement('li');
    li.className = 'oa-item';
    const link = document.createElement('a');
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = item.url;

    const kind = document.createElement('span');
    kind.className = 'oa-kind';
    kind.textContent = item.kind === 'pdf' ? 'PDF' : 'HTML';

    const body = document.createElement('span');
    body.className = 'oa-body';
    const label = document.createElement('span');
    label.className = 'oa-label';
    label.textContent = OA_LABELS[state.lang][item.labelKey] || item.label || 'Open access';
    const sub = document.createElement('span');
    sub.className = 'oa-sub';
    sub.textContent = item.source;
    body.append(label, sub);

    const license = document.createElement('span');
    license.className = 'oa-license';
    license.textContent = licenseLabel(item.license) || 'OA';

    link.append(kind, body, license);
    li.append(link);
    list.append(li);
  }
}

/* ------------------------------------------------------------------ actions */

function showOaPanel() {
  $('oa-panel').hidden = false;
}

async function ensureOrigins(origins = API_ORIGINS) {
  if (!ext?.permissions?.request) return true;
  try {
    return await ext.permissions.request({ origins });
  } catch {
    return false;
  }
}

function mergeEnrichment(meta, enrichment) {
  if (!enrichment) return meta;
  return {
    ...meta,
    title: meta.title || enrichment.title || '',
    authors: meta.authors?.length ? meta.authors : enrichment.authors || [],
    pmid: meta.pmid || enrichment.pmid || '',
    pmcid: meta.pmcid || enrichment.pmcid || '',
    journal: meta.journal || enrichment.journal || '',
    year: meta.year || enrichment.year || '',
    volume: meta.volume || enrichment.volume || '',
    issue: meta.issue || enrichment.issue || '',
    pages: meta.pages || enrichment.pages || '',
    doi: meta.doi || enrichment.doi || '',
    canonicalUrl: meta.canonicalUrl || enrichment.canonicalUrl || ''
  };
}

function authorsFromEpmc(authorString = '') {
  return String(authorString)
    .replace(/\.$/, '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name && !/^et al$/i.test(name));
}

async function onOpenAccess() {
  if (!state.meta || state.oaBusy) return;
  showOaPanel();
  state.oaBusy = true;
  syncActions();
  $('oa-spinner').hidden = false;
  $('oa-note').textContent = t('oaSearching');
  $('oa-list').textContent = '';

  const granted = await ensureOrigins();
  if (!granted) {
    $('oa-spinner').hidden = true;
    state.oaBusy = false;
    $('oa-note').textContent = t('oaDenied');
    syncActions();
    return;
  }

  try {
    const payload = await lookupOpenAccess(state.meta, state.settings);
    state.oaPayload = payload;
    if (payload.pmcRecord && !state.meta.title) {
      state.meta = mergeEnrichment(state.meta, {
        title: payload.pmcRecord.title,
        authors: authorsFromEpmc(payload.pmcRecord.authorString),
        journal: payload.pmcRecord.journalTitle,
        year: payload.pmcRecord.pubYear,
        doi: payload.pmcRecord.doi
      });
      renderPaper();
      renderCitation();
    }
    renderOaResults(payload);
  } catch {
    $('oa-note').textContent = t('oaError');
  } finally {
    $('oa-spinner').hidden = true;
    state.oaBusy = false;
    syncActions();
  }
}

async function onCopy() {
  if (!state.meta) return;
  const text = formatCitation(state.meta, state.format);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  toast(t('toastCopied'));
  haptic();
}

async function openTab(url) {
  try {
    await ext.tabs.create({ url });
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

async function onSave() {
  if (!state.meta) return;
  toast(t('toastSave'));
  await openTab(buildWorkbenchUrl(state.meta, state.lang));
  setTimeout(() => window.close(), 150);
}

async function onReadingCard() {
  if (!state.meta) return;
  toast(t('toastReadingCard'));
  await openTab(buildReadingCardUrl(state.meta, state.lang));
  setTimeout(() => window.close(), 150);
}

function parseManual(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  const nct = value.match(/NCT\s*\d{8}/i);
  if (nct) {
    const id = nct[0].replace(/\s+/g, '').toUpperCase();
    return { nctId: id, canonicalUrl: `https://clinicaltrials.gov/study/${id}`, source: { id: 'clinicaltrials', label: 'ClinicalTrials.gov' } };
  }
  const doi = normalizeDoi(value);
  if (doi) {
    return { doi, canonicalUrl: `https://doi.org/${doi}`, source: { id: 'doi', label: 'doi.org' } };
  }
  const pmid = value.match(/(?:PMID[:\s]*)?(\d{5,9})/i);
  if (pmid) {
    return { pmid: pmid[1], canonicalUrl: `https://pubmed.ncbi.nlm.nih.gov/${pmid[1]}/`, source: { id: 'pubmed', label: 'PubMed' } };
  }
  return null;
}

async function onManualSubmit(event) {
  event.preventDefault();
  const parsed = parseManual($('manual-input').value);
  if (!parsed) {
    toast(t('toastBadId'), 'error');
    return;
  }

  state.meta = {
    title: '',
    authors: [],
    journal: '',
    year: '',
    volume: '',
    issue: '',
    pages: '',
    doi: '',
    pmid: '',
    pmcid: '',
    arxivId: '',
    nctId: '',
    ...parsed,
    isArticle: true
  };
  state.manual = true;
  $('manual-form').hidden = true;
  renderPaper();
  renderCitation();
  state.oaPayload = null;
  renderOaResults(null);
  $('oa-panel').hidden = true;

  try {
    if (parsed.doi) {
      const granted = await ensureOrigins(['https://api.crossref.org/*']);
      if (!granted) return;
      const enrichment = await crossrefLookup(parsed.doi);
      if (enrichment) {
        state.meta = mergeEnrichment(
          { ...state.meta, canonicalUrl: state.meta.canonicalUrl || enrichment.canonicalUrl },
          enrichment
        );
        renderPaper();
        renderCitation();
        toast(t('manualFilled'));
      }
    } else if (parsed.pmid) {
      const granted = await ensureOrigins(['https://www.ebi.ac.uk/*']);
      if (!granted) return;
      const { record } = await europePmcLookup({ pmid: parsed.pmid });
      if (record) {
        state.meta = mergeEnrichment(state.meta, {
          title: record.title,
          authors: authorsFromEpmc(record.authorString),
          journal: record.journalTitle,
          year: record.pubYear,
          doi: record.doi,
          pmid: record.pmid,
          pmcid: record.pmcid
        });
        renderPaper();
        renderCitation();
        toast(t('manualFilled'));
      }
    }
  } catch {
    /* Metadata enrichment is optional; the identifier alone still works. */
  }
}

/* ------------------------------------------------------------------ storage */

async function loadSettings() {
  const defaults = { lang: 'en', citationFormat: 'vancouver', unpaywallEmail: '', openalexKey: '' };
  try {
    const stored = await ext.storage.local.get(defaults);
    state.lang = stored.lang === 'zh' ? 'zh' : 'en';
    state.format = CITATION_STYLES.some((style) => style.id === stored.citationFormat)
      ? stored.citationFormat
      : 'vancouver';
    state.settings = {
      unpaywallEmail: stored.unpaywallEmail || '',
      openalexKey: stored.openalexKey || ''
    };
  } catch {
    state.settings = { unpaywallEmail: '', openalexKey: '' };
  }
}

async function saveSettings(patch) {
  try {
    await ext.storage.local.set(patch);
  } catch {
    /* storage is best-effort */
  }
}

/* --------------------------------------------------------------- page setup */

async function fetchPageHtml(url) {
  if (!/^https?:\/\//i.test(url)) return '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', redirect: 'follow' });
    if (!response.ok) return '';
    const type = response.headers.get('content-type') || '';
    if (type && !/html|xml|text/i.test(type)) return '';
    const text = await response.text();
    return text.slice(0, 800000);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function detectCurrentTab() {
  try {
    const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
    state.tab = tab || null;
  } catch {
    state.tab = null;
  }
  const url = state.tab?.url || '';
  const tabTitle = state.tab?.title || '';
  const html = await fetchPageHtml(url);

  // When the page cannot be fetched (dynamic SPA, paywall, chrome:// URL), the
  // URL and tab title still give us DOI/PMID/NCT/arXiv identifiers.
  state.meta = extractIdentifiers({ url, html, title: tabTitle });
}

/* --------------------------------------------------------------------- init */

async function init() {
  await loadSettings();
  applyTranslations();
  buildFormatRow();
  renderTools();
  renderMcp();
  $('privacy-link').href = PRIVACY_URL;
  $('support-link').href = SUPPORT_URL;
  $('jiyue-link').href = JIYUE_INFO_URL;
  $('openalex-key').value = state.settings.openalexKey;
  $('unpaywall-email').value = state.settings.unpaywallEmail;
  renderPaper();
  renderCitation();

  document.querySelectorAll('[data-lang]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.lang === button.dataset.lang) return;
      state.lang = button.dataset.lang;
      void saveSettings({ lang: state.lang });
      applyTranslations();
      renderPaper();
      renderCitation();
      renderTools();
      renderMcp();
      if (!$('oa-panel').hidden && state.oaPayload) renderOaResults(state.oaPayload);
    });
  });

  $('manual-toggle').addEventListener('click', () => {
    const form = $('manual-form');
    form.hidden = !form.hidden;
    if (!form.hidden) $('manual-input').focus();
  });
  $('manual-form').addEventListener('submit', onManualSubmit);
  $('save-btn').addEventListener('click', onSave);
  $('oa-btn').addEventListener('click', onOpenAccess);
  $('reading-card-btn').addEventListener('click', onReadingCard);
  $('copy-btn').addEventListener('click', onCopy);

  $('save-settings').addEventListener('click', async () => {
    state.settings = {
      unpaywallEmail: $('unpaywall-email').value.trim(),
      openalexKey: $('openalex-key').value.trim()
    };
    await saveSettings(state.settings);
    $('settings-status').textContent = t('toastSettings');
    setTimeout(() => {
      $('settings-status').textContent = '';
    }, 2000);
  });

  await detectCurrentTab();
  renderPaper();
  renderCitation();
}

init().catch(() => {
  $('paper-title').textContent = 'Jikeyan Scholar';
});
