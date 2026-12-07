# FirstReach

[![React](https://img.shields.io/badge/React-UI-20232A?logo=react&logoColor=61DAFB)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-Application-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/) [![Firebase](https://img.shields.io/badge/Firebase-Authentication-FFCA28?logo=firebase&logoColor=111111)](https://firebase.google.com/docs/auth) [![Playwright](https://img.shields.io/badge/Playwright-Browser%20tests-2E7D32?logo=playwright&logoColor=white)](https://playwright.dev/)

FirstReach helps students and early-career engineers find founders, recruiters, and engineering teams at India-linked startups. Upload a résumé or use the sample profile, see the evidence behind each match, then draft and track an introduction.

**150 companies · 258 professional profiles · 734 evidence records**

[Live app](https://first-reach-iota.vercel.app/) · [Live reviewer demo](https://first-reach-iota.vercel.app/demo/) · [Run locally](#reviewer-demo) · [Watch the walkthrough](docs/FirstReach_Reviewer_Demo.webm) · [Screenshots](#screenshots) · [Architecture](#system-architecture) · [Tech stack](#tech-stack) · [File structure](#file-structure)

[![FirstReach profile with role, company, and source evidence](docs/screenshots/02-profile.png)](docs/screenshots/02-profile.png)

<a name="reviewer-demo"></a>

## Run the reviewer demo

> [!TIP]
> Start here to try the full workflow without an account, an API key, or a live email send.

You need Git and Node.js 22.12 or newer.

~~~powershell
git clone https://github.com/Mayank2142/FirstReach.git
cd FirstReach
npm ci
npm run build:reviewer
npm run preview:reviewer
~~~

Open [FirstReach reviewer demo](http://127.0.0.1:4174).

1. Open **Background** and use the sample résumé, upload a text-based PDF, or enter your details. Confirm which details to use.
2. Open **Matches**. Search by name or company, filter by role, or use **Find by campus**. The match card shows the reason and its source.
3. Choose **View profile** to inspect the person’s role and company evidence. Save the profile or choose **Draft an email**.
4. Pick a draft purpose, edit the subject and body, and select **Save test draft**. In reviewer mode this saves the exact revision to the tracker.
5. Open **Tracker** to see drafts, shortlist activity, next actions, and simulated replies.

## Screenshots

| Find the right people | Review an introduction | Track the outcome |
| --- | --- | --- |
| [![Role filters and match reasons](docs/screenshots/01-matches.png)](docs/screenshots/01-matches.png) | [![Email draft with the supporting source beside it](docs/screenshots/03-draft.png)](docs/screenshots/03-draft.png) | [![Tracker with a captured draft](docs/screenshots/04-tracker.png)](docs/screenshots/04-tracker.png) |

## What makes FirstReach different

A student with a log-analysis project can match with SigNoz through its documented log-management product. FirstReach carries that source and the student’s confirmed project detail into the draft, where the student can review both before saving it. [SigNoz log management](https://signoz.io/docs/logs-management/overview/)

- **India-focused company catalog.** Explore 233 founders and co-founders alongside 25 recruiters, engineers, managers, and other professionals.
- **Evidence beside the recommendation.** Campus, employer, projects, skills, and sector signals help rank contacts. Each draft starts from a candidate-confirmed detail and a cited company or professional fact.
- **From job posting to outreach.** Save a posting, mark its status, compare requirements with your profile, shortlist relevant people, and track the next action.
- **Account-free assessment.** The reviewer can import a sample résumé, inspect a match, edit a draft, and check the tracker from a fresh checkout. The assignment flow uses test recipients.
- **Optional Apollo lookup.** Check one reviewed profile for a LinkedIn link, reported role and location, and a company-domain work email when available. The curated catalog remains the source for ranking.

## Production settings

The Vercel deployment serves the Firebase workspace at the root and the public reviewer demo at `/demo/`. Save the Firebase web settings and optional Gmail OAuth client ID as Production environment variables. Add the stable hostname to Firebase Authentication’s authorized domains and the HTTPS origin to the Gmail OAuth client.

For Apollo on Vercel, set `FIRSTREACH_OWNER_UID` to the owner’s UID from Firebase Authentication and save `APOLLO_API_KEY` as a server-only Production secret with People Enrichment access. Redeploy, then sign in as that Firebase user and open **Matches → View profile → Look up with Apollo**. The [deployment capability](https://first-reach-iota.vercel.app/api/capabilities) reports whether the settings are present. A successful profile lookup separately confirms provider access.

Set `FOUNDER_CONTACTS_JSON` only to enable the separate private contact file. Keep the Apollo key and private contact file outside Git and the browser build.

## Signed-in workspace and Apollo

Copy the example configuration if you are setting up a fresh checkout. Keep existing values if the file already exists.

~~~powershell
Copy-Item .env.example .env.local
~~~

1. Set the four Firebase web app settings shown in **.env.example**. Enable Email/Password and Google if you want both sign-in methods. Add your local hostname to Firebase Auth’s authorized domains if required.
2. Add **APOLLO_API_KEY** in **.env.local** using an Apollo key with People Enrichment access. Use the server-side variable exactly as named.
3. Run **npm run dev** and open the address Vite prints. You can also run **npm run build**, then **npm run preview** at [port 4173](http://127.0.0.1:4173).
4. Sign in, open **Matches → View profile**, and click **Look up with Apollo**. Restart the server after changing the key.

The local server sends the reviewed name and company domain to Apollo’s People Enrichment endpoint. It displays returned details only after the name and current employer domain match. LinkedIn links are returned by Apollo. The app requests work details and leaves personal email, phone, and waterfall enrichment disabled. Results appear in the current profile view and are excluded from the public catalog, screenshots, and submission demo.

Apollo separates People Search from People Enrichment. Search discovers candidates and excludes email and phone fields. FirstReach enriches a selected person from its own directory. Endpoint access and credits depend on your account. Free-plan enrichment requires an eligible account registered with a work email. An eligible lookup can use credits. [People Search](https://docs.apollo.io/reference/people-api-search) · [People Enrichment](https://docs.apollo.io/reference/people-enrichment) · [Apollo credits](https://docs.apollo.io/docs/api-pricing)

### Contact evidence and email

**Show founder email** and **Show company email** use documented contact routes when a private reviewed contact file is available. Shared inboxes are labeled separately. Apollo-reported email status and actual mailbox deliverability are separate checks.

Drafts keep the reviewed subject and body. The reviewer captures drafts locally. The signed-in app can optionally use Gmail OAuth with the Gmail API enabled, authorized JavaScript origins, and **VITE_GOOGLE_OAUTH_CLIENT_ID** configured before building. Choose **My inbox** for a self-test. The included SMTP test runs against a controlled loopback mailbox. [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)

## System architecture

```mermaid
flowchart TD
    Sources["Reviewed CSVs"] --> Build["Validate and build the catalog"]
    Build --> Catalog["Versioned JSON catalog"]
    Catalog --> App["FirstReach browser app"]
    Resume["Résumé PDF, pasted text, or sample"] --> App
    App --> Ranking["Rank contacts and explain matches"]
    Ranking --> Draft["Review and edit an introduction"]
    Draft --> Tracker["Capture the draft and track follow-up"]
    Tracker --> Storage["Browser localStorage"]
    App --> Auth["Optional Firebase sign-in"]
    App --> Lookup["Optional local lookup API"]
    Lookup --> Apollo["Apollo People Enrichment"]
    Draft --> Gmail["Optional manual Gmail send"]
```

1. **Build the directory.** `npm run data:build` validates the reviewed CSVs and writes `public/catalog/v1.json`.
2. **Run the core workflow in the browser.** The app extracts searchable résumé text, ranks people using confirmed details, builds editable introductions, and captures the reviewed draft. The reviewer and signed-in workspaces use separate browser storage.
3. **Enable integrations as needed.** The local Node.js server validates the Firebase session for Apollo lookups and keeps the key server-side. Gmail sending needs separate Google OAuth consent. The optional Cloudflare Worker can run fixed-recipient delivery tests and evaluate constrained draft openings.

## Tech stack

| Layer | Tools | What they do |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, CSS, Lucide | Renders the profile, discovery, draft, and tracker screens. |
| Résumé intake | PDF.js and TypeScript | Extracts searchable PDF text and suggests profile fields in the browser. |
| Data and ranking | Reviewed CSVs, validated JSON, deterministic scoring | Builds the public catalog and ranks people using sourced match signals. |
| Storage | Browser `localStorage` | Saves profiles, drafts, opportunities, and tracker history in the current browser. |
| Backend and integrations | Node.js, Firebase Auth, Apollo, Gmail API, optional Cloudflare Workers | Handles authentication, professional lookup, manual Gmail sending, and configured owner tests. |
| Testing | Vitest, Playwright, loopback SMTP fixture | Checks application rules, the browser workflow, and controlled delivery behavior. |

## File structure

| Path | Start here for |
| --- | --- |
| [`src/App.tsx`](src/App.tsx) | App entry flow and workspace orchestration |
| [`src/pages/`](src/pages/) | Background, discovery, profile, draft, and tracker screens |
| [`src/domain/`](src/domain/) | Catalog validation, match scoring, draft rules, and outreach state |
| [`src/services/`](src/services/) | Authentication, résumé parsing, and API clients |
| [`src/storage/`](src/storage/) | Account-scoped and reviewer browser storage |
| [`data/reviewed/`](data/reviewed/) | Reviewed people, companies, aliases, and source records |
| [`data/research/`](data/research/) | Redacted contact research, DNS observations, and cost calculations |
| [`public/catalog/v1.json`](public/catalog/v1.json) | Generated directory consumed by the browser |
| [`scripts/`](scripts/) | Catalog build, preview servers, and verification commands |
| [`worker/`](worker/) | Optional Cloudflare Worker routes and contact lookup handler |
| [`tests/`](tests/) | Automated application and API tests |
| [`docs/`](docs/) | Screenshots, the walkthrough, and methodology |

## Jobs and follow-up

In **Find for a role**, choose **Browse company listings** to see India-based roles from participating Ashby job boards. A dated snapshot is available in the reviewer demo and when the feed is unavailable. Check each original posting before applying.

In the signed-in tracker, **Open in Google Calendar** opens a calendar event for review. **Check Gmail for reply** requests permission to check the metadata of one Gmail thread and records a reply from the matching recipient. **Verify inbox receipt** checks the inbox label for a self-test.

The tracker also offers an opt-in Firestore backup and restore. Deploy the included owner-only [Firestore rules](firestore.rules) before enabling it in production. Restoring can replace the workspace in the current browser, so FirstReach asks for confirmation. Firebase users must explicitly save or restore their backups.

The [pilot routing endpoint](https://first-reach-iota.vercel.app/api/contact-routing) checks public MX records for the eleven pilot domains. MX records show domain routing. The research file records mailbox observations separately.

## Verify the project

~~~powershell
npm test
npm run build
npm run build:reviewer
npx playwright install chromium
npm run test:reviewer
npm run test:smtp
~~~

The résumé parser reads text-based PDFs. Pasting résumé text or entering details manually works for scanned documents. Profiles, drafts, and tracker data are stored in the current browser. Reviewed contact coverage is incomplete, and mail routing alone cannot establish whether a specific mailbox works.

[Public methodology Google Doc](https://docs.google.com/document/d/1dVoV0h9zbPSzIbPdp86KHB2RnUJxmXzbOFgrZqUX5X0/edit?usp=sharing) · [Methodology in the repository](docs/Proofr_Methodology.md) · [Redacted email research and cost model](data/research/README.md)

## License

FirstReach source code is available under the [MIT License](LICENSE).
