/**
 * Jikeyan Scholar — citation formatters.
 *
 * Formats a normalized paper record into Vancouver, APA 7, GB/T 7714-2015,
 * BibTeX and RIS. Pure functions, zero dependencies, no network access.
 */

export const CITATION_STYLES = [
  { id: 'vancouver', label: 'Vancouver' },
  { id: 'apa', label: 'APA 7' },
  { id: 'gbt7714', label: 'GB/T 7714' },
  { id: 'bibtex', label: 'BibTeX' },
  { id: 'ris', label: 'RIS' }
];

const STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'and', 'to', 'with', 'at', 'by', 'from']);

/** Splits an author string into family / given parts. Handles "Smith, John A." and "John A. Smith". */
export function parseAuthor(name = '') {
  const cleaned = String(name).replace(/\s+/g, ' ').trim();
  if (!cleaned) return { family: '', given: '' };
  if (cleaned.includes(',')) {
    const [family, ...rest] = cleaned.split(',');
    return { family: family.trim(), given: rest.join(',').trim() };
  }
  const parts = cleaned.split(' ');
  if (parts.length === 1) return { family: parts[0], given: '' };
  // PubMed meta tags use "Polack FP" (surname first, initials last).
  const last = parts[parts.length - 1];
  if (/^[A-Z]{1,4}$/.test(last)) {
    return { family: parts[0], given: parts.slice(1).join(' ') };
  }
  return { family: last, given: parts.slice(0, -1).join(' ') };
}

function initialsOf(given = '') {
  const compressed = given.trim();
  // PubMed-style meta tags store initials only, e.g. "Polack FP".
  const parts = /^[A-Z]{2,4}$/.test(compressed) ? compressed.split('') : compressed.split(/[\s.,-]+/);
  return parts
    .map((part) => part.replace(/[^A-Za-zÀ-ÿ]/g, ''))
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase());
}

function vancouverAuthor(name) {
  const { family, given } = parseAuthor(name);
  if (!family) return '';
  const initials = initialsOf(given).join('');
  return initials ? `${family} ${initials}` : family;
}

function apaAuthor(name) {
  const { family, given } = parseAuthor(name);
  if (!family) return '';
  const initials = initialsOf(given)
    .map((letter) => `${letter}.`)
    .join(' ');
  return initials ? `${family}, ${initials}` : family;
}

function gbtAuthor(name) {
  const { family, given } = parseAuthor(name);
  if (!family) return '';
  const initials = initialsOf(given).join(' ');
  return initials ? `${family.toUpperCase()} ${initials}` : family.toUpperCase();
}

export function pagesOf(meta = {}) {
  const explicit = meta.pages ? String(meta.pages).replace(/[–—]/g, '-') : '';
  if (explicit.includes('-')) return explicit;
  if (meta.firstPage && meta.lastPage) return `${meta.firstPage}-${meta.lastPage}`;
  return explicit || meta.firstPage || '';
}

function doiUrl(meta) {
  return meta.doi ? `https://doi.org/${meta.doi}` : meta.canonicalUrl || meta.url || '';
}

function safeTitle(meta) {
  return String(meta.title || '').replace(/\s+/g, ' ').trim();
}

function vancouver(meta) {
  const authors = (meta.authors || []).map(vancouverAuthor).filter(Boolean);
  const authorText =
    authors.length === 0 ? '' : `${authors.length > 6 ? authors.slice(0, 6).join(', ') + ', et al.' : authors.join(', ')}.`;
  const parts = [];
  if (authorText) parts.push(authorText);
  const title = safeTitle(meta);
  if (title) parts.push(`${title}.`);
  if (meta.journal) parts.push(`${meta.journal}.`);

  let locator = '';
  if (meta.year) locator += meta.year;
  const volumeIssue = meta.volume ? `${meta.volume}${meta.issue ? `(${meta.issue})` : ''}` : '';
  if (volumeIssue) locator += `${locator ? ';' : ''}${volumeIssue}`;
  const pages = pagesOf(meta);
  if (pages) locator += `:${pages}`;
  if (locator) parts.push(`${locator}.`);

  if (meta.doi) parts.push(`doi:${meta.doi}`);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function apa(meta) {
  const authors = (meta.authors || []).map(apaAuthor).filter(Boolean);
  let authorText = '';
  if (authors.length === 1) authorText = authors[0];
  else if (authors.length === 2) authorText = `${authors[0]}, & ${authors[1]}`;
  else if (authors.length > 2) {
    authorText =
      authors.length > 20
        ? `${authors.slice(0, 19).join(', ')}, ... ${authors[authors.length - 1]}`
        : `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`;
  }
  const year = meta.year || 'n.d.';
  let text = authorText ? `${authorText} (${year}).` : `(${year}).`;
  const title = safeTitle(meta);
  if (title) text += ` ${title}.`;
  if (meta.journal) {
    text += ` ${meta.journal}`;
    if (meta.volume) text += `, ${meta.volume}`;
    if (meta.issue) text += `(${meta.issue})`;
    const pages = pagesOf(meta);
    if (pages) text += `, ${pages}`;
    text += '.';
  }
  const link = doiUrl(meta);
  if (link) text += ` ${link}`;
  return text.replace(/\s+/g, ' ').trim();
}

function gbt7714(meta) {
  const authors = (meta.authors || []).map(gbtAuthor).filter(Boolean);
  let authorText = '';
  if (authors.length === 1) authorText = authors[0];
  else if (authors.length === 2) authorText = `${authors[0]}, ${authors[1]}`;
  else if (authors.length === 3) authorText = authors.join(', ');
  else if (authors.length > 3) authorText = `${authors.slice(0, 3).join(', ')}, et al`;

  const segments = [];
  if (authorText) segments.push(`${authorText}.`);
  const title = safeTitle(meta);
  if (title) segments.push(`${title}[J].`);
  if (meta.journal) {
    let journalPart = meta.journal;
    if (meta.year) journalPart += `, ${meta.year}`;
    if (meta.volume) journalPart += `, ${meta.volume}`;
    if (meta.issue) journalPart += `(${meta.issue})`;
    const pages = pagesOf(meta);
    if (pages) journalPart += `: ${pages}`;
    segments.push(`${journalPart}.`);
  } else if (meta.year) {
    segments.push(`${meta.year}.`);
  }
  if (meta.doi) segments.push(`DOI: ${meta.doi}.`);
  return segments.join(' ').replace(/\s+/g, ' ').trim();
}

function bibtexEscape(value) {
  const BACKSLASH = '\u0000';
  return String(value)
    .replace(/\\/g, BACKSLASH)
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/\u0000/g, '\\textbackslash{}');
}

