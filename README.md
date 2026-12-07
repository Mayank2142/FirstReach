# FirstReach

FirstReach helps students find founders at startups with ties to India. Open a profile to see why it matched, write an introduction, and save a test draft.

## Reviewer demo

From a clean clone with Node.js installed:

```powershell
npm ci
npm run build:reviewer
npm run preview:reviewer
```

Open the [reviewer demo](http://127.0.0.1:4174). It starts with a synthetic project match. Open the first founder, check the contact source, edit a draft, save it, and simulate a reply. Choose **Try campus sample** for the campus workflow. Background includes a downloadable sample résumé. **Reset demo** clears reviewer activity in that browser.

The reviewer build uses synthetic recipients and local test capture. It requires zero Firebase, Google, Cloudflare or mail credentials. The signed-in build uses the account workflow below. Run `npm run test:reviewer` against a reviewer build to verify the demo.

For job-based outreach, open **Matches → Find for a role**, save a posting, and review how its requirements map to your background. Saved founders, draft history, and follow-up dates appear in **Tracker**. The batch action prepares editable introduction drafts for individual review.

## Run the included build

Open PowerShell in the project folder and run the following with Node.js installed. This preview uses the existing production build and requires no package installation.

```powershell
node scripts/serve-preview.mjs
```

Open the local preview, sign in, and choose **Try a sample** for a SigNoz project match. **Find campus matches** saves your background and shows every reviewed founder affiliated with a school or campus you entered. Each card links to the affiliation source. **Try a campus match** without a school entered opens the 27-founder VIT example. [Local preview](http://127.0.0.1:4173)

Open a founder, review the source, edit a draft, select **Save test draft**, and try **Simulate reply**. Your profile and drafts stay in this browser.

The Background page shows **Import résumé text or PDF** by default. Choose a PDF to see its extracted text and profile suggestions, or paste text and select **Suggest profile fields**. Pick individual fields or use **Select all fields**, then choose **Copy selected fields**. Selected suggestions replace their corresponding fields. The résumé stays in the browser.

## Sign in

Choose **Sign in** from the FirstReach home page. Sign in with an email and password or choose **Continue with Google** to open your workspace. You can create an account or request a password reset from the same screen. Each account has its own workspace in the current browser. A direct link to an application page opens after you sign in.

To configure another checkout, copy `.env.example` to `.env.local` and fill in the four values from your registered Firebase web app under **Project settings → General → Your apps**. Enable **Email/Password** and **Google** under **Authentication → Sign-in method**. Add the hostname where you run FirstReach to **Authentication → Settings → Authorized domains**. Run `npm run build` to update the preview. [Firebase web setup](https://firebase.google.com/docs/web/setup) · [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)

## Send a reviewed draft with Gmail

Sign in to FirstReach with an address that has a Gmail or Google Workspace mailbox. On **Review your email**, check the sender and choose **My inbox** or **Founder**. For a founder, enter their email address. Click the send button and give Google permission using the same address shown in **From**. Gmail sends the exact reviewed subject and message. The tracker records Gmail's response in the signed-in workspace. If the result is uncertain, check Gmail's Sent folder before trying again.

To enable this feature on a deployment, configure these settings in your Google Cloud project.

1. Enable the **Gmail API**. [Gmail API in Google Cloud](https://console.cloud.google.com/apis/library/gmail.googleapis.com)
2. Configure the OAuth consent screen for `openid`, `email`, and `https://www.googleapis.com/auth/gmail.send`. For an external app in testing, add the sender under **Audience → Test users**. Public access to the send scope can require verification. [Consent screen setup](https://developers.google.com/workspace/guides/configure-oauth-consent) · [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
3. Use a **Web application** OAuth client with your website origin under **Authorized JavaScript origins**. For local testing, include the exact origin you use, such as `http://localhost:5173`. Set `VITE_GOOGLE_OAUTH_CLIENT_ID` to that client ID in `.env.local` or your build environment, then rebuild. [Web OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

FirstReach uses the Google access token in the browser for the current send. The login session is managed by Firebase. Preview builds without the OAuth client ID continue to support test drafts.

## Develop and test

Node.js 22.12 or newer is required for the source toolchain.

```powershell
npm ci
npm run data:build
npm run dev
```

```powershell
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:smtp
npm run evaluate:openings
```

Run the browser and sign-in checks with the Firebase Authentication emulator.

```powershell
firebase emulators:exec --only auth --project demo-firstreach "npm run test:browser && node scripts/auth-smoke.mjs"
```

To use an existing Chromium installation, point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable before running the browser test.

PDF import is included in the preview and production build. FirstReach reads selectable text from up to 10 pages and 40,000 characters in PDFs up to 8 MB. For image-only scans, paste text from a searchable copy or fill in the fields directly. [PDF.js project](https://mozilla.github.io/pdf.js/getting_started/)

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/pages/` | Sign-in, Background, Matches, Founder detail, Draft review, and Tracker |
| `src/domain/` | Catalog validation, explainable matching, draft and capture rules |
| `src/storage/` | Versioned browser workspace and safe recovery |
| `data/reviewed/` | Reviewed company, founder, evidence and alias rows |
| `public/catalog/v1.json` | Versioned public catalog built from those rows |
| `worker/` | Same-origin AI and fixed-recipient owner API |
| `tests/` | Catalog, ranking, persistence, and Worker contract tests |

The catalog includes 99 companies, 163 founders, and 514 source records, with founder affiliations across 49 campus and institution groups. Enter a school such as Plaksha University, IIT Jodhpur, IIIT Hyderabad, IIM Indore, or BIT Mesra to see its reviewed founders and their industries. Company products, India connections, founder roles, and campus affiliations have source links. Curated tags support matching. A hiring claim requires dated evidence.

## Optional Cloudflare integration

With the build present, use Cloudflare Wrangler to run or deploy `wrangler.jsonc` in your own account. The browser draft editor uses an editable template. The Worker has a separate Workers AI binding for running the opening evaluation. [React on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/) · [Workers AI binding](https://developers.cloudflare.com/workers-ai/configuration/bindings/)

The owner-test route stays unavailable until a private configuration supplies all of the following.

- An `EMAIL` binding with `destination_address` set to the verified owner inbox.
- `OWNER_FROM` and `OWNER_TEST_TO` set to the verified sender and that same owner inbox.
- A private `OWNER_SEND_SECRET` of at least 24 characters and the owner cooldown binding.

Keep private deployment config and credentials outside source control. The app accepts only the reviewed draft fields and uses the configured address. **Save test draft** stores a copy in the browser. Provider acceptance and actual inbox receipt are tracked separately. [Email Sending binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/)

The normal local preview keeps integrations off. The automated opening evaluation uses eight synthetic cases against the actual Worker validation. To evaluate a deployed model, set `PROOFR_EVALUATION_ORIGIN` to its HTTPS origin and `PROOFR_EVALUATION_MODEL` to the deployed model ID before running the same command. A live Cloudflare deployment, live AI comparison, and real owner receipt require the configured account.

### Local SMTP fallback

Use `npm run preview:owner` after a build. This starts a loopback-only server and reuses the same Worker API validation. The SMTP driver uses Python 3's standard library. Set the following in your private environment.

| Variable | Value |
| --- | --- |
| `OWNER_FROM`, `OWNER_TEST_TO` | Your verified sender and the single verified owner inbox |
| `OWNER_SEND_SECRET` | Private, at least 24 characters |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_MODE` | Your permitted SMTP host and port, with `starttls` or `ssl` |
| `SMTP_USER`, `SMTP_PASSWORD` | Both if the SMTP server requires authentication |
| `PROOFR_PYTHON` | Optional path to Python when the `python` command is unavailable |

The isolated `npm run test:smtp` test uses a synthetic loopback mailbox to check recipient refusal, catch-all acceptance, exact MIME text and the authorization guard. [Python SMTP documentation](https://docs.python.org/3/library/smtplib.html)

## Research notes

The [redacted pilot](data/research/README.md) records an initial first-party review of 12 founders across 11 domains. Its contact discovery, DNS observations, and mailbox verification outcomes are reported separately.

The [methodology and release status](docs/Proofr_Methodology.md) records the tested workflow, evidence, costs, and observed integration limits.

## References

FirstReach adapts review and deduplication ideas from [Seedreach](https://github.com/Poushali-02/seedreach), the pipeline separation in [Job Outreach](https://github.com/Aariz1001/job-outreach), and form feedback from [Cold Emailer](https://github.com/harshmriduhash/Cold-Emailer).
