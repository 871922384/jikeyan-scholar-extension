/**
 * Jikeyan Scholar — academic identifier extractor.
 *
 * Pure, dependency-free parsing helpers that run both in the extension popup
 * and under `node --test`. No DOM APIs are required: the same code parses
 * metadata from a fetched page's HTML, from the tab URL, and from visible
 * text as a last resort.
 */

const META_TAG_RE = /<(meta|link)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
const TITLE_TAG_RE = /<title[^>]*>([\s\S]*?)<\/title>/i;

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“'
};

const SOURCE_MATCHERS = [
  { id: 'pubmed', label: 'PubMed', host: /(^|\.)pubmed\.ncbi\.nlm\.nih\.gov$/ },
  { id: 'europepmc', label: 'Europe PMC', host: /(^|\.)europepmc\.org$/ },
  { id: 'pmc', label: 'PubMed Central', host: /(^|\.)ncbi\.nlm\.nih\.gov$/, path: /\/pmc\//i },
  { id: 'doi', label: 'doi.org', host: /(^|\.)doi\.org$/ },
  { id: 'nature', label: 'Nature', host: /(^|\.)nature\.com$/ },
  { id: 'nejm', label: 'NEJM', host: /(^|\.)nejm\.org$/ },
  { id: 'lancet', label: 'The Lancet', host: /(^|\.)thelancet\.com$/ },
  { id: 'jama', label: 'JAMA Network', host: /(^|\.)jamanetwork\.com$/ },
  { id: 'bmj', label: 'The BMJ', host: /(^|\.)bmj\.com$/ },
  { id: 'arxiv', label: 'arXiv', host: /(^|\.)arxiv\.org$/ },
  { id: 'biorxiv', label: 'bioRxiv', host: /(^|\.)biorxiv\.org$/ },
  { id: 'medrxiv', label: 'medRxiv', host: /(^|\.)medrxiv\.org$/ },
  { id: 'clinicaltrials', label: 'ClinicalTrials.gov', host: /(^|\.)clinicaltrials\.gov$/ },
  { id: 'springer', label: 'Springer', host: /(^|\.)link\.springer\.com$/ },
  { id: 'wiley', label: 'Wiley', host: /(^|\.)onlinelibrary\.wiley\.com$/ },
  { id: 'sciencedirect', label: 'ScienceDirect', host: /(^|\.)sciencedirect\.com$/ }
];

const TITLE_SUFFIXES = [
  /\s*[-|–—]\s*PubMed\s*$/i,
  /\s*[-|–—]\s*Europe PMC\s*$/i,
  /\s*[-|–—]\s*PMC\s*$/i,
  /\s*[-|–—]\s*PubMed Central.*$/i,
  /\s*\|\s*Nature\s*$/i,
  /\s*[-|–—]\s*The Lancet\s*$/i,
  /\s*[-|–—]\s*NEJM\s*$/i,
  /\s*[-|–—]\s*JAMA.*$/i,
  /\s*[-|–—]\s*ClinicalTrials\.gov\s*$/i,
  /\s*[-|–—]\s*arXiv\s*$/i
];

const ARXIV_PATH_RE = /^\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?\/?$/i;

export function decodeEntities(value = '') {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code.charAt(0) === '#') {
      const hex = code.charAt(1).toLowerCase() === 'x';
      const num = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (Number.isFinite(num) && num >= 0 && num <= 0x10ffff) {
        try {
          return String.fromCodePoint(num);
        } catch {
          return match;
        }
      }
      return match;
    }
    const named = ENTITIES[code.toLowerCase()];
    return named === undefined ? match : named;
  });
}

function parseAttributes(tag) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(tag))) {
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[m[1].toLowerCase()] = decodeEntities(value).trim();
  }
  return attrs;
}

