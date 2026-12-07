# FirstReach remaining implementation plan

**Goal.** A student can choose a relevant founder, understand the evidence for contacting them, review the exact message, and see the outcome in a test workspace. The highest-priority delivery is a public reviewer demo that works with synthetic candidate data and a controlled mail path.

## 1. Verified gaps and build order

The baseline is the current FirstReach checkout, including the local CGPA cleanup. The bundled catalog covers 99 India-linked companies, 163 founders, and 514 evidence records. It contains zero reviewed hiring records. The public home page leads to sign-in for workspace routes. The draft editor accepts a manually entered founder address, and the tracker displays test drafts, owner-inbox attempts, Gmail attempts, and a simulated reply. [Project README](../README.md) · [Catalog](../public/catalog/v1.json) · [Current methodology](Proofr_Methodology.md)

| Order | Missing deliverable | Done when |
| --- | --- | --- |
| P0 · 1 | Credential-free reviewer demo | A fresh browser runs résumé sample → campus or project match → founder source → edited draft → test capture → simulated reply. |
| P0 · 2 | Contact evidence on founder and draft screens | Each reviewed pilot result shows a source, review date, and clear address status. The original address research stays redacted in public outputs. |
| P0 · 3 | Research evidence and submission verification | The fixed pilot has a dated result and reproducible cost calculation. The exact revision, demo link, and methodology are checked from a fresh session. |
| P1 · 4 | Find people for a specific job | A pasted posting becomes a saved opportunity, with evidence for which candidate facts fit and a clear indication of whether the opening was reviewed. |
| P1 · 5 | Shortlist, draft intent, and contact history | A founder can be saved before drafting. Intro, role inquiry, referral, and follow-up drafts stay attached to the same contact or opportunity. |
| P1 · 6 | Outreach workflow and reminders | The tracker records stages, notes, next-action dates, and repeat-recipient warnings. Established draft snapshots and send history survive the upgrade. |
| P2 | Integrations and additional workflow features | Each enhancement has a demonstrated use case, an isolated implementation, and an explicit consent model where an external account is involved. |

Contact evidence can be built alongside the reviewer route. Ship the submission from the P0 checkpoint. Job-based matching, reminders, and connected services can ship afterward.

## 2. P0 · Public reviewer demo

**Entry and data**

- Add a public **Try demo** entry on a reviewer deployment with a dedicated build mode, such as `VITE_APP_MODE=reviewer`. Let the first link open a ready-to-use synthetic sample. Keep the current Firebase sign-in workflow for the signed-in app.
- Reuse the Background, Matches, Founder, Draft, and Tracker components through a workspace shell that takes an explicit mode. Allocate a dedicated browser storage namespace for reviewer data. Include a **Reset demo** control for a fresh run.
- Offer a campus fixture and a project-fit fixture. Keep the first full pass short enough to record in about 90 seconds. Provide a synthetic text PDF for the import path and an editable manual fallback.

**Delivery**

- Serve the reviewer build with public catalog assets and browser-only test capture as its only transport. The draft editor shows **Save test draft** and explains what the action records.
- Use the existing local SMTP fixture for protocol testing or the existing fixed-owner route in an isolated, configured test environment. The owner route chooses its recipient server-side, retains authentication and throttling, and records provider acceptance and observed receipt as distinct events.
- Verify static deep links on the chosen host. If using the existing Cloudflare Worker, retain SPA asset fallback and Worker-first routing for `/api/*`, so disabled APIs return an API response rather than the app shell. [Cloudflare SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)

**Acceptance**

1. A fresh browser completes the reviewer flow with zero email or OAuth setup.
2. Editing a draft and refreshing preserves the exact subject and body. One approved draft revision produces one test snapshot.
3. A simulated reply updates the demo journey. Provider acceptance and inbox receipt retain their actual values.
4. The reviewer build makes zero outbound mail calls. Opening the regular workspace URL still requires the normal account flow.
5. Check keyboard navigation, a phone-width viewport, missing catalog data, and browser storage recovery.

## 3. P0 · Contact discovery and source evidence

**Data**

Add a reviewed contact dataset keyed by stable founder and company IDs. Extend the existing catalog builder and validator to emit safe metadata. Publish a source link or date only when it is appropriate for the public catalog.

| Field | Rule |
| --- | --- |
| `id`, `founderId`, `companyId` | Stable IDs. Referenced founder must belong to the referenced company. |
| `kind` | `named_work_route`, `company_inbox`, `official_contact_page`, `ambiguous`, `not_found`, or `not_checked`. |
| `sourceUrl`, `checkedOn` | HTTPS source and review date for inspected records. Use `not_checked` for a record with no inspection. |
| `routingStatus`, `mailboxStatus` | Optional outcomes of separate checks, each with its own recorded observation. Default to unknown when a check is unavailable. |
| `published` | Human review approval for the redacted public metadata. Keep raw candidates and private notes in the existing private research area. |

**UI and research**

