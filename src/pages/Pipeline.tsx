import { useState, type FormEvent } from "react";
import { isPublicLink, type Catalog } from "../domain/catalog";
import { type Match, type Profile } from "../domain/matching";
import { companyForOpportunity, localDay, outreachId, requirementMatches, reviewState, type Opportunity, type OutreachRecord } from "../domain/pipeline";
import type { Draft } from "../domain/outreach";
import { EmptyState, Link } from "../ui/navigation";
import { calendarBooking } from "../services/calendar";
import { LiveJobs } from "../ui/LiveJobs";
import { MatchList } from "./Discovery";

export function Opportunities({ items, catalog, reviewer, onSave }: {
  items: Opportunity[]; catalog: Catalog; reviewer: boolean; onSave: (item: Opportunity) => void;
}) {
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const title = field("title");
    const company = field("company");
    const sourceUrl = field("source");
    if (!title || !company || !isPublicLink(sourceUrl)) {
      setError("Enter the role, company, and an HTTPS link to the posting.");
      return;
    }
    const companyId = companyForOpportunity(catalog, company)?.id;
    const existing = items.find((item) => item.sourceUrl === sourceUrl && item.companyName.toLowerCase() === company.toLowerCase());
    onSave(existing ?? {
      id: crypto.randomUUID(), title, companyId, companyName: company, sourceUrl, posting: field("posting"),
      requirements: field("requirements"), location: field("location"), status: "saved", note: "", updatedAt: new Date().toISOString(),
    });
  }

  return <>
    <div className="page-heading"><div><h1>Find for a role</h1><p>Save a posting and compare its requirements with your background.</p></div></div>
    <LiveJobs catalog={catalog} reviewer={reviewer} onSelect={(job) => {
      const company = catalog.companies.find(candidate => candidate.id === job.companyId);
      if (!company) return;
      const existing = items.find(item => item.sourceUrl === job.url);
      onSave(existing ?? {
        id: crypto.randomUUID(), companyId: company.id, companyName: company.name, title: job.title, sourceUrl: job.url,
        location: job.location, posting: "", requirements: "", note: "", status: "saved", updatedAt: new Date().toISOString(),
      });
    }} />
    <form className="panel content-panel login-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field"><span>Role title</span><input name="title" required maxLength={150} /></label>
        <label className="field"><span>Company</span><input name="company" required maxLength={150} list="catalog-companies" />
          <datalist id="catalog-companies">{catalog.companies.map((company) => <option key={company.id} value={company.name} />)}</datalist>
        </label>
        <label className="field"><span>Job posting URL</span><input name="source" type="url" required maxLength={1000} /></label>
        <label className="field"><span>Location</span><input name="location" maxLength={150} /></label>
        <label className="field"><span>Posting excerpt</span><textarea name="posting" rows={4} maxLength={3000} /></label>
        <label className="field"><span>Requirements to match</span><textarea name="requirements" rows={4} maxLength={400} placeholder="e.g. TypeScript, observability" />
          <small>Separate requirements with commas.</small>
        </label>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div><button className="button primary" type="submit">Save opportunity</button></div>
    </form>
    {items.length > 0 && <section className="stack pipeline-section" aria-label="Saved opportunities">
      <h2>Saved opportunities</h2>
      {items.map((item) => <article className="panel content-panel" key={item.id}>
        <Link to={"/opportunities/" + item.id} className="source">{item.title}</Link>
        <p>{item.companyName} · {reviewLabels[reviewState(item)]}</p>
      </article>)}
    </section>}
  </>;
}

const reviewLabels = { saved: "Saved lead", reviewed: "Reviewed by you", stale: "Review due", closed: "Closed" };

export function OpportunityDetail({ opportunity, profile, catalog, matches, onChange }: {
  opportunity: Opportunity; profile: Profile; catalog: Catalog; matches: Match[];
  onChange: (patch: Partial<Opportunity>) => void;
}) {
  const state = reviewState(opportunity);
  const matchesForRole = requirementMatches(opportunity, profile, catalog);
  const base = "/opportunities/" + opportunity.id;
  const contacts = matches.filter(({ company }) => company.id === opportunity.companyId);
  return <>
    <Link className="back-link" to="/opportunities">Back to opportunities</Link>
    <div className="page-heading">
      <div><h1>{opportunity.title}</h1><p>{opportunity.companyName}{opportunity.location && " · " + opportunity.location}</p></div>
      <span className="pill">{reviewLabels[state]}</span>
    </div>
    <section className="panel content-panel login-form" aria-label="Posting evidence">
      <div className="source-line"><a href={opportunity.sourceUrl} className="source" target="_blank" rel="noreferrer">Original posting</a>
        {opportunity.checkedOn && <span>Checked {opportunity.checkedOn}</span>}
      </div>
      {opportunity.posting && <p className="posting-excerpt">{opportunity.posting}</p>}
      <div><h2>Matching requirements</h2>
        {matchesForRole.length > 0 ? <ul>{matchesForRole.map(({ term, field }, index) => <li key={index}>{term} · {field}</li>)}</ul>
          : <p>Add confirmed skills or project topics to make the comparison.</p>}
      </div>
      <label className="field"><span>Requirements to match</span><input value={opportunity.requirements} maxLength={400}
        onChange={(event) => onChange({ requirements: event.target.value })} /></label>
      <label className="field"><span>Opportunity note</span><textarea rows={2} maxLength={500} value={opportunity.note}
        onChange={(event) => onChange({ note: event.target.value })} /></label>
      <div className="sample-actions">
        <button className="button secondary" onClick={() => onChange({ status: "reviewed", checkedOn: localDay() })}>I checked that this posting is open</button>
        {state !== "closed" && <button className="button text-button" onClick={() => onChange({ status: "closed" })}>Mark closed</button>}
      </div>
    </section>
    <section className="pipeline-section" aria-label="People at this company">
      <h2>People at this company</h2>
      {contacts.length > 0 ? <MatchList matches={contacts} founderPath={base + "/founders"} /> :
        <EmptyState title="Company outside the reviewed catalog">Your posting and notes are saved here.</EmptyState>}
    </section>
  </>;
}