/** Removes scripts/styles and tags, returning collapsed visible text. */
export function stripHtml(html = '') {
  return decodeEntities(
    String(html)
      .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Trims publisher/aggregator suffixes such as " - PubMed". */
export function cleanTitle(title = '') {
  let out = decodeEntities(String(title)).replace(/\s+/g, ' ').trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const re of TITLE_SUFFIXES) {
      const next = out.replace(re, '').trim();
      if (next !== out) {
        out = next;
        changed = true;
      }
    }
  }
  return out;
}

export function normalizeDoi(doi = '') {
  let value = decodeEntities(String(doi)).trim();
  value = value.replace(/^doi\s*:\s*/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  value = value.replace(/^\/+/, '');
  try {
    value = decodeURIComponent(value);
  } catch {
    /* keep the raw value when percent-encoding is malformed */
  }
  value = value.replace(/[.,;:)\]}>\s]+$/, '');
  const m = value.match(/10\.\d{4,9}\/\S+/);
  if (!m) return '';
  return m[0].replace(/[.,;:)\]}>\s]+$/, '');
}

function normalizePmid(value = '') {
  const m = String(value).match(/(?:PMID[:\s]*)?(\d{5,9})/i);
  return m ? m[1] : '';
}

function normalizePmcid(value = '') {
  const m = String(value).match(/PMC\s*(\d{6,9})/i);
  return m ? `PMC${m[1]}` : '';
}

function normalizeNct(value = '') {
  const m = String(value).match(/NCT\s*(\d{8})/i);
  return m ? `NCT${m[1]}` : '';
}

export function detectSource(url = '') {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return { id: 'web', label: 'Academic page' };
  }
  for (const matcher of SOURCE_MATCHERS) {
    if (!matcher.host.test(host)) continue;
    if (matcher.path && !matcher.path.test(new URL(url).pathname)) continue;
    return { id: matcher.id, label: matcher.label };
  }
  return { id: 'web', label: 'Academic page' };
}