- On the founder page and draft review, show **Named work contact**, **Company contact**, **Contact page**, or **Contact unknown** with the source and review date when available. Mark ambiguous evidence as such and leave the recipient field empty. A company inbox belongs to the company route.
- The reviewer chooses a synthetic recipient for the test. In the signed-in draft editor, select a documented contact route and let the user confirm any address they enter. Keep real addresses out of shared catalog assets and demo fixtures.
- Start with company team, contact, and careers pages, founder-published professional contact pages, and official startup portfolios for discovery. Record the page checked, ownership evidence, outcome, and minutes spent. Reuse checks per domain. DNS routing is a domain observation.
- Recheck the existing 12-founder sample under the same labels. The recorded baseline is one clearly attributed candidate, five role inboxes, one ambiguous result, and five no-address outcomes. All 11 domain checks were unknown in that environment. For a permitted free provider check, record eligible, submitted, and passed counts separately. For submission, use approved free access and owner-controlled test mail. [Redacted pilot](../data/research/README.md)

**Acceptance**

- Seeded examples exercise every contact label. The build flags invalid URLs, founder/company mismatch, duplicates, and inconsistent evidence dates.
- A contact record that disappears from an updated catalog leaves the saved draft readable and prompts the user to reconfirm the recipient.
- Public JSON, screenshots, fixtures, and the submission document use synthetic or redacted addresses. Report publicly found contacts, mailbox checks, and observed test receipts independently.

## 4. P1 · Match a real opportunity

