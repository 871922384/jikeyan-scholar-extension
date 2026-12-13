/**
 * Jikeyan Scholar — legal open-access lookup.
 *
 * Talks only to public, CORS-enabled scholarly APIs (Europe PMC, Crossref,
 * OpenAlex, Unpaywall). No scraping, no proxying, no paywall circumvention:
 * returned only when the publisher or repository marks them as free/open.
 */

const TIMEOUT_MS = 9000;

export const API_ORIGINS = [
  'https://www.ebi.ac.uk/*',
  'https://api.crossref.org/*',
  'https://api.openalex.org/*',
  'https://api.unpaywall.org/*'
];

async function fetchJson(url, { timeout = TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      redirect: 'follow'
    });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const clean = (value) => (value === undefined || value === null ? '' : String(value).trim());

export function normalizeLicense(raw = '') {
  const value = clean(raw).toLowerCase();
  if (!value) return '';
  if (/^cc0/.test(value)) return 'CC0';
  if (/^cc[-_ ]?by[-_ ]?nc[-_ ]?nd/.test(value)) return 'CC BY-NC-ND';
  if (/^cc[-_ ]?by[-_ ]?nc[-_ ]?sa/.test(value)) return 'CC BY-NC-SA';
  if (/^cc[-_ ]?by[-_ ]?nc/.test(value)) return 'CC BY-NC';
  if (/^cc[-_ ]?by[-_ ]?sa/.test(value)) return 'CC BY-SA';
  if (/^cc[-_ ]?by/.test(value)) return 'CC BY';
  if (/^public[-_ ]?domain/.test(value)) return 'Public Domain';
  if (/^other[-_ ]?oa/.test(value)) return 'Open Access';
  if (/^implied[-_ ]?oa/.test(value)) return 'Free to read';
  if (/^publisher[-_ ]?specific/.test(value)) return 'Publisher OA';
  return clean(raw);
}

