import { GmailCheck } from "../ui/GmailCheck";
import { useState, type FormEvent, type ReactNode } from "react";
import type { ContactRoute, Evidence } from "../domain/catalog";
import { validationMessage, type Capture, type Draft, type DraftChanges, type GmailAttempt, type OwnerAttempt } from "../domain/outreach";
import type { Match } from "../domain/matching";
import { intentLabels, reviewState, testRecipients, type Opportunity } from "../domain/pipeline";
import { sendOwnerTest } from "../services/api";
import { readReviewedEmail } from "../services/contactFile";
import { GmailSend } from "../ui/GmailSend";
import { ContactEvidence, contactLabels, usableContact, type RevealContactEmail } from "../ui/ContactEvidence";
import { EmptyState, Link } from "../ui/navigation";
import { SourceLink } from "./Discovery";

interface DraftPageProps {
  draft: Draft;
  match?: Match;
  evidence?: Evidence;
  contacts: ContactRoute[];
  revealEmail?: RevealContactEmail;
  contactsReady: boolean;
  hasEarlierOutreach: boolean;
  opportunity?: Opportunity;
  ownerTestConfigured: boolean;
  account?: { uid: string; email: string | null };
  gmailAttempts: GmailAttempt[];
  onGmailAttempt: (attempt: GmailAttempt) => void;
  onChange: (changes: DraftChanges) => void;
  onCapture: () => void;
  onAttempt: (attempt: OwnerAttempt) => void;
}

