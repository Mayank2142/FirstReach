import { useState, type FormEvent } from "react";
import type { Evidence } from "../domain/catalog";
import { validationMessage, type Capture, type Draft, type GmailAttempt, type OwnerAttempt } from "../domain/outreach";
import type { Match } from "../domain/matching";
import { sendOwnerTest } from "../services/api";
import { GmailSend } from "../ui/GmailSend";
import { EmptyState, Link } from "../ui/navigation";
import { SourceLink } from "./Discovery";

interface DraftPageProps {
  draft: Draft;
  match?: Match;
  evidence?: Evidence;
  ownerTestConfigured: boolean;
  account: { uid: string; email: string | null };
  gmailAttempts: GmailAttempt[];
  onGmailAttempt: (attempt: GmailAttempt) => void;
  onChange: (changes: Partial<Pick<Draft, "subject" | "body">>) => void;
  onCapture: () => void;
  onAttempt: (attempt: OwnerAttempt) => void;
}

export function DraftPage({ draft, match, evidence, ownerTestConfigured, account, gmailAttempts, onGmailAttempt, onChange, onCapture, onAttempt }: DraftPageProps) {
  const [sending, setSending] = useState(false);
  const [gmailSending, setGmailSending] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [secret, setSecret] = useState("");
  const [notice, setNotice] = useState("");

  function capture() {
    const message = validationMessage(draft.subject, draft.body);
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
    <Link to={match ? `/founders/${match.founder.id}` : "/matches"} className="back-link">← {match ? "Back to founder" : "Back to matches"}</Link>
    <div className="page-heading"><div><h1>Review your email</h1>
      {match && <p>{match.founder.name} · {match.company.name}</p>}</div></div>
    <div className="split">
      <section className="panel content-panel editor" aria-label="Draft editor">
        <label className="field"><span>Subject</span>
          <input maxLength={160} value={draft.subject} readOnly={gmailSending} onChange={(event) => onChange({ subject: event.target.value })} />
        </label>
        <label className="field"><span>Message</span>
          <textarea rows={12} maxLength={5000} value={draft.body} readOnly={gmailSending} onChange={(event) => onChange({ body: event.target.value })} />
        </label>
        <div className="editor-footer"><span>Test drafts stay in this browser.</span><button className="button secondary" disabled={gmailSending} onClick={capture}>Save test draft</button></div>
        {notice && <p className="notice" role="status">{notice}</p>}
        <GmailSend account={account} draft={draft} attempts={gmailAttempts} onAttempt={onGmailAttempt} onBusy={setGmailSending} />
        {ownerTestConfigured && <details className="owner-settings">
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
      </aside>
    </div>
  </>;
}

const dateDisplay = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date unavailable" : dateDisplay.format(parsed);
}

export function Tracker({ captures, attempts, gmailAttempts, matches, onReply, onNote, onReceipt }: {
  captures: Capture[]; attempts: OwnerAttempt[]; matches: Match[];
  gmailAttempts: GmailAttempt[];
  onReply: (id: string) => void; onNote: (id: string, note: string) => void; onReceipt: (id: string) => void;
}) {
  const names = new Map(matches.map(({ founder, company }) => [founder.id, `${founder.name} · ${company.name}`]));
  return <>
    <div className="page-heading">
      <div><h1>Outreach tracker</h1><p>See your saved drafts and email results.</p></div>
      <Link to="/matches" className="button secondary">Find a founder</Link>
    </div>
    {captures.length === 0 && attempts.length === 0 && gmailAttempts.length === 0 && <EmptyState title="No test drafts yet" action={<Link to="/matches" className="button primary">Go to matches</Link>}>
      Open a founder and save a test draft to see it here.
    </EmptyState>}
    {gmailAttempts.length > 0 && <section className="tracker-section" aria-label="Gmail sends">
      <div className="list-heading"><strong>Gmail sends</strong><span>{gmailAttempts.length} recorded</span></div>
      <div className="stack">{gmailAttempts.map((attempt) => <article className="panel content-panel tracker-card" key={attempt.id}>
        <div className="tracker-top"><div><h2>{attempt.subject}</h2>
          <p className="gmail-address">To {attempt.to} · {formatDate(attempt.attemptedAt)}</p></div>
          <span className="pill">{attempt.state === "sent" ? "Sent through Gmail" : "Check Gmail Sent"}</span>
        </div>
        <details className="snapshot"><summary>View sent draft</summary><pre>{attempt.body}</pre></details>
      </article>)}</div>
    </section>}
    {captures.length > 0 && <section className="tracker-section" aria-label="Test drafts">
      <div className="list-heading"><strong>Test drafts</strong><span>{captures.length} saved</span></div>
      <div className="stack">{captures.map((capture) => <article className="panel content-panel tracker-card" key={capture.id}>
        <div className="tracker-top"><div><h2>{capture.subject}</h2><p>{names.get(capture.founderId) ?? "Saved founder"} · {formatDate(capture.capturedAt)}</p></div>
          <div className="badges"><span className="pill">Test draft saved</span>{capture.demoStage === "replied" && <span className="pill warm">Replied (simulated)</span>}</div>
        </div>
        <details className="snapshot"><summary>View draft</summary><pre>{capture.body}</pre></details>
        <div className="tracker-foot">
          <label className="field"><span>Note</span><input placeholder="Add a short note" value={capture.note} maxLength={250} onChange={(event) => onNote(capture.id, event.target.value)} /></label>
          {capture.demoStage === "captured" && <button className="button secondary" onClick={() => onReply(capture.id)}>Simulate reply</button>}
        </div>
      </article>)}</div>
    </section>}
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
