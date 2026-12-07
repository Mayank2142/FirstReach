# FirstReach

FirstReach helps students find founders, recruiters, and engineering teams at companies with ties to India. Start with your résumé or a sample profile, see why someone matched, then review an introduction and track the outcome.

**208 source-backed profiles · 108 companies · 600 evidence records**

<a name="reviewer-demo"></a>

## Run the reviewer demo

You need Node.js 22.12 or newer. The reviewer demo uses sample data and runs without accounts or API keys.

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

### Screenshots

| Role filter | Source-backed profile |
| --- | --- |
| ![Matches showing the talent acquisition filter](docs/screenshots/01-matches.png) | ![Professional profile with role and company evidence](docs/screenshots/02-profile.png) |

| Draft review | Outreach tracker |
| --- | --- |
| ![Editable outreach draft with supporting evidence](docs/screenshots/03-draft.png) | ![Tracker showing the saved test draft](docs/screenshots/04-tracker.png) |

[Recorded reviewer walkthrough](docs/FirstReach_Reviewer_Demo.webm)

## What makes FirstReach different

- **India-focused company catalog.** Explore 183 founders and co-founders alongside 25 recruiters, engineers, managers, and other professionals.
- **Evidence beside the recommendation.** Campus, employer, projects, skills, and sector signals help rank contacts. Each draft starts from a candidate-confirmed detail and a cited company or professional fact.
- **From job posting to outreach.** Save a posting, mark its status, compare requirements with your profile, shortlist relevant people, and track the next action.
- **Account-free assessment.** The reviewer can import a sample résumé, inspect a match, edit a draft, and check the tracker from a fresh checkout. The assignment flow uses test recipients.
- **Optional Apollo lookup.** Check one reviewed profile for a LinkedIn link, reported role and location, and a company-domain work email when available. The curated catalog remains the source for ranking.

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

<a name="tech-stack"></a>

## Tech stack and project layout

| Area | Tools |
| --- | --- |
| Interface | React, TypeScript, Vite, CSS, Tailwind CSS, Lucide |
| Résumé extraction | PDF.js and browser-side text parsing |
| Directory and ranking | Reviewed CSVs, validated JSON, deterministic scoring and browser storage |
| Authentication | Firebase Authentication for the signed-in workspace |
| Optional services | Local Node.js Apollo lookup, Gmail OAuth, Cloudflare Workers for owner-test and model evaluation |
| Tests | Vitest, Playwright, controlled SMTP fixture |

| Path | Purpose |
| --- | --- |
| [src/pages](src/pages) | Background, search, profile, draft, and tracker screens |
| [src/domain](src/domain) | Catalog validation, ranking, and draft rules |
| [src/storage](src/storage) | Account-scoped and reviewer browser workspaces |
| [data/reviewed](data/reviewed) | Companies, people, sources, contact evidence, and aliases |
| [public/catalog/v1.json](public/catalog/v1.json) | Generated directory used by the app |
| [scripts](scripts) | Catalog build, preview, local Apollo, and verification commands |
| [worker](worker) | Optional Worker routes |
| [tests](tests) | Automated tests |
| [docs](docs) | Methodology, screenshots, and demo recordings |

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