export function DraftPage({ draft, match, evidence, contacts, revealEmail, contactsReady, hasEarlierOutreach, opportunity, ownerTestConfigured, account,
  gmailAttempts, onGmailAttempt, onChange, onCapture, onAttempt }: DraftPageProps) {
  const [sending, setSending] = useState(false);
  const [gmailSending, setGmailSending] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [secret, setSecret] = useState("");
  const [notice, setNotice] = useState("");
  const [loadedContact, setLoadedContact] = useState<{ routeId: string; email: string }>();
  const [readingContact, setReadingContact] = useState(false);
  const availableContacts = contacts.filter(usableContact);
  const selectedRoute = availableContacts.find((route) => route.id === draft.contactId);
  const companyDomain = match?.company.domain;
  const reviewedEmail = loadedContact?.routeId === selectedRoute?.id ? loadedContact?.email : undefined;
  const staleContact = Boolean(draft.contactId && contactsReady && !availableContacts.some((route) => route.id === draft.contactId));
  const lockEditor = sending || gmailSending || readingContact;
  const founderPath = opportunity ? "/opportunities/" + opportunity.id + "/founders/" : "/founders/";

  async function loadContact(file: File, route: ContactRoute, domain: string) {
    setReadingContact(true);
    setLoadedContact(undefined);
    setNotice("");
    try {
      if (file.size > 256 * 1024) throw new Error("Use a contact file under 256 KB.");
      setLoadedContact({ routeId: route.id, email: readReviewedEmail(await file.text(), route, domain) });
    } catch (error) {
      setNotice(error instanceof SyntaxError ? "Choose a valid FirstReach JSON contact file." :
        error instanceof Error ? error.message : "The contact file could not be read.");
    } finally {
      setReadingContact(false);
    }
  }

  function capture() {
    const message = validationMessage(draft.subject, draft.body) ||
      (!account && !draft.testRecipient ? "Choose a sample recipient." : "");
    if (message) setNotice(message);
    else onCapture();
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !confirmation) return;
    const message = validationMessage(draft.subject, draft.body);
    if (message) { setNotice(message); return; }
    setSending(true);
    setNotice("");
    const result = await sendOwnerTest(draft, secret);
    setSecret("");
    setSending(false);
    setConfirmation(false);
    setNotice(result.message);
    if (result.state) {
      onAttempt({
        id: crypto.randomUUID(), draftId: draft.id, revision: draft.revision, founderId: draft.founderId,
        subject: draft.subject, body: draft.body, attemptedAt: new Date().toISOString(), state: result.state,
      });
    }
  }

  return <>
    <Link to={match ? founderPath + match.founder.id : "/matches"} className="back-link">← {match ? "Back to profile" : "Back to matches"}</Link>
    <div className="page-heading"><div><h1>Review your email</h1>
      {match && <p>{match.founder.name} · {match.company.name}</p>}
      <p>{intentLabels[draft.intent ?? "intro"]}{opportunity && " · " + opportunity.title}</p></div></div>
    <div className="split">
      <section className="panel content-panel editor" aria-label="Draft editor">
        <label className="field"><span>Subject</span>
          <input maxLength={160} value={draft.subject} readOnly={lockEditor} onChange={(event) => onChange({ subject: event.target.value })} />
        </label>
        <label className="field"><span>Message</span>
          <textarea rows={12} maxLength={5000} value={draft.body} readOnly={lockEditor} onChange={(event) => onChange({ body: event.target.value })} />
        </label>
        {(!account || availableContacts.length > 0 || draft.contactId) && <div className="sample-actions">
          {!account && <label className="field"><span>Sample recipient</span>
            <select value={draft.testRecipient ?? ""} onChange={(event) => onChange({
              testRecipient: testRecipients.find((address) => address === event.target.value),
            })}>
              <option value="">Choose a recipient</option>
              {testRecipients.map((address) => <option key={address}>{address}</option>)}
            </select>
          </label>}
          {(availableContacts.length > 0 || draft.contactId) && <label className="field"><span>Contact route</span>
            <select value={draft.contactId ?? ""} disabled={lockEditor || !contactsReady}
              onChange={(event) => {
                setLoadedContact(undefined);
                setNotice("");
                onChange({ contactId: event.target.value || undefined });
              }}>
              <option value="">{account ? "Manually confirmed address" : "Sample only"}</option>
              {draft.contactId && !availableContacts.some((route) => route.id === draft.contactId) &&
                <option value={draft.contactId} disabled>{contactsReady ? "Previous source unavailable" : "Loading contact evidence"}</option>}
              {availableContacts.map((route) => <option key={route.id} value={route.id}>{contactLabels[route.kind]}</option>)}
            </select>
          </label>}
        </div>}
        {account && companyDomain && selectedRoute &&
          (selectedRoute.kind === "named_work_route" || selectedRoute.kind === "company_inbox") &&
          <label className="field"><span>Load reviewed email from file</span>
            <input type="file" accept=".json,application/json" disabled={lockEditor} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void loadContact(file, selectedRoute, companyDomain);
            }} />
          </label>}
        {reviewedEmail && selectedRoute && <p className="gmail-address" role="status">
          <strong>{contactLabels[selectedRoute.kind]}</strong> {reviewedEmail}
        </p>}
        {staleContact && <p role="status" className="notice">Reconfirm the recipient. The previous contact source is unavailable.</p>}
        {hasEarlierOutreach && <p className="notice">This profile has an outreach history. <Link to="/tracker" className="source">View tracker</Link></p>}
        {draft.previousDraftId && <p><Link to={"/drafts/" + draft.previousDraftId} className="source">View original draft</Link></p>}
        {opportunity && ["stale", "closed"].includes(reviewState(opportunity)) &&
          <p className="notice">Check the role status before reusing this message.</p>}
        <div className="editor-footer"><span>Test drafts stay in this browser.</span><button className="button secondary" disabled={lockEditor || staleContact} onClick={capture}>Save test draft</button></div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {account && !staleContact && (contactsReady || !draft.contactId) && <GmailSend
          key={JSON.stringify([draft.contactId, reviewedEmail])} account={account} reviewedEmail={reviewedEmail} disabled={readingContact}
          draft={draft} attempts={gmailAttempts} onAttempt={onGmailAttempt} onBusy={setGmailSending} />}
        {account && ownerTestConfigured && <details className="owner-settings">
          <summary>Owner-only inbox test</summary>
          <form onSubmit={send}>
            <p>Send a copy of this draft to the configured test inbox.</p>
            <label className="field"><span>Owner access code</span><input type="password" autoComplete="off" value={secret} onChange={(event) => setSecret(event.target.value)} required /></label>
            <label className="check"><input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} /> Send to the test inbox</label>
            <button className="button secondary" disabled={sending || !confirmation} type="submit">{sending ? "Sending…" : "Send test email"}</button>
          </form>
        </details>}
      </section>
      <aside className="panel content-panel evidence-panel">
        <h2>Source for this draft</h2>
        {evidence ? <><p>{evidence.fact}</p><SourceLink evidence={evidence} /></> : <p>The original source is unavailable.</p>}
        {draft.candidateFact && <p className="profile-fact"><strong>{draft.candidateFact.label}</strong><br />{draft.candidateFact.value}</p>}
        {opportunity && <p><a href={opportunity.sourceUrl} className="source" target="_blank" rel="noreferrer">Original job posting</a></p>}
        <ContactEvidence routes={contacts} revealEmail={revealEmail} />
      </aside>
    </div>
  </>;
}

