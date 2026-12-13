# Privacy Policy — Jikeyan Scholar

**Effective date:** 2026-12-13
**Applies to:** Jikeyan Scholar browser extension v1.0.0 (Chrome, Microsoft Edge, Firefox)

Jikeyan Scholar is a zero-tracking, privacy-first extension. It has no analytics,
no advertising, no accounts, and no telemetry.

## What the extension reads

- **Only the tab you explicitly invoke it on.** When you click the toolbar icon,
  the extension reads that tab's URL, title, and a one-time copy of the page's
  public metadata (for example `citation_doi` / `citation_title` tags) to detect
  a paper identifier. This temporary access comes from the browser's `activeTab`
  permission and is not retained after the popup closes.
- **No browsing history, no other tabs, no page content beyond the active tab.**

## What is stored locally

Saved only in `browser.storage.local` on your device:

- Interface language and preferred citation style.
- An **optional** OpenAlex API key and Unpaywall email.

This data never leaves your browser except when it is included as a query
parameter in the corresponding API request you explicitly trigger (see below).
It is never sent to Jikeyan servers and is never synced.

## Network requests

The extension does **not** contact any server on page load. Outbound requests
happen only after you click a lookup button, and only to public scholarly APIs:

| Service | Purpose | Data sent |
| --- | --- | --- |
| Europe PMC (`ebi.ac.uk`) | Open-access full-text links | DOI, PMID, or paper title |
| OpenAlex (`api.openalex.org`) | Open-access locations | DOI (+ optional API key) |
| Unpaywall (`api.unpaywall.org`) | Open-access locations | DOI + your optional email |
| Crossref (`api.crossref.org`) | Fill in citation metadata | DOI |
| Jikeyan (`global.jikeyan.cn`) | Save to Workbench, clinical tools | Only the fields placed in the link you click |

No request contains browsing history, cookies, identifiers, or personal data
beyond the values listed above. Requests are initiated by your browser directly;
there is no Jikeyan proxy.

## Clipboard

The citation is written to your clipboard only when you press **Copy citation**.

## Legal open access only

The extension displays a full-text link only when a public API marks it as open
or free. It never circumvents publisher access controls, proxies publisher pages, or
downloads content without authorization. Jikeyan Scholar does not provide clinical guidance and is not a substitute for professional judgement.

## Children's privacy

The extension does not knowingly collect any information from anyone, including
children under 13.

## Changes

Material changes will be published at
<https://global.jikeyan.cn/privacy/jiyan-journal-companion/> with an updated
effective date.

## Contact

Questions or data requests:
<https://global.jikeyan.cn/jiyan-journal-companion/support/>
