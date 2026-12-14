# Jikeyan Scholar — Free OA Paper, Citation & Workbench Companion

A zero-tracking, privacy-first Manifest V3 browser extension for researchers.
Detect a paper on any academic page, save it to your Jikeyan workbench, find a
**legal** open-access copy, and copy a ready-to-paste citation — in one click.

Works on **Chrome, Microsoft Edge, Brave, Arc, and Firefox (MV3)**.

- **Minimal permissions:** `activeTab` + `storage` only.
- **No tracking, no analytics, no accounts, no remote code.**
- **Legal open access only:** no paywall circumvention, no scraping, no proxies.
- **Five citation styles:** Vancouver, APA 7, GB/T 7714-2015, BibTeX, RIS.
- **Bilingual UI:** English by default, 中文 with one tap.

## Features

| | What it does |
| --- | --- |
| 🔎 **Instant detection** | Reads `citation_*` meta tags, URL patterns, and visible text to find DOI, PMID, PMCID, arXiv ID, NCT ID, title, journal, year, authors, and the canonical URL. |
| 📌 **Save to Workbench** | Opens your Jikeyan workbench with DOI, title, year, journal, and source URL prefilled. |
| 🔍 **Legal OA lookup** | Queries Europe PMC, OpenAlex, and (optionally) Unpaywall for free full-text links, with a license badge on every result. |
| 📋 **Citation copy** | One click to copy Vancouver, APA 7, GB/T 7714, BibTeX, or RIS. |
| 🧰 **Clinical tools** | Screening Workbench, CONSORT 2025, PRISMA 2020, Table 1, RoB 2, Forest Plot, Kaplan–Meier, ROC/DCA. |
| 📱 **Reading card → JiYue** | Carries the detected paper to the JiYue iPhone workflow in one step (see below). |
| 🧭 **37 research actions** | A documented catalog of MCP-backed, read-only/local research actions linked to Workbench, reading cards and clinical tools. |
| ⚙️ **BYOK, local only** | Optional OpenAlex key and Unpaywall email stay in `browser.storage.local`. |

## Reading card → JiYue iPhone (one step)

JiYue is a **separate native iPhone app (iOS 18+)**. The browser extension is
standalone and is **not bundled inside JiYue**; JiYue is not required to use any
other feature.

1. Detect a paper, then press **Reading card → JiYue**. The extension opens
   `…/tools/paper-reading-card/` with the DOI, PMID, title, journal, year, and
   source URL prefilled (empty fields are omitted), and the card is ready to
   import in **JiYue for iPhone**.

That link is the single documented handoff step. No account, sign-in, or extra
permission is needed, and the extension sends no telemetry.

## Install (development)

```bash
git clone https://github.com/871922384/jikeyan-scholar-extension.git
cd jikeyan-scholar-extension
npm test          # zero dependencies required
npm run build     # writes dist/*.zip
```

**Chrome / Edge / Brave / Arc**

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this folder (the one containing `manifest.json`).

**Firefox**

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on…** and select `manifest.firefox.json`.
3. For a permanent install, use the signed build from AMO (or `dist/…-firefox.zip`
   via `about:config` → `xpinstall.signatures.required = false` for testing).

## Permissions, explained

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Temporary access to the tab you clicked, so the popup can read the DOI metadata. Revoked as soon as the popup closes. |
| `storage` | Remembers language, citation style, and optional API credentials locally. |
| `optional_host_permissions` | Granted only when you press **Find legal OA full text**; covers Europe PMC, Crossref, OpenAlex, Unpaywall. |

There is **no** `<all_urls>`, no content script running in the background, no
`tabs` history access, and no remote script execution (`script-src 'self'`).

The store privacy policy is published at
<https://global.jikeyan.cn/privacy/jiyan-journal-companion/>.

## Architecture

```
manifest.json              Chrome / Edge MV3 manifest
manifest.firefox.json      Firefox MV3 manifest (gecko id)
src/lib/extractor.js       Meta-tag / URL / text identifier extraction
src/lib/citation.js        Vancouver, APA 7, GB/T 7714, BibTeX, RIS
src/lib/links.js           Workbench / reading card / JiYue links + 37 MCP actions
src/lib/api.js             Europe PMC, OpenAlex, Unpaywall, Crossref
src/popup/                 Popup UI (HTML / CSS / ES modules)
icons/                     Generated PNGs + SVG source
scripts/generate-icons.mjs Pure-Node PNG generator (no dependencies)
scripts/build-zips.mjs     Deterministic store ZIP builder (no dependencies)
tests/extension.test.mjs   node --test suite
```

The popup fetches the active page once, with credentials omitted, to parse its
metadata. When a site blocks that fetch (dynamic SPA, login wall), the URL and
tab title still yield DOI/PMID/PMCID/arXiv/NCT identifiers, and manual entry is
always available.

## Build store packages

```bash
npm run build
```

Produces:

- `dist/jikeyan-scholar-extension-1.0.0-chrome-edge.zip` — Chrome Web Store, Edge Add-ons
- `dist/jikeyan-scholar-extension-1.0.0-firefox.zip` — Firefox AMO (contains `gecko.id`)

