# FirstReach methodology and release status

**Evidence reviewed through 7 December 2026 IST.** This report documents FirstReach's local release and distinguishes controlled test results from live provider activity.

## 1. Approach

FirstReach helps an early-career candidate connect a verified personal detail to a founder and review a short introduction. A signed-out reviewer can start with a sample, open the founder’s source, edit a draft, capture the exact revision, and simulate a reply. The public reviewer flow stores its data in the browser.

Mapped's public site demonstrates résumé intake, ranked people, profile context, message drafting, and outreach status. This review covered the public pages. Seedreach contributed the dry-run and deduplication idea. Job Outreach contributed the separation between research, matching and drafting. Cold Emailer contributed clear form feedback. [Mapped](https://mpped.com/) · [Mapped FAQ](https://mpped.com/faq) · [Seedreach](https://github.com/Poushali-02/seedreach) · [Job Outreach](https://github.com/Aariz1001/job-outreach) · [Cold Emailer](https://github.com/harshmriduhash/Cold-Emailer)

## 2. Data sourcing

The validated catalog includes **99 India-linked companies, 163 founders, and 514 evidence records**. Each company has product and India evidence, and each founder has a role source. The sources include company pages, university publications, regulatory filings, and public founder profiles. The build validates identifiers, relationships, evidence types, source URLs and dates before publishing the versioned catalog.

The latest expansion used the YC India directory to discover 10 companies and checked founder roles and education for 20 people against company and university pages. Hunter email lookups are reserved for founders selected for outreach. This batch used zero lookup credits. [YC India directory](https://www.ycombinator.com/companies/location/india)

The campus demonstration lists 27 founders with a VIT affiliation source and groups them by VIT Vellore, Chennai, VIT-AP, Bhopal, or VIT with the campus unspecified. The project-fit demonstration pairs a synthetic log-analysis project with SigNoz's documented product. [VIT alumni entrepreneurs](https://vit.ac.in/vit-alumni-entrepreneurs-gather-in-bengaluru-for-first-of-its-kind-networking-meet) · [SigNoz log management](https://signoz.io/docs/logs-management/overview/)

## 3. Email-finding method

The redacted pilot uses a separate sample of **12 founders across 11 domains**. The first-party sweep produced **one clearly attributed work-contact candidate**, **five role inboxes**, **one ambiguous attribution**, and **five outcomes where no founder address appeared in the source checked**. Candidate coverage was **1/12, or 8.3%**. The ambiguous attribution was excluded. No inferred address was counted.

Node DNS attempted all **11 unique domains**. All were **unknown** because the available resolver refused the lookups. Zero candidates were submitted to a mailbox verification provider. Verified mailbox coverage, provider pass rate, and external receipt are unmeasured. The controlled local SMTP test exercises recipient acceptance, explicit refusal, exact MIME body, and catch-all acceptance with synthetic addresses. Catch-all acceptance demonstrates why a transport response alone cannot prove a particular mailbox received the draft. [Pilot rows](../data/research/pilot.csv) · [DNS observations](../data/research/dns-observations.json) · [Node DNS](https://nodejs.org/api/dns.html) · [Null MX](https://www.rfc-editor.org/rfc/rfc7505.html)

## 4. Matching and personalisation

Matching uses deterministic group caps of 35 points for shared affiliation, 35 for project or skills, 20 for role or sector, and 10 for role proximity or an evidenced hiring signal. The UI shows the strongest reason. Reviewed aliases support exact campus identity and founder ID resolves ties. The starter email shows its company or founder source and the confirmed candidate fact it used.

One trace is **log-analysis project → SigNoz log-management documentation → Project fit → source-backed draft opening**. The opening verifier was exercised across **eight controlled cases**. The outcomes were **five valid suggestions, two rejected suggestions and one unavailable fallback**. The live model comparison and live wording quality are unmeasured. [Controlled paired outputs](../data/research/opening-evaluation.json)

## 5. Tools and AI used

FirstReach uses a React, Vite and TypeScript app, npm, Vitest, Playwright, and small offline scripts. The draft editor opens with a template that the user can edit. The separate Workers AI evaluation sends an approved topic and a constrained question format to the model. Founder names, affiliations and match reasons come from reviewed catalog data. [Workers AI binding](https://developers.cloudflare.com/workers-ai/configuration/bindings/)

Pasted text and PDF files are processed in the browser. The parser reads education, employers, skill categories, project descriptions and technologies, and explicit career interests. The user reviews suggestions before copying them. The same-origin PDF.js build extracts the text layer and exposes the full extracted text for review. [PDF.js](https://mozilla.github.io/pdf.js/getting_started/)

## 6. Tech stack and architecture

Reviewed CSVs build into a static catalog. The browser handles ranking, drafts, capture snapshots, notes, and simulated reply status. The Worker validates model inputs and authorizes the test-send route. The public capture path is separate from transport. The fixed-recipient test path sends reviewed text only to the configured owner inbox after an explicit action.

The local SMTP fallback uses Python's standard SMTP library behind the same TypeScript API. The test program uses a loopback mailbox and synthetic addresses. The stylesheet is maintained directly in CSS because the npm registry was unavailable in the workspace. [React on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/) · [Email Send binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/) · [Python SMTP](https://docs.python.org/3/library/smtplib.html)

## 7. Costs

No paid tool charges were incurred during these local checks. The observed pilot size and results are documented above. A cost of **₹8,750 per 1,000 founders** is an illustrative labor projection using ₹300/hour, 500 domain lookups at two minutes each, and 250 exceptions at three minutes each. These assumptions are independent of the first-party pilot results.

An illustrative Granite compute cost is **about $0.022 per 1,000 calls** before the free allocation, using 500 input and 120 output tokens per call at the published rates. A paid mailbox verification or finder comparison would also account for plan minimums, credit units and usable yield. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Granite pricing](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/) · [Hunter credits](https://help.hunter.io/en/articles/1911617-how-do-credits-work-in-hunter) · [ZeroBounce pricing](https://www.zerobounce.net/services)

## 8. Limitations and trade-offs

| Release item | Status |
| --- | --- |
| Core local demo | Production build, 18 automated tests, desktop and mobile Chromium walkthrough, keyboard check, résumé review, and controlled SMTP smoke test passed. The walkthrough captured exact draft text and preserved it across refresh. [Recorded demo](Proofr_Demo.gif) |
| Hosted release | Cloudflare Worker configuration is in the project. Account credentials, a live deployment and verified owner addressing were unavailable during this pass. |
| Live AI and sender | Automated API and protocol evidence is available. Live model quality, external mail receipt and verifier pass remain unmeasured. |
| PDF | The build includes a PDF.js worker and tests the upload flow with a real, synthetic PDF. Text extraction covers up to 10 pages, 40,000 characters, and 8 MB. Image-only scans need a searchable copy or manual entry. |
| Source install | A fresh npm install could not reach the registry in this workspace. The Windows-local production build and browser checks used available dependencies. |
| External submission | The README and methodology are available in the project. External publication and form submission are separate from the local build. |

The reviewer flow uses one local browser workspace. Catalog coverage depends on public evidence and the quality of the confirmed profile. Routing tests describe domains and do not establish mailbox ownership.

## 9. Beyond the product

An opt-in introduction flow could connect a founder who has an evidenced hiring need with a candidate who has relevant proof of work. Track founder acceptance and qualified follow-up conversations in that future flow.