function pushResult(list, result) {
  if (!result || !result.url) return;
  const url = clean(result.url);
  if (!/^https?:\/\//i.test(url)) return;
  const key = url.replace(/[#?].*$/, '').replace(/\/+$/, '').toLowerCase();
  if (list.some((entry) => entry.key === key)) return;
  list.push({ ...result, url, key });
}

function europePmcResult(record) {
  const results = [];
  if (!record) return results;
  const pmcid = clean(record.pmcid);
  const isOpen = clean(record.isOpenAccess).toUpperCase() === 'Y';

  if (pmcid && isOpen) {
    pushResult(results, {
      source: 'Europe PMC',
      kind: 'pdf',
      url: `https://europepmc.org/articles/${pmcid}?pdf=render`,
      license: 'Open Access',
      labelKey: 'epmcPdf',
      label: 'Europe PMC PDF'
    });
    pushResult(results, {
      source: 'PubMed Central',
      kind: 'html',
      url: `https://www.ncbi.nlm.nih.gov/pmc/articles/${pmcid}/`,
      license: 'Open Access',
      labelKey: 'pmcFull',
      label: 'PMC full text'
    });
  }

  const fullText = record.fullTextUrlList?.fullTextUrl;
  if (Array.isArray(fullText)) {
    for (const entry of fullText) {
      const availability = clean(entry.availability).toLowerCase();
      const isFree = availability.includes('open') || availability.includes('free');
      if (!isFree) continue;
      const style = clean(entry.documentStyle).toLowerCase();
      pushResult(results, {
        source: clean(entry.site) || 'Europe PMC',
        kind: style === 'pdf' ? 'pdf' : 'html',
        url: entry.url,
        license: normalizeLicense(entry.license) || 'Open Access',
        labelKey: style === 'pdf' ? 'pdf' : 'fullText',
        label: style === 'pdf' ? 'PDF' : 'Full text'
      });
    }
  }
  return results;
}

export async function europePmcLookup(meta = {}) {
  const query = meta.doi
    ? `DOI:"${meta.doi}"`
    : meta.pmid
      ? `EXT_ID:${meta.pmid}`
      : meta.title
        ? `TITLE:"${String(meta.title).replace(/"/g, ' ')}"`
        : '';
  if (!query) return { record: null, results: [] };

  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(
    query
  )}&format=json&resultType=core&pageSize=1`;
  const data = await fetchJson(url);
  const record = data?.resultList?.result?.[0] || null;
  return { record, results: europePmcResult(record) };
}

export async function openAlexLookup(meta = {}, apiKey = '') {
  if (!meta.doi) return [];
  const url = `https://api.openalex.org/works/doi:${encodeURIComponent(meta.doi)}${
    apiKey ? `?api_key=${encodeURIComponent(apiKey)}` : ''
  }`;
  const work = await fetchJson(url);
  const results = [];

  const best = work.best_oa_location;
  if (best) {
    if (best.pdf_url) {
      pushResult(results, {
        source: 'OpenAlex',
        kind: 'pdf',
        url: best.pdf_url,
        license: normalizeLicense(best.license) || 'Open Access',
        labelKey: 'pdfBest',
        label: 'PDF · best OA location'
      });
    }
    if (best.landing_page_url) {
      pushResult(results, {
        source: 'OpenAlex',
        kind: 'html',
        url: best.landing_page_url,
        license: normalizeLicense(best.license) || 'Open Access',
        labelKey: 'landing',
        label: 'Landing page'
      });
    }
  }
  const oaUrl = work.open_access?.oa_url;
  if (oaUrl) {
    pushResult(results, {
      source: 'OpenAlex',
      kind: 'html',
      url: oaUrl,
      license: normalizeLicense(best?.license || work.open_access?.oa_status) || 'Open Access',
      labelKey: 'oaCopy',
      label: 'Open access copy'
    });
  }
  if (Array.isArray(work.locations)) {
    for (const location of work.locations) {
      if (!location.is_oa) continue;
      if (location.pdf_url) {
        pushResult(results, {
          source: 'OpenAlex',
          kind: 'pdf',
          url: location.pdf_url,
          license: normalizeLicense(location.license) || 'Open Access',
          labelKey: 'pdfOa',
          label: 'OA PDF'
        });
      }
    }
  }
  return results;
}

export async function unpaywallLookup(meta = {}, email = '') {
  if (!meta.doi || !email) return [];
  const url = `https://api.unpaywall.org/v2/${encodeURIComponent(meta.doi)}?email=${encodeURIComponent(email)}`;
  const data = await fetchJson(url);
  const results = [];
  const locations = [data.best_oa_location, ...(Array.isArray(data.oa_locations) ? data.oa_locations : [])].filter(
    (location) => location && location.url
  );
  for (const location of locations) {
    const license = normalizeLicense(location.license) || 'Open Access';
    if (location.url_for_pdf) {
      pushResult(results, {
        source: 'Unpaywall',
        kind: 'pdf',
        url: location.url_for_pdf,
        license,
        labelKey: location.version === 'publishedVersion' ? 'publishedPdf' : 'acceptedPdf',
        label: location.version === 'publishedVersion' ? 'PDF · published version' : 'PDF · accepted version'
      });
    }
    pushResult(results, {
      source: 'Unpaywall',
      kind: 'html',
      url: location.url,
      license,
      labelKey: location.host_type === 'repository' ? 'repository' : 'publisher',
      label: location.host_type === 'repository' ? 'Repository copy' : 'Publisher page'
    });
  }
  return results;
}

export async function crossrefLookup(doi = '') {
  if (!doi) return null;
  const data = await fetchJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  const work = data?.message;
  if (!work) return null;
  const authors = Array.isArray(work.author)
    ? work.author
        .filter((person) => person && (person.family || person.given || person.name))
        .map((person) => {
          if (person.name) return person.name;
          return [person.given, person.family].filter(Boolean).join(' ');
        })
    : [];
  const yearParts = work.issued?.['date-parts']?.[0];
  const year = Array.isArray(yearParts) && yearParts[0] ? String(yearParts[0]) : '';
  return {
    title: Array.isArray(work.title) ? clean(work.title[0]) : clean(work.title),
    authors,
    journal: Array.isArray(work['container-title']) ? clean(work['container-title'][0]) : clean(work['container-title']),
    year,
    volume: clean(work.volume),
    issue: clean(work.issue),
    pages: clean(work.page),
    doi: clean(work.DOI) || doi,
    canonicalUrl: clean(work.URL)
  };
}

/**
 * Runs every available OA provider and returns deduplicated, label-sorted links.
 * Individual provider failures are reported but never fail the whole lookup.
 */
export async function lookupOpenAccess(meta = {}, { unpaywallEmail = '', openalexKey = '' } = {}) {
  const results = [];
  const providers = [];
  const errors = [];
  let epmcRecord = null;

  const tasks = [];
  if (meta.doi || meta.pmid || meta.title) {
    tasks.push(
      europePmcLookup(meta)
        .then(({ results: found, record }) => {
          if (record) epmcRecord = record;
          if (found.length) providers.push('Europe PMC');
          found.forEach((entry) => pushResult(results, entry));
          return record;
        })
        .catch((error) => errors.push(`Europe PMC: ${error.message}`))
    );
  }
  if (meta.doi) {
    tasks.push(
      openAlexLookup(meta, openalexKey)
        .then((found) => {
          if (found.length) providers.push('OpenAlex');
          found.forEach((entry) => pushResult(results, entry));
        })
        .catch((error) => errors.push(`OpenAlex: ${error.message}`))
    );
    if (unpaywallEmail) {
      tasks.push(
        unpaywallLookup(meta, unpaywallEmail)
          .then((found) => {
            if (found.length) providers.push('Unpaywall');
            found.forEach((entry) => pushResult(results, entry));
          })
          .catch((error) => errors.push(`Unpaywall: ${error.message}`))
      );
    }
  }

  await Promise.all(tasks);
  results.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'pdf' ? -1 : 1));

  return {
    results,
    providers: [...new Set(providers)],
    errors,
    pmcRecord: epmcRecord
  };
}
