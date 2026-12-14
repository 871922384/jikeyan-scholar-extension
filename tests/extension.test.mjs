import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  cleanTitle,
  detectSource,
  extractFromHtml,
  extractFromText,
  extractFromUrl,
  extractIdentifiers,
  normalizeDoi
} from '../src/lib/extractor.js';
import { CITATION_STYLES, formatCitation, pagesOf, parseAuthor } from '../src/lib/citation.js';
import {
  buildReadingCardUrl,
  buildToolsUrl,
  buildWorkbenchUrl,
  CLINICAL_TOOLS,
  JIYUE_INFO_URL,
  MCP_RESEARCH_ACTIONS,
  researchActionUrl
} from '../src/lib/links.js';
import { normalizeLicense } from '../src/lib/api.js';
import { buildAll, createZip, readZipEntries } from '../scripts/build-zips.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const PUBMED_HTML = `<!doctype html>
<html><head>
<title>Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine - PubMed</title>
<meta name="citation_title" content="Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine">
<meta name="citation_author" content="Polack FP">
<meta name="citation_author" content="Thomas SJ">
<meta name="citation_author" content="Kitchin N">
<meta name="citation_journal_title" content="The New England journal of medicine">
<meta name="citation_publication_date" content="2020 Dec 31">
<meta name="citation_volume" content="383">
<meta name="citation_issue" content="27">
<meta name="citation_firstpage" content="2603">
<meta name="citation_lastpage" content="2615">
<meta name="citation_doi" content="10.1056/NEJMoa2034577">
<meta name="citation_pmid" content="33301246">
</head><body><p>Abstract</p></body></html>`;

const PMC_HTML = `<!doctype html>
<html><head>
<meta name="citation_title" content="Global prevalence of vitamin D deficiency">
<meta name="citation_pmid" content="33301246">
<meta name="citation_doi" content="10.1016/j.jnut.2020.108521">
<meta name="citation_journal_title" content="The Journal of Nutrition">
<meta name="citation_publication_date" content="2020/11/01">
</head><body><p>PMCID: PMC7754939</p></body></html>`;

const NEJM_HTML = `<!doctype html>
<html><head>
<meta name="dc.identifier" content="doi:10.1056/NEJMoa2034577">
<meta name="citation_title" content="Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine">
<meta name="citation_journal_title" content="New England Journal of Medicine">
<meta name="citation_date" content="2021/02/04">
</head></html>`;

const NATURE_HTML = `<!doctype html>
<html><head>
<meta name='citation_title' content='Highly accurate protein structure prediction with AlphaFold'>
<meta name='citation_author' content='Jumper J'>
<meta name='citation_author' content='Evans R'>
<meta name='citation_journal_title' content='Nature'>
<meta name='citation_publication_date' content='2021/08/01'>
<meta name='citation_volume' content='596'>
<meta name='citation_firstpage' content='583'>
<meta name='citation_lastpage' content='589'>
<meta name='citation_doi' content='10.1038/s41586-021-03819-2'>
<link rel='canonical' href='https://www.nature.com/articles/s41586-021-03819-2'>
</head></html>`;

const ARXIV_HTML = `<!doctype html>
<html><head>
<title>[2101.00001] A sample preprint on protein folding</title>
<meta name="citation_title" content="A sample preprint on protein folding">
<meta name="citation_arxiv_id" content="2101.00001">
<meta name="citation_date" content="2021/01/01">
</head></html>`;

const TRIALS_HTML = `<!doctype html>
<html><head>
<meta property="og:title" content="A Phase 3 Study of an Investigational Vaccine">
<meta property="og:url" content="https://clinicaltrials.gov/study/NCT04368728">
</head><body></body></html>`;

const META = {
  title: 'Trial of Things',
  authors: ['Smith JA', 'Doe J'],
  journal: 'Journal of Tests',
  year: '2023',
  volume: '12',
  issue: '3',
  pages: '45-67',
  doi: '10.1000/jt.2023.001',
  canonicalUrl: 'https://example.org/article'
};

/* ------------------------------------------------------------- extraction */

test('extract: PubMed HTML yields DOI, PMID, title, journal and year', () => {
  const meta = extractIdentifiers({ url: 'https://pubmed.ncbi.nlm.nih.gov/33301246/', html: PUBMED_HTML, title: 'ignored' });
  assert.equal(meta.doi, '10.1056/NEJMoa2034577');
  assert.equal(meta.pmid, '33301246');
  assert.equal(meta.title, 'Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine');
  assert.equal(meta.journal, 'The New England journal of medicine');
  assert.equal(meta.year, '2020');
  assert.equal(meta.volume, '383');
  assert.equal(meta.issue, '27');
  assert.equal(meta.authors.length, 3);
  assert.equal(meta.source.label, 'PubMed');
  assert.equal(meta.isArticle, true);
});

test('extract: PMC HTML resolves PMCID from the URL and mirrors PMID', () => {
  const meta = extractIdentifiers({
    url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7754939/',
    html: PMC_HTML
  });
  assert.equal(meta.pmcid, 'PMC7754939');
  assert.equal(meta.pmid, '33301246');
  assert.equal(meta.source.label, 'PubMed Central');
  assert.equal(meta.doi, '10.1016/j.jnut.2020.108521');
});

test('extract: NEJM dc.identifier DOI prefix is normalised', () => {
  const meta = extractIdentifiers({ url: 'https://www.nejm.org/doi/full/10.1056/NEJMoa2034577', html: NEJM_HTML });
  assert.equal(meta.doi, '10.1056/NEJMoa2034577');
  assert.equal(meta.year, '2021');
  assert.equal(meta.source.label, 'NEJM');
});

test('extract: Nature canonical link and single-quoted meta tags', () => {
  const meta = extractIdentifiers({ url: 'https://www.nature.com/articles/s41586-021-03819-2', html: NATURE_HTML });
  assert.equal(meta.title, 'Highly accurate protein structure prediction with AlphaFold');
  assert.equal(meta.journal, 'Nature');
  assert.equal(meta.volume, '596');
  assert.equal(meta.firstPage, '583');
  assert.equal(meta.lastPage, '589');
  assert.equal(meta.canonicalUrl, 'https://www.nature.com/articles/s41586-021-03819-2');
  assert.equal(meta.authors[0], 'Jumper J');
});

test('extract: arXiv HTML exposes the arXiv identifier', () => {
  const meta = extractIdentifiers({ url: 'https://arxiv.org/abs/2101.00001', html: ARXIV_HTML });
  assert.equal(meta.arxivId, '2101.00001');
  assert.equal(meta.title, 'A sample preprint on protein folding');
  assert.equal(meta.year, '2021');
  assert.equal(meta.source.label, 'arXiv');
});

test('extract: ClinicalTrials.gov URL exposes the NCT ID', () => {
  const meta = extractIdentifiers({ url: 'https://clinicaltrials.gov/study/NCT04368728', html: TRIALS_HTML });
  assert.equal(meta.nctId, 'NCT04368728');
  assert.equal(meta.title, 'A Phase 3 Study of an Investigational Vaccine');
  assert.equal(meta.source.label, 'ClinicalTrials.gov');
  assert.equal(meta.isArticle, true);
});

test('extract: DOI embedded in bioRxiv and doi.org URLs', () => {
  const biorxiv = extractIdentifiers({ url: 'https://www.biorxiv.org/content/10.1101/2020.01.01.892463v1.full' });
  assert.match(biorxiv.doi, /^10\.1101\//);
  const doiOrg = extractFromUrl('https://doi.org/10.1056%2FNEJMoa2034577');
  assert.equal(doiOrg.doi, '10.1056/NEJMoa2034577');
});

test('extract: page-text fallback finds DOI and labelled PMID', () => {
  const html = `<html><body><p>Full text. doi:10.1016/S0140-6736(20)30183-5.<br>PMID: 32007143</p></body></html>`;
  const meta = extractIdentifiers({ url: 'https://example.org/article', html });
  assert.equal(meta.doi, '10.1016/S0140-6736(20)30183-5');
  assert.equal(meta.pmid, '32007143');
});

test('extract: normalises DOIs and strips trailing punctuation', () => {
  assert.equal(normalizeDoi('doi:10.1000/ABC.123.'), '10.1000/ABC.123');
  assert.equal(normalizeDoi('https://doi.org/10.5555/xyz'), '10.5555/xyz');
  assert.equal(normalizeDoi('not-a-doi'), '');
  assert.equal(normalizeDoi('10.1000/abc)'), '10.1000/abc');
});

test('extract: detects the source for major academic hosts', () => {
  const cases = [
    ['https://pubmed.ncbi.nlm.nih.gov/1/', 'pubmed'],
    ['https://europepmc.org/article/MED/1', 'europepmc'],
    ['https://www.ncbi.nlm.nih.gov/pmc/articles/PMC1/', 'pmc'],
    ['https://doi.org/10.1/x', 'doi'],
    ['https://www.nejm.org/doi/full/10.1/x', 'nejm'],
    ['https://www.thelancet.com/journals/lancet/article/x', 'lancet'],
    ['https://jamanetwork.com/journals/jama/fullarticle/1', 'jama'],
    ['https://www.bmj.com/content/1', 'bmj'],
    ['https://arxiv.org/abs/2101.00001', 'arxiv'],
    ['https://clinicaltrials.gov/study/NCT00000001', 'clinicaltrials']
  ];
  for (const [url, id] of cases) assert.equal(detectSource(url).id, id, url);
});

test('extract: ignores generic tab titles but keeps academic page titles', () => {
  const blank = extractIdentifiers({ url: 'chrome://newtab/', title: 'New Tab' });
  assert.equal(blank.title, '');
  assert.equal(blank.isArticle, false);

  const blog = extractIdentifiers({ url: 'https://example.org/blog/post', title: 'My Blog Post' });
  assert.equal(blog.title, '');

  const nature = extractIdentifiers({ url: 'https://www.nature.com/articles/s41586-021-03819-2', title: 'A paper | Nature' });
  assert.equal(nature.title, 'A paper');

  const pubmed = extractIdentifiers({ url: 'https://pubmed.ncbi.nlm.nih.gov/33301246/', title: 'A paper - PubMed' });
  assert.equal(pubmed.title, 'A paper');
  assert.equal(pubmed.pmid, '33301246');
});

test('extract: cleans publisher suffixes from titles', () => {
  assert.equal(cleanTitle('A paper - PubMed'), 'A paper');
  assert.equal(cleanTitle('A paper | Nature'), 'A paper');
  assert.equal(cleanTitle('A paper - Europe PMC'), 'A paper');
});

test('extract: year is taken from citation_publication_date', () => {
  const meta = extractFromHtml('<meta name="citation_publication_date" content="2024/03/15">');
  assert.equal(meta.year, '2024');
});

test('extract: resolves relative canonical links against the tab URL', () => {
  const meta = extractIdentifiers({
    url: 'https://example.org/journal/article?id=7',
    html: '<link rel="canonical" href="/article/7">'
  });
  assert.equal(meta.canonicalUrl, 'https://example.org/article/7');
});

test('extract: handles unquoted meta attributes and HTML entities', () => {
  const meta = extractFromHtml(`<meta name=citation_title content="Fish &amp; Chips: A Study">`);
  assert.equal(meta.title, 'Fish & Chips: A Study');
});

/* --------------------------------------------------------------- citation */

test('citation: parseAuthor handles comma and PubMed-style names', () => {
  assert.deepEqual(parseAuthor('Smith, John A.'), { family: 'Smith', given: 'John A.' });
  assert.deepEqual(parseAuthor('John A Smith'), { family: 'Smith', given: 'John A' });
  assert.deepEqual(parseAuthor('Polack FP'), { family: 'Polack', given: 'FP' });
});

test('citation: exposes exactly five supported styles', () => {
  assert.deepEqual(
    CITATION_STYLES.map((style) => style.id),
    ['vancouver', 'apa', 'gbt7714', 'bibtex', 'ris']
  );
});

test('citation: Vancouver output', () => {
  assert.equal(
    formatCitation(META, 'vancouver'),
    'Smith JA, Doe J. Trial of Things. Journal of Tests. 2023;12(3):45-67. doi:10.1000/jt.2023.001'
  );
});

test('citation: APA 7 output', () => {
  assert.equal(
    formatCitation(META, 'apa'),
    'Smith, J. A., & Doe, J. (2023). Trial of Things. Journal of Tests, 12(3), 45-67. https://doi.org/10.1000/jt.2023.001'
  );
});

test('citation: GB/T 7714 output', () => {
  assert.equal(
    formatCitation(META, 'gbt7714'),
    'SMITH J A, DOE J. Trial of Things[J]. Journal of Tests, 2023, 12(3): 45-67. DOI: 10.1000/jt.2023.001.'
  );
});

test('citation: BibTeX output is valid and escapes special characters', () => {
  const out = formatCitation({ ...META, title: 'Cost & Effect_study' }, 'bibtex');
  assert.match(out, /^@article\{smith2023cost,/);
  assert.match(out, /title\s+= \{Cost \\& Effect\\_study\}/);
  assert.match(out, /pages\s+= \{45--67\}/);
  assert.match(out, /doi\s+= \{10\.1000\/jt\.2023\.001\}/);
  assert.ok(out.trim().endsWith('}'));
});

test('citation: RIS output has the required tags', () => {
  const out = formatCitation(META, 'ris');
  const lines = out.split('\n');
  assert.equal(lines[0], 'TY  - JOUR');
  assert.ok(lines.includes('AU  - Smith, JA'));
  assert.ok(lines.includes('TI  - Trial of Things'));
  assert.ok(lines.includes('JO  - Journal of Tests'));
  assert.ok(lines.includes('PY  - 2023'));
  assert.ok(lines.includes('VL  - 12'));
  assert.ok(lines.includes('IS  - 3'));
  assert.ok(lines.includes('SP  - 45'));
  assert.ok(lines.includes('EP  - 67'));
  assert.ok(lines.includes('DO  - 10.1000/jt.2023.001'));
  assert.equal(lines[lines.length - 1], 'ER  - ');
});

test('citation: never emits undefined or null for sparse metadata', () => {
  const sparse = { doi: '10.1/x' };
  for (const style of CITATION_STYLES) {
    const out = formatCitation(sparse, style.id);
    assert.ok(!/undefined|null/.test(out), `${style.id}: ${out}`);
  }
});

test('citation: GB/T lists exactly three authors without et al', () => {
  const out = formatCitation({ ...META, authors: ['Smith JA', 'Doe J', 'Roe R'] }, 'gbt7714');
  assert.ok(out.startsWith('SMITH J A, DOE J, ROE R.'));
  assert.ok(!out.includes('et al'));
});

test('citation: pagesOf falls back to first/last page', () => {
  assert.equal(pagesOf({ firstPage: '10', lastPage: '19' }), '10-19');
  assert.equal(pagesOf({ pages: '10–19' }), '10-19');
  assert.equal(pagesOf({}), '');
});

/* ------------------------------------------------------------------ links */

test('links: builds an English workbench deep link', () => {
  const url = buildWorkbenchUrl(META, 'en');
  assert.equal(
    url,
    'https://global.jikeyan.cn/en/workbench/?save_doi=10.1000%2Fjt.2023.001&save_title=Trial%20of%20Things&save_year=2023&save_journal=Journal%20of%20Tests&save_url=https%3A%2F%2Fexample.org%2Farticle'
  );
});

test('links: builds a Chinese workbench deep link without a locale prefix', () => {
  const url = buildWorkbenchUrl(META, 'zh');
  assert.ok(url.startsWith('https://global.jikeyan.cn/workbench/?'));
  assert.ok(url.includes('save_title=Trial%20of%20Things'));
});

test('links: encodes ampersands and omits empty fields', () => {
  const url = buildWorkbenchUrl({ title: 'A & B', doi: '', year: '', journal: '', url: '' }, 'en');
  assert.equal(url, 'https://global.jikeyan.cn/en/workbench/?save_title=A%20%26%20B');
});

test('links: exposes eight clinical tools with locale-aware URLs', () => {
  assert.equal(CLINICAL_TOOLS.length, 8);
  assert.equal(buildToolsUrl('rob-2', 'en'), 'https://global.jikeyan.cn/en/tools/rob-2/');
  assert.equal(buildToolsUrl('rob-2', 'zh'), 'https://global.jikeyan.cn/tools/rob-2/');
  assert.equal(buildToolsUrl('', 'en'), 'https://global.jikeyan.cn/en/tools/');
  assert.ok(CLINICAL_TOOLS.every((tool) => tool.id && tool.en && tool.zh));
});

test('links: builds an English reading-card URL with clean fields', () => {
  const url = buildReadingCardUrl(META, 'en');
  assert.equal(
    url,
    'https://global.jikeyan.cn/en/tools/paper-reading-card/?doi=10.1000%2Fjt.2023.001&title=Trial%20of%20Things&journal=Journal%20of%20Tests&year=2023&url=https%3A%2F%2Fexample.org%2Farticle'
  );
});

test('links: builds a Chinese reading-card URL without a locale prefix', () => {
  const url = buildReadingCardUrl(META, 'zh');
  assert.ok(url.startsWith('https://global.jikeyan.cn/tools/paper-reading-card/?'));
  assert.ok(url.includes('title=Trial%20of%20Things'));
});

test('links: reading card encodes values and omits empty fields', () => {
  const url = buildReadingCardUrl(
    { title: 'A & B', doi: '', pmid: '', journal: '', year: '', url: undefined },
    'en'
  );
  assert.equal(url, 'https://global.jikeyan.cn/en/tools/paper-reading-card/?title=A%20%26%20B');
  assert.equal(
    buildReadingCardUrl({}, 'en'),
    'https://global.jikeyan.cn/en/tools/paper-reading-card/'
  );
});

test('links: JiYue info URL is the stable English app page', () => {
  assert.equal(JIYUE_INFO_URL, 'https://global.jikeyan.cn/en/jiyue/');
});

test('links: exposes exactly 37 unique MCP-backed research actions', () => {
  assert.equal(MCP_RESEARCH_ACTIONS.length, 37);
  const ids = new Set(MCP_RESEARCH_ACTIONS.map((action) => action.id));
  assert.equal(ids.size, 37, 'action ids must be unique');
  for (const action of MCP_RESEARCH_ACTIONS) {
    assert.ok(action.id && action.mcp && action.en && action.zh, action.id);
    assert.ok(['read-only', 'local'].includes(action.scope), `${action.id} scope`);
    assert.ok(action.target, `${action.id} target`);
    const url = researchActionUrl(action, 'zh');
    assert.ok(url.startsWith('https://global.jikeyan.cn/'), `${action.id} -> ${url}`);
  }
});

test('links: research actions resolve to workbench, JiYue and tool pages', () => {
  assert.equal(researchActionUrl('workbench', 'en'), 'https://global.jikeyan.cn/en/workbench/');
  assert.equal(researchActionUrl('workbench', 'zh'), 'https://global.jikeyan.cn/workbench/');
  assert.equal(researchActionUrl('jiyue', 'zh'), JIYUE_INFO_URL);
  assert.equal(researchActionUrl('rob-2', 'en'), 'https://global.jikeyan.cn/en/tools/rob-2/');
  assert.equal(researchActionUrl('paper-reading-card', 'zh'), 'https://global.jikeyan.cn/tools/paper-reading-card/');
});

test('api: normalises licence strings for display', () => {
  assert.equal(normalizeLicense('cc-by'), 'CC BY');
  assert.equal(normalizeLicense('cc-by-nc-nd'), 'CC BY-NC-ND');
  assert.equal(normalizeLicense('other-oa'), 'Open Access');
  assert.equal(normalizeLicense(''), '');
});

/* --------------------------------------------------------------- manifest */

const chromeManifest = JSON.parse(read('manifest.json'));
const firefoxManifest = JSON.parse(read('manifest.firefox.json'));

test('manifest: Chrome MV3 is valid and minimal', () => {
  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(chromeManifest.version, '1.0.0');
  assert.deepEqual(chromeManifest.permissions, ['activeTab', 'storage']);
  assert.equal(chromeManifest.host_permissions, undefined);
  assert.equal(chromeManifest.content_scripts, undefined);
  assert.equal(chromeManifest.background, undefined);
  assert.equal(chromeManifest.externally_connectable, undefined);
  assert.equal(chromeManifest.browser_specific_settings, undefined);
  assert.equal(chromeManifest.action.default_popup, 'src/popup/popup.html');
  assert.ok(chromeManifest.name.length <= 45);
  assert.ok(chromeManifest.description.length <= 132);
  assert.equal(chromeManifest.content_security_policy.extension_pages.includes("script-src 'self'"), true);
});

test('manifest: optional host permissions cover exactly the four public APIs', () => {
  assert.deepEqual(chromeManifest.optional_host_permissions, [
    'https://www.ebi.ac.uk/*',
    'https://api.crossref.org/*',
    'https://api.openalex.org/*',
    'https://api.unpaywall.org/*'
  ]);
  assert.deepEqual(firefoxManifest.optional_host_permissions, chromeManifest.optional_host_permissions);
});

test('manifest: Firefox MV3 carries a gecko id and matching version', () => {
  assert.equal(firefoxManifest.manifest_version, 3);
  assert.equal(firefoxManifest.version, '1.0.0');
  assert.ok(firefoxManifest.name.length <= 45);
  assert.match(firefoxManifest.browser_specific_settings.gecko.id, /@/);
  assert.ok(Number(firefoxManifest.browser_specific_settings.gecko.strict_min_version.split('.')[0]) >= 128);
  assert.deepEqual(
    firefoxManifest.browser_specific_settings.gecko.data_collection_permissions.required,
    ['none'],
    'AMO requires an explicit data_collection_permissions declaration'
  );
  assert.ok(
    Number(firefoxManifest.browser_specific_settings.gecko.strict_min_version.split('.')[0]) >= 140,
    'data_collection_permissions is only understood by Firefox 140+'
  );
  assert.ok(
    Number(firefoxManifest.browser_specific_settings.gecko_android.strict_min_version.split('.')[0]) >= 142,
    'data_collection_permissions is only understood by Firefox for Android 142+'
  );
  assert.deepEqual(firefoxManifest.permissions, ['activeTab', 'storage']);
  assert.equal(firefoxManifest.host_permissions, undefined);
});

test('manifest: all icon sizes are declared and exist on disk', () => {
  for (const size of ['16', '32', '48', '128']) {
    assert.equal(chromeManifest.icons[size], `icons/icon-${size}.png`);
    assert.ok(fs.existsSync(path.join(ROOT, `icons/icon-${size}.png`)));
  }
});

test('manifest: package.json version matches both manifests', () => {
  assert.equal(JSON.parse(read('package.json')).version, chromeManifest.version);
  assert.equal(JSON.parse(read('package.json')).version, firefoxManifest.version);
});

/* ------------------------------------------------------------------ icons */

function pngSize(file) {
  const buffer = fs.readFileSync(file);
  assert.equal(buffer.toString('hex', 0, 8), '89504e470d0a1a0a');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('icons: PNG headers report 16/32/48/128 px square', () => {
  for (const size of [16, 32, 48, 128]) {
    const info = pngSize(path.join(ROOT, `icons/icon-${size}.png`));
    assert.equal(info.width, size);
    assert.equal(info.height, size);
  }
});

test('icons: SVG source exists and is well formed', () => {
  const svg = read('icons/icon.svg');
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('</svg>'));
  assert.ok(svg.includes('viewBox="0 0 128 128"'));
});

/* -------------------------------------------------------------- packaging */

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jikeyan-scholar-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('packaging: builds Chrome and Firefox archives with clean contents', (t) => {
  const dir = tempDir(t);
  const builds = buildAll(dir);
  assert.equal(builds.length, 2);

  for (const build of builds) {
    assert.ok(fs.existsSync(build.file));
    assert.ok(build.bytes > 5000, 'archive should contain real assets');
    assert.ok(build.bytes < 5 * 1024 * 1024, 'archive should stay small');
    const entries = readZipEntries(fs.readFileSync(build.file));
    const names = entries.map((entry) => entry.name);
    assert.ok(names.includes('manifest.json'));
    assert.ok(names.includes('src/popup/popup.html'));
    assert.ok(names.includes('src/lib/extractor.js'));
    assert.ok(names.includes('icons/icon-128.png'));
    assert.ok(names.includes('LICENSE'));
    assert.ok(names.includes('PRIVACY.md'));
    assert.ok(!names.includes('manifest.firefox.json'));
    assert.ok(!names.some((name) => name.startsWith('tests/')));
    assert.ok(!names.some((name) => name.includes('node_modules')));
    assert.ok(!names.some((name) => name.endsWith('.DS_Store')));
    assert.ok(!names.some((name) => name.endsWith('.map')));
  }
});

test('packaging: Chrome archive has no gecko keys, Firefox archive has them', (t) => {
  const dir = tempDir(t);
  const [chrome, firefox] = buildAll(dir);

  const chromeEntries = readZipEntries(fs.readFileSync(chrome.file));
  const chromeManifest = JSON.parse(chromeEntries.find((entry) => entry.name === 'manifest.json').data.toString());
  assert.equal(chromeManifest.browser_specific_settings, undefined);
  assert.equal(chromeManifest.name, 'Jikeyan Scholar — Free OA Paper & Citation');
  assert.ok(chromeManifest.name.length <= 45);
  assert.ok(chromeManifest.description.length <= 132);

  const firefoxEntries = readZipEntries(fs.readFileSync(firefox.file));
  const firefoxManifest = JSON.parse(firefoxEntries.find((entry) => entry.name === 'manifest.json').data.toString());
  assert.equal(firefoxManifest.browser_specific_settings.gecko.id, 'jikeyan-scholar@jikeyan.cn');
  assert.ok(chrome.file.endsWith('chrome-edge.zip'));
  assert.ok(firefox.file.endsWith('firefox.zip'));
});

test('packaging: archives are byte-for-byte reproducible', (t) => {
  const dirOne = tempDir(t);
  const dirTwo = tempDir(t);
  const first = buildAll(dirOne).sort((a, b) => a.browser.localeCompare(b.browser));
  const second = buildAll(dirTwo).sort((a, b) => a.browser.localeCompare(b.browser));
  for (let i = 0; i < first.length; i += 1) {
    assert.deepEqual(fs.readFileSync(first[i].file), fs.readFileSync(second[i].file));
  }
});

test('packaging: ZIP writer round-trips and detects corruption', () => {
  const zip = createZip([
    { name: 'a.txt', data: Buffer.from('hello') },
    { name: 'nested/b.txt', data: Buffer.from('world') }
  ]);
  const entries = readZipEntries(zip);
  assert.deepEqual(entries.map((entry) => entry.name), ['a.txt', 'nested/b.txt']);
  assert.equal(entries[0].data.toString(), 'hello');
  const corrupt = Buffer.from(zip);
  corrupt[35] ^= 0xff; // first byte of the first file's payload
  assert.throws(() => readZipEntries(corrupt));
});

/* -------------------------------------------------------------- compliance */

function sourceFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(full);
    }
  };
  walk(path.join(ROOT, 'src'));
  return out;
}

test('compliance: source contains no banned claims or shadow-library references', () => {
  const banned = ['impact factor', 'impact-factor', 'journal citation reports', 'jcr', 'quartile', 'sci-hub', 'scihub', 'libgen', 'anna'];
  for (const file of sourceFiles()) {
    const text = fs.readFileSync(file, 'utf8').toLowerCase();
    for (const term of banned) {
      assert.ok(!text.includes(term), `${path.relative(ROOT, file)} contains "${term}"`);
    }
  }
});

test('compliance: popup loads no remote scripts, styles or inline handlers', () => {
  const html = read('src/popup/popup.html');
  assert.ok(!/<script[^>]+src=["']https?:/i.test(html));
  assert.ok(!/<link[^>]+href=["']https?:/i.test(html));
  assert.ok(!/\son[a-z]+\s*=/i.test(html));
  assert.ok(!html.includes('http://'));
});

test('compliance: CSP locks scripts to self and blocks objects', () => {
  const csp = chromeManifest.content_security_policy.extension_pages;
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(csp.includes("object-src 'self'"));
  const popup = read('src/popup/popup.js');
  assert.ok(!/eval\s*\(/.test(popup));
  assert.ok(!/new Function/.test(popup));
});

test('compliance: docs and legal files are present', () => {
  assert.ok(read('LICENSE').startsWith('MIT License'));
  assert.ok(read('PRIVACY.md').includes('zero-tracking'));
  assert.ok(read('README.md').includes('Jikeyan Scholar'));
  assert.ok(read('README.md').includes('极科研'));
  assert.ok(read('CITATION.cff').includes('version: 1.0.0'));
  assert.ok(read('.github/workflows/ci.yml').includes('node: [20, 22, 24]'));
});

test('compliance: README documents every permission and store URL', () => {
  const readme = read('README.md');
  assert.ok(readme.includes('activeTab'));
  assert.ok(readme.includes('storage'));
  assert.ok(readme.includes('global.jikeyan.cn/privacy/jiyan-journal-companion/'));
});

test('ui: exposes the reading-card handoff and 37-action directory in both languages', () => {
  const html = read('src/popup/popup.html');
  const js = read('src/popup/popup.js');
  assert.ok(html.includes('id="reading-card-btn"'));
  assert.ok(html.includes('id="mcp-list"'));
  assert.ok(html.includes('href="https://global.jikeyan.cn/en/jiyue/"'));
  assert.ok(js.includes("readingCardAction: 'Reading card → JiYue'"));
  assert.ok(js.includes("readingCardAction: '阅读卡 → 极阅 iPhone'"));
  assert.equal((js.match(/readingCardAction:/g) || []).length, 2);
  assert.ok(js.includes('MCP_RESEARCH_ACTIONS'));
  assert.ok(js.includes('buildReadingCardUrl'));
  assert.ok(js.includes('JIYUE_INFO_URL'));
});

test('compliance: no telemetry, analytics or remote code anywhere in src', () => {
  const banned = [
    'google-analytics',
    'googletagmanager',
    'gtag(',
    'mixpanel',
    'amplitude',
    'posthog',
    'hotjar',
    'segment.io',
    'sentry.io',
    'doubleclick',
    'beacon.min.js'
  ];
  for (const file of sourceFiles()) {
    const text = fs.readFileSync(file, 'utf8').toLowerCase();
    for (const term of banned) {
      assert.ok(!text.includes(term), `${path.relative(ROOT, file)} contains "${term}"`);
    }
    if (!file.endsWith('.js')) continue;
    // Every import must be a local file: no remote module or CDN imports.
    for (const match of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      assert.ok(match[1].startsWith('.'), `${path.relative(ROOT, file)} imports ${match[1]}`);
    }
  }
  const popup = read('src/popup/popup.js');
  assert.ok(!/navigator\.sendBeacon/.test(popup));
  assert.ok(!/XMLHttpRequest/.test(popup));
  assert.ok(!/eval\s*\(/.test(popup));
  assert.ok(!/new Function/.test(popup));
  assert.equal(chromeManifest.externally_connectable, undefined);
  assert.equal(chromeManifest.background, undefined);
  assert.equal(chromeManifest.content_scripts, undefined);
});

test('compliance: README frames JiYue as a separate app without bundled or partner claims', () => {
  const readme = read('README.md');
  const lower = readme.toLowerCase();
  assert.ok(lower.includes('separate native iphone app'));
  assert.ok(lower.includes('not bundled'));
  assert.ok(readme.includes('独立的 iPhone 原生应用'));
  assert.ok(readme.includes('不随极阅打包'));
  assert.ok(!lower.includes('zotero'));
  assert.ok(!lower.includes('bundled with jiyue'));
  assert.ok(!lower.includes('impact factor'));
  assert.ok(!lower.includes('journal citation reports'));
});
