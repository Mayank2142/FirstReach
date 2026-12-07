import type { ContactKind, ContactRoute } from "../domain/catalog";

export const contactLabels: Record<ContactKind, string> = {
  named_work_route: "Named work contact",
  company_inbox: "Company contact",
  official_contact_page: "Contact page",
  ambiguous: "Ambiguous contact",
  not_found: "Contact unknown",
  not_checked: "Contact unknown",
};

export function usableContact(route: ContactRoute): boolean {
  return route.kind === "named_work_route" || route.kind === "company_inbox" || route.kind === "official_contact_page";
}

export function ContactEvidence({ routes = [] }: { routes?: ContactRoute[] }) {
  return <section className="contact-evidence" aria-label="Contact evidence">
    <h3>Contact evidence</h3>
    {routes.length === 0 ? <p>Contact unknown · Awaiting source review</p> : routes.map((route) => <div key={route.id} className="fact">
      <strong>{contactLabels[route.kind]}</strong>
      {route.kind === "company_inbox" && <p>Shared company route</p>}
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