/** Extracts identifiers that are visible in the URL itself. */
export function extractFromUrl(url = '') {
  const out = { doi: '', pmid: '', pmcid: '', arxivId: '', nctId: '', source: detectSource(url) };
  if (!url) return out;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return out;
  }

  const path = decodeURIComponent(parsed.pathname);
  const search = decodeURIComponent(parsed.search);
  const full = decodeURIComponent(parsed.href);
  const host = parsed.hostname.toLowerCase();

  const doiInUrl = () => {
    const candidates = [];
    const doiOrg = full.match(/(?:doi\.org\/)(10\.\d{4,9}\/[^?#\s]+)/i);
    if (doiOrg) candidates.push(doiOrg[1]);
    const pathDoi = path.match(/\/doi\/(?:abs\/|full\/|pdf\/|epdf\/|10\.\d{4,9}\/)?(10\.\d{4,9}\/[^?#\s]+)/i);
    if (pathDoi) candidates.push(pathDoi[1]);
    const queryDoi = search.match(/[?&]doi=([^&#\s]+)/i);
    if (queryDoi) candidates.push(queryDoi[1]);
    const bare = path.match(/(10\.\d{4,9}\/[^?#\s]+)/);
    if (bare) candidates.push(bare[1]);
    for (const candidate of candidates) {
      const normalized = normalizeDoi(candidate);
      if (normalized) return normalized;
    }
    return '';
  };

  out.doi = doiInUrl();

  if (/pubmed\.ncbi\.nlm\.nih\.gov$/i.test(host)) {
    const m = path.match(/\/(\d{5,9})\/?$/) || search.match(/[?&]term=(\d{5,9})\b/);
    if (m) out.pmid = m[1];
  }
  if (/europepmc\.org$/i.test(host)) {
    const med = path.match(/\/article\/MED\/(\d{5,9})/i);
    const pmc = path.match(/\/article\/PMC\/(PMC\d{6,9})/i);
    if (med) out.pmid = med[1];
    if (pmc) out.pmcid = normalizePmcid(pmc[1]);
  }
  if (/ncbi\.nlm\.nih\.gov$/i.test(host)) {
    const pmc = path.match(/\/pmc\/articles\/(PMC\d{6,9})/i);
    if (pmc) out.pmcid = normalizePmcid(pmc[1]);
  }
  if (/arxiv\.org$/i.test(host)) {
    const m = path.match(ARXIV_PATH_RE);
    if (m) out.arxivId = m[1];
  }
  if (/clinicaltrials\.gov$/i.test(host)) {
    const m = path.match(/\/(?:study|ct2\/show|show)\/(NCT\d{8})/i);
    if (m) out.nctId = normalizeNct(m[1]);
  }

  if (!out.pmcid && /\/pmc\/articles\//i.test(path)) {
    const m = path.match(/\/(PMC\d{6,9})/i);
    if (m) out.pmcid = normalizePmcid(m[1]);
  }
  if (!out.nctId) {
    const m = full.match(/NCT\d{8}/i);
    if (m) out.nctId = normalizeNct(m[0]);
  }
  return out;
}

/** Parses citation_* meta tags, Open Graph fallbacks and the canonical link. */
export function extractFromHtml(html = '') {
  const meta = new Map();
  const canonicalLinks = [];
  const source = String(html);

  let m;
  META_TAG_RE.lastIndex = 0;
  while ((m = META_TAG_RE.exec(source))) {
    const tagName = m[1].toLowerCase();
    const attrs = parseAttributes(m[2] || '');
    if (tagName === 'link') {
      const rel = (attrs.rel || '').toLowerCase();
      if ((rel === 'canonical' || rel === 'alternate') && attrs.href) {
        if (rel === 'canonical') canonicalLinks.push(attrs.href);
      }
      continue;
    }
    const key = (attrs.name || attrs.property || attrs.itemprop || '').toLowerCase();
    if (!key) continue;
    const content = attrs.content ?? attrs.value;
    if (content == null || content === '') continue;
    if (!meta.has(key)) meta.set(key, []);
    meta.get(key).push(content);
  }

  const get = (...keys) => {
    for (const key of keys) {
      const values = meta.get(key.toLowerCase());
      if (values && values.length) return values[0];
    }
    return '';
  };
  const getAll = (...keys) => {
    for (const key of keys) {
      const values = meta.get(key.toLowerCase());
      if (values && values.length) return values.slice();
    }
    return [];
  };

  const titleTag = source.match(TITLE_TAG_RE);
  const title = cleanTitle(get('citation_title', 'dc.title', 'og:title', 'twitter:title') || (titleTag ? titleTag[1] : ''));

  let authors = getAll('citation_author', 'citation_authors', 'dc.creator', 'biblio.author');
  if (authors.length === 1 && authors[0].includes(';')) {
    authors = authors[0]
      .split(';')
      .map((a) => a.trim())
      .filter(Boolean);
  }
  authors = authors.map((a) => cleanTitle(a)).filter(Boolean);

  const dateRaw = get(
    'citation_publication_date',
    'citation_date',
    'citation_year',
    'citation_online_date',
    'prism.publicationdate',
    'dc.date',
    'dc.date.issued',
    'article:published_time'
  );
  const yearMatch = String(dateRaw).match(/(19|20)\d{2}/);
  const year = yearMatch ? yearMatch[0] : '';

  return {
    title,
    authors,
    journal: get('citation_journal_title', 'prism.publicationname', 'citation_conference_title', 'dc.source'),
    year,
    volume: get('citation_volume', 'prism.volume'),
    issue: get('citation_issue', 'prism.number'),
    pages: get('citation_pages', 'prism.pagerange'),
    firstPage: get('citation_firstpage', 'prism.startingpage'),
    lastPage: get('citation_lastpage', 'prism.endingpage'),
    doi: normalizeDoi(get('citation_doi', 'dc.identifier', 'prism.doi')),
    pmid: normalizePmid(get('citation_pmid')),
    pmcid: normalizePmcid(get('citation_pmcid', 'citation_pmc')),
    arxivId: (() => {
      const raw = get('citation_arxiv_id', 'arxiv:arxiv_id');
      const mm = String(raw).match(/(\d{4}\.\d{4,5})(?:v\d+)?/);
      return mm ? mm[1] : '';
    })(),
    nctId: normalizeNct(get('citation_nct_id', 'citation_clinicaltrials_id')),
    canonicalUrl: canonicalLinks[0] || get('og:url', 'citation_public_url'),
    description: get('citation_abstract', 'dc.description', 'og:description')
  };
}

/** Last-resort identifier scan over visible text. */
export function extractFromText(text = '') {
  const plain = stripHtml(text);
  const doiMatch = plain.match(/10\.\d{4,9}\/[^\s"'<>]+/);
  const pmidLabeled = plain.match(/PMID[:\s]*(\d{5,9})/i);
  const pmcidLabeled = plain.match(/PMCID[:\s]*(PMC\d{6,9})/i);
  const nctMatch = plain.match(/NCT\d{8}/i);
  return {
    doi: doiMatch ? normalizeDoi(doiMatch[0]) : '',
    pmid: pmidLabeled ? pmidLabeled[1] : '',
    pmcid: pmcidLabeled ? normalizePmcid(pmcidLabeled[1]) : '',
    nctId: nctMatch ? normalizeNct(nctMatch[0]) : ''
  };
}

const has = (value) => value !== undefined && value !== null && String(value).trim() !== '';

/**
 * Merges all extraction strategies (meta tags > URL > page text).
 * @param {{url?: string, html?: string, title?: string}} input
 */
export function extractIdentifiers({ url = '', html = '', title = '' } = {}) {
  const fromMeta = html ? extractFromHtml(html) : {};
  const fromUrl = extractFromUrl(url);
  const fromText = html ? extractFromText(stripHtml(html).slice(0, 200000)) : {};

  const pick = (...values) => {
    for (const value of values) if (has(value)) return String(value).trim();
    return '';
  };

  const doi = pick(fromMeta.doi, fromUrl.doi, fromText.doi);
  const pmid = pick(fromMeta.pmid, fromUrl.pmid, fromText.pmid);
  const pmcid = pick(fromMeta.pmcid, fromUrl.pmcid, fromText.pmcid);
  const arxivId = pick(fromMeta.arxivId, fromUrl.arxivId);
  const nctId = pick(fromMeta.nctId, fromUrl.nctId, fromText.nctId);

  const source = fromUrl.source && fromUrl.source.id !== 'web' ? fromUrl.source : detectSource(fromMeta.canonicalUrl || url);
  const pageTitle = cleanTitle(title);
  // A tab title alone is not a paper: ignore it on generic pages (new tab,
  // search results, social feeds) unless an identifier or journal is present.
  const titleIsPlausible =
    Boolean(fromMeta.title || doi || pmid || pmcid || arxivId || nctId || fromMeta.journal) || source.id !== 'web';
  const finalTitle = pick(fromMeta.title, titleIsPlausible ? pageTitle : '');

  let canonicalUrl = pick(fromMeta.canonicalUrl, url);
  if (canonicalUrl) {
    try {
      canonicalUrl = new URL(canonicalUrl, url || undefined).href;
    } catch {
      /* keep the raw value */
    }
  }

  return {
    title: finalTitle,
    authors: fromMeta.authors || [],
    journal: fromMeta.journal || '',
    year: fromMeta.year || '',
    volume: fromMeta.volume || '',
    issue: fromMeta.issue || '',
    pages: fromMeta.pages || '',
    firstPage: fromMeta.firstPage || '',
    lastPage: fromMeta.lastPage || '',
    doi,
    pmid,
    pmcid,
    arxivId,
    nctId,
    canonicalUrl,
    source,
    isArticle: Boolean(doi || pmid || pmcid || arxivId || nctId || (fromMeta.journal && finalTitle))
  };
}