const stages = {
  saved: "Saved", drafted: "Drafted", captured: "Test draft saved", test_sent: "Test sent", sent: "Sent",
  replied: "Replied", chat_booked: "Chat booked", archived: "Archived",
};

export function OutreachPipeline({ records, opportunities, drafts, matches, reviewer, onChange }: {
  records: OutreachRecord[]; opportunities: Opportunity[]; drafts: Draft[]; matches: Match[];
  reviewer: boolean; onChange: (id: string, changes: Partial<OutreachRecord>) => void;
}) {
  const [filter, setFilter] = useState("active");
  if (!records.length) return null;
  const visible = records.filter((item) => {
    if (filter === "archived") return item.stage === "archived";
    if (item.stage === "archived") return false;
    if (filter === "due") return item.dueOn && item.dueOn <= localDay();
    return true;
  });
  const due = records.filter((item) => item.stage !== "archived" && item.dueOn && item.dueOn <= localDay()).length;
  function exportOutreach() {
    const rows = visible.map(({ founderId, opportunityId, stage, dueOn, chatAt, chatTimeZone }) =>
      ({ founderId, opportunityId, stage, dueOn, chatAt, chatTimeZone, mode: reviewer ? "reviewer" : "account" }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "firstreach-outreach.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="tracker-section" aria-label="Outreach pipeline">
    <div className="list-heading campus-filters">
      <h2>Outreach pipeline</h2>
      <label className="field"><span>Show outreach</span>
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="active">Active</option><option value="due">Follow-up due</option><option value="archived">Archived</option>
        </select>
      </label>
    </div>
    <div className="list-heading">
      <span>{due} follow-up{due === 1 ? "" : "s"} due</span>
      <button className="button text-button" disabled={!visible.length} onClick={exportOutreach}>Export visible stages</button>
    </div>
    {!visible.length && <p>No outreach in this view.</p>}
    <div className="stack">{visible.map((item) => {
      const match = matches.find((candidate) => candidate.founder.id === item.founderId);
      const opportunity = opportunities.find((candidate) => candidate.id === item.opportunityId);
      const draft = drafts.find((candidate) => outreachId(candidate.founderId, candidate.opportunityId) === item.id);
      const founderUrl = opportunity ? "/opportunities/" + opportunity.id + "/founders/" + item.founderId : "/founders/" + item.founderId;
      const calendarUrl = !reviewer && item.chatAt && item.chatTimeZone
        ? calendarBooking("FirstReach chat with " + (match?.founder.name ?? "contact"), item.chatAt, item.chatTimeZone)
        : undefined;
      const simulated = reviewer && (item.stage === "replied" || item.stage === "chat_booked");
      return <article className="panel content-panel tracker-card" key={item.id}>
        <div className="tracker-top">
          <div><h3>{match?.founder.name ?? "Saved profile"}</h3>{opportunity && <p>{opportunity.title} · {opportunity.companyName}</p>}</div>
          <span className="pill">{stages[item.stage]}{simulated && " (simulated)"}</span>
        </div>
        <div className="sample-actions">
          <Link className="source" to={founderUrl}>View profile</Link>
          {draft && <Link className="source" to={"/drafts/" + draft.id}>Open latest draft</Link>}
        </div>
        {item.chatAt && <p>Chat · {item.chatAt.replace("T", " ")} {item.chatTimeZone}</p>}
        {item.stage !== "archived" && <div className="form-grid">
          <label className="field"><span>Outreach note</span><textarea rows={2} value={item.note} maxLength={500}
            onChange={(event) => onChange(item.id, { note: event.target.value })} /></label>
          <label className="field"><span>Follow-up date</span><input type="date" value={item.dueOn}
            onChange={(event) => onChange(item.id, { dueOn: event.target.value })} /></label>
          <label className="field"><span>Chat time ({item.chatTimeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone})</span>
            <input type="datetime-local" value={item.chatAt ?? ""} onChange={(event) => onChange(item.id,
              { chatAt: event.target.value || undefined, chatTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })} />
          </label>
        </div>}
        {item.stage !== "archived" && <div className="sample-actions">
          {["captured", "test_sent", "sent"].includes(item.stage) && !reviewer &&
            <button className="button secondary" onClick={() => onChange(item.id, { stage: "replied" })}>{reviewer ? "Simulate a reply" : "Record reply"}</button>}
          {item.stage === "replied" && <button className="button secondary" disabled={!item.chatAt}
            onClick={() => onChange(item.id, { stage: "chat_booked" })}>{reviewer ? "Simulate chat booking" : "Record chat booking"}</button>}
          {calendarUrl && <a className="button secondary" href={calendarUrl} target="_blank" rel="noreferrer">Open in Google Calendar</a>}
          <button className="button text-button" onClick={() => onChange(item.id, { stage: "archived" })}>Archive outreach</button>
        </div>}
      </article>;
    })}</div>
  </section>;
}
