# FirstReach methodology and release status

**Evidence reviewed through 7 December 2026 IST.** The reviewer build starts with a synthetic profile and captures test drafts in the browser. Sender tests use controlled fixtures.

## 1. Approach

FirstReach helps an early-career candidate connect a confirmed personal detail to a founder and review a short introduction. The reviewer build starts with a sample, opens sourced founder and contact evidence, captures the exact edited draft, and supports a simulated reply. A separate account workspace supports signed-in outreach. [Reviewer setup](../README.md#reviewer-demo)

Mapped’s public product video shows résumé intake, ranked contacts with common connections, draft review, batch scheduling, and a calendar. FirstReach uses the review flow for India-linked startup outreach and shows the source behind each match and draft. Seedreach contributed the dry-run and deduplication idea. Job Outreach contributed the separation between research, matching and drafting. Cold Emailer contributed clear form feedback. [Mapped product video](https://mpped.com/) · [Mapped FAQ](https://mpped.com/faq) · [Seedreach](https://github.com/Poushali-02/seedreach) · [Job Outreach](https://github.com/Aariz1001/job-outreach) · [Cold Emailer](https://github.com/harshmriduhash/Cold-Emailer)

## 2. Data sourcing

The validated catalog includes **150 India-linked companies, 258 people, and 734 evidence records**. This includes 233 founders and co-founders and 25 other professionals. Each company has product and India evidence, and each person has a role source. The sources include company pages, university publications, regulatory filings, and public professional profiles. The build validates identifiers, relationships, evidence types, source URLs and dates before publishing the versioned catalog.

The initial YC expansion added 10 companies and reviewed roles and education for 20 founders. The next expansion added 9 companies and 20 founders across lending, commerce analytics, consumer products, aviation, food-service infrastructure, and software. It used company pages, founder-authored YC profiles, public filings, and a government startup profile. Both expansions used zero paid lookup credits. [YC India directory](https://www.ycombinator.com/companies/location/india)

A third expansion added 42 companies and 50 founder profiles. India links come from accelerator company profiles, its India directory, or a company-published India job posting. [YC India](https://www.ycombinator.com/companies/location/india) · [YC India fintech](https://www.ycombinator.com/companies/industry/fintech/india)

I chose companies with documented products, a clear India connection, and engineering or product work a student could ask about specifically. SigNoz offers a concrete starting point for a student interested in observability, while Frappe gives a student interested in open-source product engineering a way to identify the people behind the software. The 25 additional professionals include recruiters, engineers, and engineering managers alongside design, product, and other roles. [SigNoz logs](https://signoz.io/docs/logs-management/overview/) · [Frappe team](https://frappe.io/about)

The campus demonstration lists 30 founders with a VIT affiliation source and groups them by VIT Vellore, Chennai, VIT-AP, Bhopal, or VIT with the campus unspecified. The project-fit demonstration pairs a synthetic log-analysis project with SigNoz's documented product. [VIT alumni entrepreneurs](https://vit.ac.in/vit-alumni-entrepreneurs-gather-in-bengaluru-for-first-of-its-kind-networking-meet) · [SigNoz log management](https://signoz.io/docs/logs-management/overview/)

## 3. Email-finding method

The dated recheck covers 12 founders across 11 domains. It found one named work route, five general inboxes, three contact pages, one ambiguous attribution, and two pages without a founder contact. The public catalog carries contact status, source, and review date. Raw addresses and mailbox credentials are absent from the reviewer data.

Across the local reviewed contact file, three people have named founder work emails and 20 profiles link to shared company inboxes. Several profiles can share one inbox. The signed-in draft can load a reviewed address for recipient confirmation. Deliverability remains unverified.

Apollo offers an optional check for a selected profile already in the directory. The local server submits the reviewed name and company domain, checks the returned name and employer domain, and displays available LinkedIn, role, location, and work-email details. Apollo supplies the LinkedIn link. Personal email, phone, and waterfall options are disabled. Results stay separate from the public catalog. Apollo's email status is a provider signal. A syntax check and domain routing check describe the address format and domain, while mailbox deliverability remains a separate measurement. [Apollo People Enrichment](https://docs.apollo.io/reference/people-enrichment)

The local DNS rerun timed out for all 11 domains. A separate production DNS-over-HTTPS run returned an explicit MX record for each of the 11 domains. This confirms domain-level routing. [Recorded production results](../data/research/dns-observations-production.json) Mailbox-provider submissions and paid lookup credits were zero. The main lead workflow displays the source and allows a manually confirmed address in the signed-in workspace. [Dated pilot and calculator](../data/research/README.md#reviewer-release-recheck--7-december-2026-ist)

The redacted pilot uses a separate sample of **12 founders across 11 domains**. The first-party sweep produced **one clearly attributed work-contact candidate**, **five role inboxes**, **one ambiguous attribution**, and **five outcomes where no founder address appeared in the source checked**. Candidate coverage was **1/12, or 8.3%**. The ambiguous attribution was excluded. No inferred address was counted.

Node DNS attempted all **11 unique domains**. All were **unknown** after resolver timeouts. Zero candidates were submitted to a mailbox verification provider. Verified mailbox coverage, provider pass rate, and external receipt are unmeasured. The controlled local SMTP test exercises recipient acceptance, explicit refusal, exact MIME body, and catch-all acceptance with synthetic addresses. Catch-all acceptance demonstrates why a transport response alone cannot prove a particular mailbox received the draft. [Pilot rows](../data/research/pilot.csv) · [DNS observations](../data/research/dns-observations.json) · [Node DNS](https://nodejs.org/api/dns.html) · [Null MX](https://www.rfc-editor.org/rfc/rfc7505.html)

## 4. Matching and personalisation

The role flow saves a pasted posting and compares its selected requirements with confirmed profile skills and project topics. A reviewed role has an explicit check date and a source link. Closed or stale roles keep their history. New drafts for those roles use a general introduction or question. Drafts store the chosen intent and can link to earlier outreach. Batch preparation creates editable introductions for individual review.

Matching uses deterministic group caps of 35 points for shared affiliation, 35 for project or skills, 20 for role or sector, and 10 for role proximity or an evidenced hiring signal. The UI shows the strongest reason. Reviewed aliases support exact campus identity and founder ID resolves ties. The starter email shows its company or founder source and the confirmed candidate fact it used.

One trace is **log-analysis project → SigNoz log-management documentation → Project fit → source-backed draft opening**. The opening verifier was exercised across **eight controlled cases**. The outcomes were **five valid suggestions, two rejected suggestions and one unavailable fallback**. The live model comparison and live wording quality are unmeasured. [Controlled paired outputs](../data/research/opening-evaluation.json)

## 5. Tools and AI used

FirstReach uses a React, Vite and TypeScript app, npm, Vitest, Playwright, and small offline scripts. The draft editor opens with a template that the user can edit. The separate Workers AI evaluation sends an approved topic and a constrained question format to the model. Founder names, affiliations and match reasons come from reviewed catalog data. [Workers AI binding](https://developers.cloudflare.com/workers-ai/configuration/bindings/)

Pasted text and PDF files are processed in the browser. The parser reads education, employers, skill categories, project descriptions and technologies, and explicit career interests. The user reviews suggestions before copying them. The same-origin PDF.js build extracts the text layer and exposes the full extracted text for review. [PDF.js](https://mozilla.github.io/pdf.js/getting_started/)

## 6. Tech stack and architecture

Reviewed CSVs build into a static catalog. The browser handles ranking, drafts, capture snapshots, notes, and simulated reply status. The Worker validates model inputs and authorizes the test-send route. The public capture path is separate from transport. The fixed-recipient test path sends reviewed text only to the configured owner inbox after an explicit action.

The local SMTP fallback uses Python's standard SMTP library behind the same TypeScript API. The test program uses a loopback mailbox and synthetic addresses. The stylesheet is maintained directly in CSS because the npm registry was unavailable in the workspace. [React on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/) · [Email Send binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/) · [Python SMTP](https://docs.python.org/3/library/smtplib.html)

## 7. Costs

The dated pilot incurred ₹0 in paid tooling. Its illustrative labor projection is **₹25,000 per 1,000 founders** assuming 60 minutes for 12 founder checks at ₹300 per hour. The original domain-and-exception estimate was ₹8,750 under a different workload model. Human labor time remains unmeasured. [Pilot assumptions and cost command](../data/research/README.md)

The Apollo lookup is optional. The reviewer demo uses zero Apollo credits. Apollo documents that enrichment may use a credit when qualifying details are returned, with the balance and eligibility set by the account. The historical pilot figures above describe the public-source workflow. [Apollo pricing and credits](https://docs.apollo.io/docs/api-pricing)

An illustrative Granite compute cost is **about $0.022 per 1,000 calls** before the free allocation, using 500 input and 120 output tokens per call at the published rates. A paid mailbox verification or finder comparison would also account for plan minimums, credit units and usable yield. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Granite pricing](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/) · [Hunter credits](https://help.hunter.io/en/articles/1911617-how-do-credits-work-in-hunter) · [ZeroBounce pricing](https://www.zerobounce.net/services)

## 8. Limitations and trade-offs

| Release item | Status |
| --- | --- |
| Reviewer release | Credential-free production build with desktop and mobile browser coverage for contact evidence, exact draft capture, opportunity matching, local storage recovery, and the sample PDF. [Recorded reviewer walkthrough](FirstReach_Reviewer_Demo.webm) |
| Release channel | Public reviewer build on Vercel and reproducible setup from GitHub. [Open the demo](https://first-reach-iota.vercel.app/demo/) · [Run locally](../README.md#reviewer-demo) |
| Live AI and sender | Automated API and protocol evidence is available. Live model quality, external mail receipt and verifier pass remain unmeasured. |
| PDF | The build includes a PDF.js worker and tests the upload flow with a real, synthetic PDF. Text extraction covers up to 10 pages, 40,000 characters, and 8 MB. Image-only scans need a searchable copy or manual entry. |
| Source install | The reviewer recipe uses the pinned npm dependencies and builds the catalog from the reviewed files. |
| External submission | The README and methodology are available in the project. The public Google Doc grants anyone with the link Viewer access. [Public methodology](https://docs.google.com/document/d/1dVoV0h9zbPSzIbPdp86KHB2RnUJxmXzbOFgrZqUX5X0/edit?usp=sharing) |

The reviewer and account workspaces each use their own browser storage. Catalog coverage depends on public evidence and the quality of the confirmed profile. Routing tests describe domains. Mailbox ownership and external receipt require their own checks.

## 9. Beyond the product

An opt-in introduction flow could connect a founder who has an evidenced hiring need with a candidate who has relevant proof of work. Track founder acceptance and qualified follow-up conversations in that future flow.
