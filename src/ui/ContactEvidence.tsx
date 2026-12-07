import { useId, useState } from "react";
import type { ContactKind, ContactRoute } from "../domain/catalog";

export type RevealContactEmail = (contactId: string) => Promise<string | undefined>;

export const contactLabels: Record<ContactKind, string> = {
  named_work_route: "Named work contact",
  company_inbox: "Shared company inbox",
  official_contact_page: "Contact page",
  ambiguous: "Ambiguous contact",
  not_found: "Contact unknown",
  not_checked: "Contact unknown",
};

export function usableContact(route: ContactRoute): boolean {
  return route.kind === "named_work_route" || route.kind === "company_inbox" || route.kind === "official_contact_page";
}

function ContactEmail({ route, revealEmail }: { route: ContactRoute; revealEmail: RevealContactEmail }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  const label = route.kind === "named_work_route" ? "founder email" : "company email";

  async function toggle() {
    setOpen(!open);
    if (open || email !== undefined || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      setEmail(await revealEmail(route.id) ?? null);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return <div>
    <button className="button text-button" type="button" aria-expanded={open} aria-controls={id}
      onClick={() => void toggle()}>{open ? "Hide " + label : "Show " + label}</button>
    <div id={id} hidden={!open} role="status">
      {loading && <p>Loading email.</p>}
      {email && <p className="gmail-address">{email}</p>}
      {email === null && <p>No {label} is on file.</p>}
      {failed && <p>Email lookup is unavailable. Try again or check the contact source.</p>}
    </div>
  </div>;
}

export function ContactEvidence({ routes = [], revealEmail }: { routes?: ContactRoute[]; revealEmail?: RevealContactEmail }) {
  return <section className="contact-evidence" aria-label="Contact evidence">
    <h3>Contact evidence</h3>
    {routes.length === 0 ? <p>Contact unknown · Awaiting source review</p> : routes.map((route) => <div key={route.id} className="fact">
      <strong>{contactLabels[route.kind]}</strong>
      {route.kind === "company_inbox" && <p>Shared company route</p>}
      {revealEmail && (route.kind === "named_work_route" || route.kind === "company_inbox") &&
        <ContactEmail route={route} revealEmail={revealEmail} />}
      {route.kind === "ambiguous" && <p>Confirm the address independently.</p>}
      {route.kind === "not_found" && <p>Founder contact was unavailable on the checked page.</p>}
      {route.sourceUrl && <p className="source-line">
        <a href={route.sourceUrl} className="source" target="_blank" rel="noreferrer">Contact source</a>
        <span>Checked <time dateTime={route.checkedOn}>{route.checkedOn}</time></span>
      </p>}
      {route.kind === "named_work_route" && <p>Mailbox check · {route.mailboxStatus.replaceAll("_", " ")}</p>}
    </div>)}
  </section>;
}
