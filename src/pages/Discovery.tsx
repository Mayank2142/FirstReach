import { useState } from "react";
import { normalize, profileRole, roleGroups, type ContactRoute, type Evidence } from "../domain/catalog";
import { contextReason, profileSchools, type Match, type Profile } from "../domain/matching";
import { draftIntents, intentLabels, type DraftIntent } from "../domain/pipeline";
import type { ApolloProfile } from "../services/api";
import { ContactEvidence, type RevealContactEmail } from "../ui/ContactEvidence";
import { EmptyState, Link } from "../ui/navigation";

const factLabels: Record<Evidence["kind"], string> = {
  product: "Company work", india: "India connection", role: "Professional role",
  affiliation: "Background", hiring: "Role listing",
};

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("");

export function SourceLink({ evidence, label = "View source" }: { evidence: Evidence; label?: string }) {
  return <a className="source" href={evidence.url} target="_blank" rel="noreferrer">{label} <span aria-hidden="true">↗</span></a>;
}

export function Matches({ matches, profile, onPrepare }: {
  matches: Match[]; profile: Profile | null; onPrepare: (ids: string[]) => number;
}) {
  const [query, setQuery] = useState("");
  const [signal, setSignal] = useState("");
  const [role, setRole] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [batchStatus, setBatchStatus] = useState("");
  if (!profile) return <EmptyState title="Start with your background" action={<Link to="/background" className="button primary">Set up your profile</Link>}>
    Add a few details or try a sample profile to see matches.
  </EmptyState>;

  const searchText = (value: string) => normalize(value.replace(/[-–]/g, " "));
  const term = searchText(query);
  const visible = matches.filter(({ founder, company, reasons }) => {
    const group = profileRole(founder);
    return (!term || searchText([founder.name, founder.title, roleGroups[group], company.name, company.sector].join(" ")).includes(term)) &&
      (!role || role === group) && (!signal || reasons.some((reason) => reason.kind === signal));
  });
  return <>
    <div className="page-heading">
      <div><h1>Your matches</h1><p>Open a profile to see why it matched.</p></div>
      <div className="sample-actions">
        <Link className="button primary" to="/matches/campus">{profile.school.trim() ? "View campus matches" : "Find by campus"}</Link>
        <Link className="button secondary" to="/opportunities">Find for a role</Link>
        <Link className="button secondary" to="/background">Edit background</Link>
      </div>
    </div>
    <div className="form-grid pipeline-section">
      <label className="field"><span>Search people, roles, companies, or sectors</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className="field"><span id="profile-role-label">Role</span>
        <select aria-labelledby="profile-role-label" value={role} onChange={(event) => setRole(event.target.value)}>
        <option value="">All roles</option>
        {Object.entries(roleGroups).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="field"><span>Match reason</span><select value={signal} onChange={(event) => setSignal(event.target.value)}>
        <option value="">All reasons</option><option value="shared_school">Shared campus</option>
        <option value="project_fit">Project fit</option><option value="skill_fit">Skill fit</option>
        <option value="sector_fit">Sector fit</option>
      </select></label>
    </div>
    <div className="sample-actions match-draft-actions">
      <button className="button text-button" type="button" aria-expanded={selecting} onClick={() => setSelecting(!selecting)}>Select people for drafts</button>
      {selecting && <button className="button secondary" type="button" disabled={!selected.length} onClick={() => {
        const count = onPrepare(selected);
        setBatchStatus(count ? `${count} ${count === 1 ? "draft" : "drafts"} ready for review.` : "The selected profiles already have introduction drafts.");
        setSelected([]);
      }}>Prepare selected drafts ({selected.length}/10)</button>}
    </div>
    {batchStatus && <p className="notice" role="status">{batchStatus} <Link to="/tracker" className="source">Open tracker</Link></p>}
    <div className="list-heading"><strong aria-live="polite">{visible.length} {visible.length === 1 ? "profile" : "profiles"}</strong><span>Closest matches first</span></div>
    <MatchList matches={visible} selection={selecting ? {
      selected, onToggle: (id) => setSelected((current) => current.includes(id)
        ? current.filter((item) => item !== id) : current.length < 10 ? [...current, id] : current),
    } : undefined} />
  </>;
}

export function CampusMatches({ matches, school }: { matches: Match[]; school: string }) {
  const [campus, setCampus] = useState("");
  const schools = profileSchools(school);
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
        <h1>{schools.length ? "Your campus matches" : "VIT campus matches"}</h1>
        <p>{schools.length ? `Showing reviewed affiliations for ${schools.join(" · ")}.` : "People with a sourced connection to VIT."}</p>
      </div>
      <Link className="button secondary" to="/background">Back to background</Link>
    </div>
    <div className="list-heading campus-filters">
      <strong aria-live="polite">{visible.length} {visible.length === 1 ? "profile" : "profiles"}</strong>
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

export function MatchList({ matches, campus = false, founderPath, selection }: {
  matches: Match[]; campus?: boolean; founderPath?: string;
  selection?: { selected: string[]; onToggle: (id: string) => void };
}) {
  const basePath = founderPath ?? (campus ? "/matches/campus" : "/founders");
  if (!matches.length) return <EmptyState title="No profiles available">{campus
    ? "There are no reviewed profiles for this campus yet." : "Try changing your search or filters."}</EmptyState>;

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
        <div className="sample-actions">
          <Link to={url} className="button secondary">View profile</Link>
          {selection && <label className="check"><input type="checkbox" checked={selection.selected.includes(match.founder.id)}
            disabled={selection.selected.length >= 10 && !selection.selected.includes(match.founder.id)}
            onChange={() => selection.onToggle(match.founder.id)} aria-label={"Select " + match.founder.name} /> Select</label>}
        </div>
      </article>;
    })}</div>;
}