function citeKey(meta) {
  const first = (meta.authors || [])[0] || '';
  const family = parseAuthor(first).family.toLowerCase().replace(/[^a-z0-9]/g, '') || 'paper';
  const year = String(meta.year || 'nd');
  const word =
    safeTitle(meta)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .find((w) => w && !STOP_WORDS.has(w)) || 'study';
  return `${family}${year}${word}`;
}

function bibtex(meta) {
  const authors = (meta.authors || []).map((name) => {
    const { family, given } = parseAuthor(name);
    if (!given) return family;
    const initials = /^[A-Z]{1,4}$/.test(given) ? given.split('').map((letter) => `${letter}.`).join(' ') : given;
    return `${family}, ${initials}`;
  });
  const fields = [];
  if (authors.length) fields.push(['author', authors.join(' and ')]);
  if (meta.title) fields.push(['title', safeTitle(meta)]);
  if (meta.journal) fields.push(['journal', meta.journal]);
  if (meta.year) fields.push(['year', meta.year]);
  if (meta.volume) fields.push(['volume', meta.volume]);
  if (meta.issue) fields.push(['number', meta.issue]);
  const pages = pagesOf(meta).replace(/-/g, '--');
  if (pages) fields.push(['pages', pages]);
  if (meta.doi) fields.push(['doi', meta.doi]);
  const url = meta.canonicalUrl || (meta.doi ? `https://doi.org/${meta.doi}` : '');
  if (url) fields.push(['url', url]);
  const width = fields.reduce((max, [key]) => Math.max(max, key.length), 0);
  const body = fields.map(([key, value]) => `  ${key.padEnd(width)} = {${bibtexEscape(value)}}`).join(',\n');
  return `@article{${citeKey(meta)},\n${body}\n}`;
}

function ris(meta) {
  const lines = ['TY  - JOUR'];
  for (const name of meta.authors || []) {
    const { family, given } = parseAuthor(name);
    const formatted = given ? `${family}, ${given}` : family;
    if (formatted) lines.push(`AU  - ${formatted}`);
  }
  if (meta.title) lines.push(`TI  - ${safeTitle(meta)}`);
  if (meta.journal) lines.push(`JO  - ${meta.journal}`);
  if (meta.year) lines.push(`PY  - ${meta.year}`);
  if (meta.volume) lines.push(`VL  - ${meta.volume}`);
  if (meta.issue) lines.push(`IS  - ${meta.issue}`);
  const pages = pagesOf(meta);
  if (pages) {
    const [start, end] = pages.split('-');
    lines.push(`SP  - ${start}`);
    if (end) lines.push(`EP  - ${end}`);
  }
  if (meta.doi) lines.push(`DO  - ${meta.doi}`);
  const url = meta.canonicalUrl || (meta.doi ? `https://doi.org/${meta.doi}` : '');
  if (url) lines.push(`UR  - ${url}`);
  lines.push('ER  - ');
  return lines.join('\n');
}

/** Formats a record in one of the five supported citation styles. */
export function formatCitation(meta = {}, style = 'vancouver') {
  switch (style) {
    case 'apa':
      return apa(meta);
    case 'gbt7714':
      return gbt7714(meta);
    case 'bibtex':
      return bibtex(meta);
    case 'ris':
      return ris(meta);
    case 'vancouver':
    default:
      return vancouver(meta);
  }
}
