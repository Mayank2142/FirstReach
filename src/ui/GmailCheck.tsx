import { useEffect, useState } from "react";
import { type GmailAttempt } from "../domain/outreach";
import { gmailConfigured, checkGmailAttempt, loadGoogleOAuth, requestGmailToken } from "../services/gmail";

export function GmailCheck({ attempt, onReply }: {
  attempt: GmailAttempt & { state: "sent" }; onReply: () => void;
}) {
  const [oauth, setOAuth] = useState<Awaited<ReturnType<typeof loadGoogleOAuth>>>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const self = attempt.from.toLowerCase() === attempt.to.toLowerCase();
  useEffect(() => {
    if (gmailConfigured) void loadGoogleOAuth().then(setOAuth, () => setNotice("Google authorization could not load."));
  }, []);

  async function check() {
    if (!oauth || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const token = await requestGmailToken(oauth, attempt.from, "metadata");
      const result = await checkGmailAttempt(token, attempt);
      if (result === "replied") onReply();
      setNotice(result === "received" ? "Gmail confirmed this test message is in your inbox."
        : result === "replied" ? "A reply from the recipient was found and recorded."
        : self ? "Gmail did not confirm an inbox copy." : "No reply from this recipient was found.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gmail could not check this message.");
    } finally {
      setBusy(false);
    }
  }
  if (!gmailConfigured) return null;
  return <div className="sample-actions">
    <button className="button secondary" type="button" disabled={!oauth || busy} onClick={() => void check()}>
      {self ? "Verify inbox receipt" : "Check Gmail for reply"}
    </button>
    {notice && <span role="status">{notice}</span>}
  </div>;
}
