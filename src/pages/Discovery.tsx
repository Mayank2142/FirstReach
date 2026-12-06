import { useState } from "react";
import type { Evidence } from "../domain/catalog";
import { contextReason, profileAffiliations, type Match, type Profile } from "../domain/matching";
import { EmptyState, Link } from "../ui/navigation";

const factLabels: Record<Evidence["kind"], string> = {
  product: "Company work", india: "India connection", role: "Founder role",
  affiliation: "Background", hiring: "Role listing",
};

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("");

export function SourceLink({ evidence, label = "View source" }: { evidence: Evidence; label?: string }) {
  return <a className="source" href={evidence.url} target="_blank" rel="noreferrer">{label} <span aria-hidden="true">↗</span></a>;
}

export function Matches({ matches, profile }: { matches: Match[]; profile: Profile | null }) {
  if (!profile) return <EmptyState title="Start with your background" action={<Link to="/background" className="button primary">Set up your profile</Link>}>
    Add a few details or try a sample profile to see founder matches.
  </EmptyState>;

  return <>
    <div className="page-heading">
      <div><h1>Your founder matches</h1><p>Open a profile to see why it matched.</p></div>
      <div className="sample-actions">
        {profile.school.trim() && <Link className="button primary" to="/matches/campus">View campus matches</Link>}
        <Link className="button secondary" to="/background">Edit background</Link>
      </div>
    </div>
    <div className="list-heading"><strong>{matches.length} founders</strong><span>Closest matches first</span></div>
    <MatchList matches={matches} />
  </>;
}

export function CampusMatches({ matches, school }: { matches: Match[]; school: string }) {
  const [campus, setCampus] = useState("");
  const schools = profileAffiliations(school);
  const available = new Map(matches.flatMap(({ reasons }) => reasons.filter((reason) =>
    reason.kind === "shared_school" && reason.field === null).map((reason) => [reason.evidence.affiliationId, reason.label])));
  const visible = campus ? matches.flatMap((match) => {
    const reason = match.reasons.find((item) => item.kind === "shared_school" && item.field === null &&
      item.evidence.affiliationId === campus);
    return reason ? [{ ...match, reasons: [reason, ...match.reasons.filter((item) => item !== reason)] }] : [];
  }) : matches;
  return <>
    <div className="page-heading">
      <div>
        <h1>{schools.length ? "Your campus matches" : "VIT founder matches"}</h1>
        <p>{schools.length ? `Showing reviewed affiliations for ${schools.join(" · ")}.` : "Founders with a sourced connection to VIT."}</p>
      </div>
      <Link className="button secondary" to="/background">Back to background</Link>
    </div>
    <div className="list-heading campus-filters">
      <strong aria-live="polite">{visible.length} {visible.length === 1 ? "founder" : "founders"}</strong>
      {available.size > 1 && <label className="field"><span id="campus-filter-label">Campus</span>
        <select aria-labelledby="campus-filter-label" value={campus} onChange={(event) => setCampus(event.target.value)}>
          <option value="">{schools.length ? "All matched campuses" : "All VIT campuses"}</option>
          {[...available].sort(([, a], [, b]) => a.localeCompare(b)).map(([id, label]) =>
            <option value={id} key={id}>{label}</option>)}
        </select>
      </label>}
    </div>
    <MatchList matches={visible} campus />
  </>;
}

function MatchList({ matches, campus = false }: { matches: Match[]; campus?: boolean }) {
  const basePath = campus ? "/matches/campus" : "/founders";
  if (!matches.length) return <EmptyState title="No founders available">{campus
    ? "There are no reviewed founders for this campus yet." : "Your profile is saved."}</EmptyState>;

  return <div className="match-list">{matches.map((match) => {
      const reason = match.reasons[0];
      const url = `${basePath}/${match.founder.id}`;
      return <article className="panel match-card" key={match.founder.id}>
        <div className="identity">
          <span className="avatar" aria-hidden="true">{initials(match.founder.name)}</span>
          <div>
            <h2><Link to={url}>{match.founder.name}</Link></h2>
            <p>{match.founder.title} · {match.company.name}{campus && ` · ${match.company.sector}`}</p>
          </div>
        </div>
        <div className="match-reason">
          <span className={reason ? "pill" : "pill neutral"}>{reason?.label ?? "No clear match"}</span>
          <p>{reason?.description ?? match.product.fact}</p>
          <SourceLink evidence={reason?.evidence ?? match.product} label={campus ? "Campus affiliation source" : undefined} />
        </div>
        <Link to={url} className="button secondary">View founder</Link>
      </article>;
    })}</div>;
}

export function FounderDetail({ match, profile, savedDraftId, onDraft, backTo = "/matches" }: {
  match: Match; profile: Profile | null; savedDraftId?: string; onDraft: () => void; backTo?: string;
}) {
  const reason = match.reasons[0] ?? contextReason(match.product);
  const role = match.evidence.find((item) => item.kind === "role")!;
  const details = match.evidence.filter((item) => item.id !== role.id && item.id !== match.product.id);
  return <>
    <Link className="back-link" to={backTo}>← Back to matches</Link>
    <div className="page-heading">
      <div className="identity founder-identity">
        <span className="avatar avatar-large" aria-hidden="true">{initials(match.founder.name)}</span>
        <div><h1>{match.founder.name}</h1><p>{match.founder.title} · {match.company.name}</p></div>
      </div>
      {profile ? <div className="sample-actions">
        {savedDraftId && <Link to={`/drafts/${savedDraftId}`} className="button primary">Resume draft</Link>}
        <button className={savedDraftId ? "button secondary" : "button primary"} onClick={onDraft}>{savedDraftId ? "Start a new draft" : "Draft an email"}</button>
      </div>
        : <Link to="/background" className="button primary">Set up your profile</Link>}
    </div>
    <div className="split founder-split">
      <section className="panel content-panel">
        <h2>{match.company.name}</h2>
        <p>{match.product.fact}</p>
        <p className="source-line"><span className="pill neutral">{match.company.sector}</span> <SourceLink evidence={match.product} label="Company source" /></p>
        <div className="divider" />
        <h3>Sources</h3>
        {[role, ...details].map((item) => <article className="fact" key={item.id}>
          <strong>{factLabels[item.kind]}</strong><p>{item.fact}</p><SourceLink evidence={item} />
        </article>)}
      </section>
      <aside className="panel content-panel evidence-panel">
        <h2>{match.reasons.length ? "Why this match" : "About the company"}</h2>
        <span className={match.reasons.length ? "pill" : "pill neutral"}>{match.reasons.length ? reason.label : "No clear match"}</span>
        <p>{reason.description}</p>
        {profile && reason.field && <p className="profile-fact"><strong>Your background</strong><br />{profile[reason.field]}</p>}
        <SourceLink evidence={reason.evidence} />
        {match.reasons.length > 1 && <details className="more-reasons">
          <summary>Other reasons</summary>
          {match.reasons.slice(1).map((item) => <p key={item.kind}>{item.label} · <SourceLink evidence={item.evidence} /></p>)}
        </details>}
      </aside>
    </div>
  </>;
}