const dateDisplay = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date unavailable" : dateDisplay.format(parsed);
}

export function Tracker({ captures, attempts, gmailAttempts, matches, pipeline, onReply, onNote, onReceipt, onGmailReply }: {
  captures: Capture[]; attempts: OwnerAttempt[]; matches: Match[];
  gmailAttempts: GmailAttempt[];
  pipeline?: ReactNode;
  onGmailReply?: (attempt: GmailAttempt) => void;
  onReply: (id: string) => void; onNote: (id: string, note: string) => void; onReceipt: (id: string) => void;
}) {
  const names = new Map(matches.map(({ founder, company }) => [founder.id, `${founder.name} · ${company.name}`]));
  return <>
    <div className="page-heading">
      <div><h1>Outreach tracker</h1><p>See your saved drafts and email results.</p></div>
      <Link to="/matches" className="button secondary">Find people</Link>
    </div>
    {!pipeline && captures.length === 0 && attempts.length === 0 && gmailAttempts.length === 0 && <EmptyState title="No test drafts yet" action={<Link to="/matches" className="button primary">Go to matches</Link>}>
      Open a profile and save a test draft to see it here.
    </EmptyState>}
    {gmailAttempts.length > 0 && <section className="tracker-section" aria-label="Gmail sends">
      <div className="list-heading"><strong>Gmail sends</strong><span>{gmailAttempts.length} recorded</span></div>
      <div className="stack">{gmailAttempts.map((attempt) => <article className="panel content-panel tracker-card" key={attempt.id}>
        <div className="tracker-top"><div><h2>{attempt.subject}</h2>
          <p className="gmail-address">To {attempt.to} · {formatDate(attempt.attemptedAt)}</p></div>
          <span className="pill">{attempt.state === "sent" ? "Sent through Gmail" : "Check Gmail Sent"}</span>
        </div>
        <details className="snapshot"><summary>View sent draft</summary><pre>{attempt.body}</pre></details>
        {attempt.state === "sent" && onGmailReply && <GmailCheck attempt={attempt} onReply={() => onGmailReply(attempt)} />}
      </article>)}</div>
    </section>}
    {captures.length > 0 && <section className="tracker-section" aria-label="Test drafts">
      <div className="list-heading"><strong>Test drafts</strong><span>{captures.length} saved</span></div>
      <div className="stack">{captures.map((capture) => <article className="panel content-panel tracker-card" key={capture.id}>
        <div className="tracker-top"><div><h2>{capture.subject}</h2><p>{names.get(capture.founderId) ?? "Saved profile"} · {formatDate(capture.capturedAt)}</p></div>
          <div className="badges"><span className="pill">Test draft saved</span>{capture.demoStage === "replied" && <span className="pill warm">Replied (simulated)</span>}</div>
        </div>
        <details className="snapshot"><summary>View draft</summary><pre>{capture.body}</pre></details>
        {capture.testRecipient && <p>Sample recipient · {capture.testRecipient}</p>}
        <div className="tracker-foot">
          <label className="field"><span>Note</span><input placeholder="Add a short note" value={capture.note} maxLength={250} onChange={(event) => onNote(capture.id, event.target.value)} /></label>
          {capture.demoStage === "captured" && <button className="button secondary" onClick={() => onReply(capture.id)}>Simulate reply</button>}
        </div>
      </article>)}</div>
    </section>}
    {pipeline}
    {attempts.length > 0 && <section className="tracker-section" aria-label="Owner inbox tests">
      <div className="list-heading"><strong>Owner inbox tests</strong><span>{attempts.length} recorded</span></div>
      <div className="stack">{attempts.map((attempt) => <article className="panel content-panel tracker-card" key={attempt.id}>
        <div className="tracker-top"><div><h2>{attempt.subject}</h2><p>{formatDate(attempt.attemptedAt)}</p></div>
          <span className="pill">{attempt.state === "received_confirmed" ? "Receipt confirmed" : attempt.state === "provider_accepted" ? "Provider accepted" : "Delivery uncertain"}</span>
        </div>
        <details className="snapshot"><summary>View exact draft</summary><pre>{attempt.body}</pre></details>
        {attempt.state !== "received_confirmed" && <button className="button secondary" onClick={() => onReceipt(attempt.id)}>I found this draft in the owner inbox</button>}
      </article>)}</div>
    </section>}
  </>;
}
