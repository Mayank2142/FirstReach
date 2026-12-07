import { useEffect, useRef, useState, type FormEvent } from "react";
import { isMailAddress, validationMessage, type Draft, type GmailAttempt } from "../domain/outreach";
import { firebaseAuth } from "../services/auth";
import { gmailConfigured, loadGoogleOAuth, requestGmailToken, sendGmail } from "../services/gmail";
import { Link } from "./navigation";

type Sender = { uid: string; email: string };

export function GmailSend({ draft, account, attempts, onAttempt, onBusy, reviewedEmail, disabled }: {
  draft: Draft;
  account: { uid: string; email: string | null };
  attempts: GmailAttempt[];
  onAttempt: (attempt: GmailAttempt) => void;
  onBusy: (busy: boolean) => void;
  reviewedEmail?: string;
  disabled: boolean;
}) {
  if (!gmailConfigured) return <p className="gmail-section">Gmail sending is unavailable on this site until it's configured.</p>;
  if (!account.email) return <p className="gmail-section">Use a FirstReach account with an email address to send through Gmail.</p>;
  return <GmailForm draft={draft} sender={{ uid: account.uid, email: account.email }} attempts={attempts}
    onAttempt={onAttempt} onBusy={onBusy} reviewedEmail={reviewedEmail} disabled={disabled} />;
}

function GmailForm({ draft, sender, attempts, onAttempt, onBusy, reviewedEmail, disabled }: {
  draft: Draft;
  sender: Sender;
  attempts: GmailAttempt[];
  onAttempt: (attempt: GmailAttempt) => void;
  onBusy: (busy: boolean) => void;
  reviewedEmail?: string;
  disabled: boolean;
}) {
  const [recipient, setRecipient] = useState<"self" | "founder">(reviewedEmail ? "founder" : "self");
  const [founderEmail, setFounderEmail] = useState(reviewedEmail ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [oauth, setOAuth] = useState<Awaited<ReturnType<typeof loadGoogleOAuth>>>();
  const operation = useRef<AbortController | null>(null);
  const to = recipient === "self" ? sender.email : founderEmail.trim();
  const previous = attempts.find((entry) => entry.draftId === draft.id && entry.revision === draft.revision &&
    entry.to.toLowerCase() === to.toLowerCase());
  const previousRecipient = recipient === "founder" && to && attempts.some((entry) => entry.to.toLowerCase() === to.toLowerCase());

  function load() {
    setLoadFailed(false);
    void loadGoogleOAuth().then(setOAuth, () => setLoadFailed(true));
  }

  useEffect(() => {
    load();
    return () => operation.current?.abort();
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !oauth || operation.current || previous || (recipient === "founder" && !confirmed)) return;
    const message = validationMessage(draft.subject, draft.body) || (!isMailAddress(to) ? "Enter one valid recipient email address." : "");
    if (message) { setNotice(message); return; }

    const controller = new AbortController();
    operation.current = controller;
    setSending(true);
    onBusy(true);
    setNotice("");
    try {
      const token = await requestGmailToken(oauth, sender.email);
      if (controller.signal.aborted) return;
      const result = await sendGmail(token, { from: sender.email, to, subject: draft.subject, body: draft.body }, () =>
        !controller.signal.aborted && firebaseAuth?.currentUser?.uid === sender.uid &&
        firebaseAuth.currentUser.email === sender.email);
      onAttempt({
        ...result, id: crypto.randomUUID(), draftId: draft.id, revision: draft.revision, founderId: draft.founderId,
        from: sender.email, to, subject: draft.subject, body: draft.body, attemptedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : "FirstReach couldn't send the email.");
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) {
        setSending(false);
        onBusy(false);
      }
    }
  }

  return <form className="gmail-section" onSubmit={send} aria-label="Send with Gmail">
    <h2>Send with Gmail</h2>
    <p className="gmail-address"><strong>From</strong> {sender.email}</p>
    <label className="field"><span>Send to</span>
      <select value={recipient} disabled={sending} onChange={(event) => {
        setRecipient(event.target.value === "founder" ? "founder" : "self");
        setConfirmed(false);
        setNotice("");
      }}>
        <option value="self">My inbox</option>
        <option value="founder">Contact</option>
      </select>
    </label>
    {recipient === "self" ? <p className="gmail-address"><strong>To</strong> {sender.email}</p> :
      <><label className="field"><span>Recipient email address</span>
        <input type="email" required maxLength={254} value={founderEmail} disabled={sending} onChange={(event) => {
          setFounderEmail(event.target.value);
          setConfirmed(false);
          setNotice("");
        }} />
      </label>
      <label className="check"><input type="checkbox" checked={confirmed} disabled={sending}
        onChange={(event) => setConfirmed(event.target.checked)} /> I confirmed this recipient address</label>
      {previousRecipient && !previous && <p className="notice">This address appears in your outreach history. <Link to="/tracker" className="source">View tracker</Link></p>}
      </>}
    {loadFailed ? <div><p role="status">Google authorization couldn't load.</p><button className="button secondary" type="button" onClick={load}>Retry Google connection</button></div> :
      <div className="gmail-actions">
        <button className="button primary" type="submit" disabled={disabled || !oauth || sending || Boolean(previous) || (recipient === "founder" && !confirmed)}>
          {sending ? "Connecting to Gmail…" : !oauth ? "Loading Gmail…" : recipient === "self" ? "Send to my inbox" : "Send to contact"}
        </button>
        {oauth && !previous && <span>Google may ask for permission to send from your account.</span>}
      </div>}
    {notice && <p className="notice error" role="alert">{notice}</p>}
    {previous && <p className="notice" role="status">{previous.state === "sent"
      ? `Sent through Gmail to ${previous.to}.` : "Gmail may have sent this email. Check your Sent folder before trying again."} <Link to="/tracker" className="source">View tracker</Link></p>}
  </form>;
}