function ApolloDetails({ lookup }: { lookup: () => Promise<ApolloProfile> }) {
  const [result, setResult] = useState<ApolloProfile>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function check() {
    setPending(true);
    setError("");
    try {
      setResult(await lookup());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Apollo lookup failed.");
    } finally {
      setPending(false);
    }
  }

  return <section className="contact-evidence" aria-label="Apollo profile details">
    <h3>Apollo profile details</h3>
    {!result && <>
      <p>Look up a LinkedIn profile, current role, and work email. This may use an Apollo credit.</p>
      <button className="button secondary" type="button" onClick={() => void check()} disabled={pending}>
        {pending ? "Looking up profile…" : "Look up with Apollo"}
      </button>
    </>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="fact" aria-live="polite">
      {result.title && <p>{result.title} · {result.company}</p>}
      {result.location && <p>{result.location}</p>}
      {result.linkedinUrl && <p><a href={result.linkedinUrl} className="source" target="_blank" rel="noreferrer">Open LinkedIn profile</a></p>}
      {result.workEmail ? <p className="gmail-address"><strong>Work email</strong> {result.workEmail}<br />
        Apollo status {result.emailStatus || "unavailable"}. Deliverability unconfirmed.</p>
        : <p>Work email unavailable.</p>}
      {!result.linkedinUrl && <p>LinkedIn profile unavailable.</p>}
    </div>}
  </section>;
}

export function FounderDetail({ match, profile, contacts, revealEmail, lookupApollo, savedDraftId, shortlisted, previousDraftId, onShortlist, onDraft, backTo = "/matches" }: {
  match: Match; profile: Profile | null; contacts: ContactRoute[]; savedDraftId?: string; shortlisted: boolean;
  revealEmail?: RevealContactEmail;
  lookupApollo?: () => Promise<ApolloProfile>;
  previousDraftId?: string; onShortlist: () => void; onDraft: (intent: DraftIntent) => void; backTo?: string;
}) {
  const [intent, setIntent] = useState<DraftIntent>("intro");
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
      <div className="sample-actions">
        <button className="button secondary" onClick={onShortlist} disabled={shortlisted}>{shortlisted ? "Profile saved" : "Save profile"}</button>
        {profile ? <>
        <label className="field"><span>Draft purpose</span>
          <select value={intent} onChange={(event) => setIntent(event.target.value as DraftIntent)}>
            {draftIntents.map((value) => <option key={value} value={value} disabled={value === "follow_up" && !previousDraftId}>{intentLabels[value]}</option>)}
          </select>
        </label>
        {savedDraftId && <Link to={`/drafts/${savedDraftId}`} className="button primary">Resume draft</Link>}
        <button className={savedDraftId ? "button secondary" : "button primary"} onClick={() => onDraft(intent)}>{savedDraftId ? "Start a new draft" : "Draft an email"}</button>
        </> : <Link to="/background" className="button primary">Set up your profile</Link>}
      </div>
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
        <ContactEvidence routes={contacts} revealEmail={revealEmail} />
        {lookupApollo && <ApolloDetails lookup={lookupApollo} />}
      </aside>
    </div>
  </>;
}