Each archive contains only `manifest.json`, `icons/`, `src/`, `LICENSE`, and
`PRIVACY.md` — no source maps, no tests, no `node_modules`, no OS metadata.
Builds are deterministic (fixed ZIP timestamps).

## Test

```bash
npm test
```

The suite covers identifier extraction from PubMed, PMC, NEJM, Nature, arXiv,
and ClinicalTrials.gov fixtures; all five citation formatters; deep-link
building; Chrome and Firefox MV3 schema validation; PNG header dimensions;
ZIP contents, CRCs and reproducibility; and a compliance scan for banned claims
and remote scripts.

## Compliance

- No journal-metric, ranking, or division claims.
- No paywall circumvention, no shadow libraries, no PDF scraping.
- Research links are informational; they never replace clinical judgement.
- No patient-identifiable data is collected; no patient data fields exist.
- No remote code or CDN scripts; the Content Security Policy is `script-src 'self'`.
- Research links are informational and do not replace clinical judgement.

## License

MIT — see [LICENSE](LICENSE). Privacy details in [PRIVACY.md](PRIVACY.md).

---

# 极科研 Scholar — 免费 OA 全文、引用与工作台助手

面向科研人员的零追踪、隐私优先 Manifest V3 浏览器扩展：在任意学术页面一键识别文献，存入极科研工作台，查找**合法**开放获取全文，并复制规范引用。

支持 **Chrome、Microsoft Edge、Brave、Arc 与 Firefox（MV3）**。

- **最小权限**：仅 `activeTab` + `storage`。
- **无追踪、无统计、无账号、无远程代码。**
- **仅合法 OA**：不绕过付费墙、不抓取全文、不做代理。
- **五种引用格式**：Vancouver、APA 7、GB/T 7714-2015、BibTeX、RIS。
- **中英双语界面**：默认英文，一键切换中文。

## 功能

| | 说明 |
| --- | --- |
| 🔎 **即时识别** | 解析 `citation_*` 元标签、URL 规则与页面文本，提取 DOI、PMID、PMCID、arXiv ID、NCT 编号、标题、期刊、年份、作者与规范链接。 |
| 📌 **存入工作台** | 携带 DOI、标题、年份、期刊与来源链接打开极科研工作台。 |
| 🔍 **合法 OA 检索** | 通过 Europe PMC、OpenAlex（可选 Unpaywall）查找免费全文，并标注许可协议。 |
| 📋 **复制引用** | 一键复制 Vancouver、APA 7、GB/T 7714、BibTeX 或 RIS。 |
| 🧰 **临床工具** | 文献筛选工作台、CONSORT 2025、PRISMA 2020、Table 1、RoB 2、森林图、Kaplan–Meier、ROC/DCA。 |
| 📱 **阅读卡 → 极阅** | 一步将识别的文献带入极阅 iPhone 工作流（见下文）。 |
| 🧭 **37 项科研动作** | 结构化的 MCP 支持科研动作目录，全部为只读/本地操作，并映射到工作台、阅读卡与临床工具。 |
| ⚙️ **本地 BYOK** | 可选 OpenAlex Key 与 Unpaywall 邮箱，仅存于 `browser.storage.local`。 |

## 阅读卡 → 极阅 iPhone（一步完成）

极阅是**独立的 iPhone 原生应用（iOS 18+）**。浏览器扩展独立运行，**不随极阅打包**，也未内置于极阅中；不使用极阅时其余功能完全可用。

1. 识别文献后点击「阅读卡 → 极阅 iPhone」。扩展会打开
   `…/tools/paper-reading-card/`，自动带上 DOI、PMID、标题、期刊、年份与来源链接（空字段自动省略），随后在**极阅 iPhone 应用**中导入该阅读卡即可。

这一步就是文档中的唯一交接步骤：无需账号或登录，也无需额外权限，扩展不发送任何遥测数据。

## 本地安装

```bash
git clone https://github.com/871922384/jikeyan-scholar-extension.git
cd jikeyan-scholar-extension
npm test
npm run build
```

- **Chrome / Edge / Brave / Arc**：打开 `chrome://extensions`（或 `edge://extensions`），开启开发者模式，选择“加载已解压的扩展程序”，指向本项目根目录。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，选择“临时载入附加组件”，选中 `manifest.firefox.json`。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 仅在点击图标时临时读取当前标签页的文献元数据，弹窗关闭即失效。 |
| `storage` | 本地保存语言、引用格式与可选 API 凭据。 |
| `optional_host_permissions` | 仅在点击“查找合法 OA 全文”时申请，覆盖 Europe PMC、Crossref、OpenAlex、Unpaywall。 |

无 `<all_urls>`、无后台内容脚本、无浏览历史权限、无远程脚本（CSP 为 `script-src 'self'`）。

## 打包与测试

```bash
npm run build   # 生成 dist/ 下两个商店安装包
npm test        # 零依赖测试套件
```

## 合规声明

不提供期刊指标、排名或分区相关宣称；不绕过出版方访问控制；不收集患者身份信息；不加载远程代码。检索结果仅供科研参考，不替代临床判断。

## 许可

MIT，详见 [LICENSE](LICENSE)；隐私说明见 [PRIVACY.md](PRIVACY.md)。