- Add **Find by campus** and **Find for a role** entry points to Matches. The role path accepts a job title, company, HTTPS posting URL, and selected posting text. A user-provided link is recorded as a saved lead. A reviewed opening requires source evidence, review status, and a check date.
- Introduce an account-local `Opportunity` record with `id`, `companyId` or a typed company name, title, source URL, selected requirement tags, optional location, review state, and timestamps. Archive closed postings. A missing founder in the catalog still permits an opportunity note.
- Reuse the exact campus alias matcher and the current product, project, and skills evidence. Add role requirements explicitly confirmed by the user and match those against confirmed candidate facts. Show the evidence behind a role match, including a link to the original posting when it supplied the claim. Keep the order deterministic, including ties.
- Implement the first version using pasted text and source links. When the manual path is stable, a read-only adapter for explicitly supported company job boards can return listings. An official Greenhouse board is one possible adapter. A user selects the listing and confirms its context. [Greenhouse public Job Board API](https://docs.greenhouse.io/job-board.html)
- Add lightweight founder filters for campus, company or sector, and supported evidence. Save founders before drafting. Introduce reusable saved searches when reviewers actually use more than one search.

**Acceptance.** VIT Vellore still yields the six current fixture matches, even after importing a CGPA suffix. A reviewed opening and an unreviewed pasted posting display different states. A closed role cannot generate copy claiming the company is still hiring. A missing role leaves a usable founder networking draft.

## 5. P1 · Draft intent, review, and outreach tracker

**Drafts**

- Extend the existing draft record with optional `opportunityId`, `intent`, and a contact route reference. Older drafts default to the existing introduction intent. Offer **Introduction**, **Ask about a role**, **Referral request**, and **Follow up**. A follow-up references an earlier attempt and can start from its recorded context.
- Render a plain-language base template using one confirmed candidate fact and one cited founder, company, or job fact. Keep the current evidence panel. Add the intent, recipient context, and any earlier outreach link to that review. Every send or capture uses the exact revision displayed.
- Treat recipient changes as a fresh review. Reuse revision-level deduplication and add a visible warning when a recipient or contact route already appears on another opportunity. A generic company inbox can be shared across founders, so check the destination history as well as founder ID. Use a local in-flight reservation and avoid retrying an uncertain delivery automatically.

**Tracker**

Use one account-local outreach record per saved founder and opportunity combination. A networking contact may have no opportunity. Keep the existing immutable snapshots and attempt IDs linked to that record.

| State or field | How it updates |
| --- | --- |
| **Saved** | User shortlists the founder. |
| **Drafted** | A draft exists, with a link to resume editing. |
| **Test draft saved** or **Test sent** | Exact snapshot recorded. Show **Test sent** only after the controlled test adapter accepts a send, and use the adapter evidence to label receipt separately. |
| **Replied** or **Chat booked** | User records the outcome. Reviewer actions carry a visible **Simulated** label and use only the demo workspace. |
| **Follow-up due** | Optional date on the outreach record. Surface due items in a tracker filter. Record the reminder in the app. |
| **Archived** | User archives the work while draft revisions and outcomes remain available. |

Version the workspace parser and migrate existing profiles, drafts, captures, owner attempts, and Gmail attempts without altering their text or IDs. Keep new browser records scoped to the signed-in account or demo namespace. Use validated defaults and stable IDs so rebuilds and refreshes remain repeatable. Start with one list and filters. Add a board view or summary when the event history is populated.

**Acceptance.** Save then draft once, click capture twice, refresh, and verify one snapshot. Add a second opportunity for the same contact and show earlier outreach. Test an old workspace, a blocked storage session, a stale source, and a display name or address edit between review and capture.

## 6. API and work breakdown

The first release reuses the existing TypeScript, React, Vite, account-scoped browser workspace, and catalog builder.

| Interface | Implementation |
| --- | --- |
| `GET /catalog/v1.json` | Add optional validated contact metadata while keeping existing company, founder, and evidence IDs. Older catalogs simply show the appropriate unknown contact label. |
| `GET /api/capabilities` | Reuse the current endpoint for configured test and optional services. A reviewer deployment defaults to local capture when a capability is unavailable. |
| `POST /api/test-send` | Keep the owner destination controlled by server configuration. Test input validation, auth, rate limits, duplicate attempts, and unknown outcomes with fixtures. |
| `POST /api/polish` | Keep the existing optional evaluation path and deterministic template fallback. If a live comparison is run for the methodology, capture actual result counts using synthetic examples and the existing evidence-only contract. |
| Opportunity, shortlist, tracker | Add typed browser operations first. Plan migrations in `src/storage/workspace.ts`, pass mode and record state through `src/App.tsx`, and reuse the current page components and domain helpers. |

**Build checkpoints**

1. Implement the reviewer mode and acceptance tests in the existing browser smoke suite. Verify the assignment can be reviewed before doing more feature work.
2. Add contact schema and UI, then complete a redacted source fixture and rerun the frozen pilot when access permits. Include upstream public sources and checked dates in the changes.
3. Ship the reviewer demo and submission documentation at a named revision. Complete the role workflow and the tracker in separate follow-up checkpoints with migration tests.
4. Test code in a clean checkout using the catalog build, type check, unit tests, production build, browser smoke, and controlled SMTP smoke. Keep the existing Google logo and CGPA fixes in the tested release candidate.

## 7. P0 · Submission proof and measurement

- Open the hosted reviewer URL or the reproducible repo demo from a fresh browser. Verify that the link, sample, and deep links are accessible to the intended reviewer. Record a short demo of the complete test workflow and the exact Git revision. Update the README and methodology with the behavior you actually checked.
- Run a dated contact pilot with the original denominator. Log actual person-minutes, unique domains, address candidates, role inboxes, eligible provider checks, actual provider checks, and observed outcomes. If a check is unavailable, use an explicit unknown outcome and retain the reason.
- Report measured spend for the pilot. Calculate a labor-plus-tool projection per 1,000 founders as `1,000 × (labor cost + tool cost) ÷ founders investigated`. State the wage assumption, credit usage, and whether domain reuse is included. Keep any unmeasured outcome unmeasured.
- Update the assignment methodology in the required order. Cover approach and reference videos, data sources, email finding, matching, tools, architecture, costs, limitations, and one proposed enhancement. Verify the intended reader can open it before including it in the submission form.
- Keep a release checklist with the developer run commands, expected fixture results, actual program output, and an explicit note on whether any optional owner-only or live model checks ran.

## 8. P2 · Product follow-ons after the demo

| Feature | First implementation and proof |
| --- | --- |
| **Calendar** | Start with a manually recorded chat time and timezone. Add user-approved calendar event creation with a separate permission flow when there is demonstrated use. Validate timezone, confirmation, and duplicate events. [Google Calendar event creation](https://developers.google.com/workspace/calendar/api/guides/create-events) |
| **Batch draft preparation** | Let users select a shortlist and prepare separate editable drafts. Save the result and validation outcome per founder, skip existing equivalent drafts, and review each recipient and message individually. |
| **Inbox replies and scheduled sending** | Use the tracker’s manual reply and due-date actions first. Any future reply sync needs separately consented inbox access, sender/thread reconciliation, and a disconnect flow. Future scheduling needs an approved draft revision, explicit recipient, timezone, cancellation, and idempotent delivery. Gmail’s send scope provides send access. [Gmail OAuth scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) |
| **Cross-device workspace** | Add opt-in account sync only after making browser persistence reliable. Use per-user authorization, deletion, an explicit sync status, and an import/migration path for existing local data. Keep test history and account identity isolated. |
| **Dashboard and export** | Add counts by stage and an explicit user-initiated export after tracker events are stable. Show demo activity alongside its visible labels. Export only the records and fields the user selects. |
| **Opt-in introductions** | Let a founder publish a current hiring need and opt in to relevant candidate introductions. Measure accepted introductions and qualified conversations. Keep founder and candidate approval at each step. |

## Reference takeaways

- Mapped’s product walkthrough connects profile intake, ranked people, evidence beside the draft, and next actions. [Mapped demo](https://mpped.com/images/landing-v2/hero-demo.mp4) · [Mapped workflow](https://mpped.com/#how)
- Jobreach ties the message to a specific opening. Simplify ties follow-ups and referrals to the application context. InTouch shows why recipient history belongs near draft review. [Jobreach](https://jobreach.app/) · [Simplify documentation](https://help.simplify.jobs/en/articles/7827896-use-ai-email) · [InTouch](https://www.intouchcopilot.com/)
