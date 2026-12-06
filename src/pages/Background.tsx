import { useState, type FormEvent } from "react";
import type { Catalog } from "../domain/catalog";
import { emptyProfile, samples, type Profile } from "../domain/matching";
import { profileFieldLimits } from "../services/resume";
import { ResumeImport } from "../ui/ResumeImport";
import { Link } from "../ui/navigation";

const fields: { key: keyof Profile; label: string; placeholder: string; required?: boolean; rows?: number }[] = [
  { key: "name", label: "Your name", placeholder: "e.g. Aarav Rao", required: true },
  { key: "school", label: "School and campus", placeholder: "One school per line", rows: 2 },
  { key: "employer", label: "Previous employers", placeholder: "One company per line", rows: 2 },
  { key: "role", label: "Role you’re interested in", placeholder: "e.g. Backend engineering" },
  { key: "skills", label: "Skills", placeholder: "e.g. TypeScript, Python", rows: 3 },
  { key: "sector", label: "Industry or area of interest", placeholder: "e.g. Developer tools" },
];

export function Background({ profile, catalog, onConfirm }: {
  profile: Profile | null; catalog: Catalog | null; onConfirm: (profile: Profile, view?: "all" | "campus") => void;
}) {
  const [form, setForm] = useState<Profile>(profile ?? emptyProfile);
  const [error, setError] = useState("");
  const set = (key: keyof Profile, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  };
  function confirm(view: "all" | "campus") {
    const cleaned = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])) as unknown as Profile;
    if (!cleaned.name || ![cleaned.school, cleaned.employer, cleaned.project, cleaned.skills, cleaned.role, cleaned.sector].some(Boolean)) {
      setError("Enter your name and at least one detail to match on.");
      return;
    }
    onConfirm(cleaned, view);
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    confirm("all");
  };

  return <>
    <section className="hero">
      <div className="hero-copy">
        <h1>Find founders to contact</h1>
        <p>See how your projects, skills, or education connect to what founders are building.</p>
        <div className="sample-actions">
          <button className="button primary" type="button" onClick={() => onConfirm(samples.engineering)}>Try a sample</button>
          {form.school.trim() ? <button type="button" className="button text-button" onClick={() => confirm("campus")}>Try a campus match</button>
            : <Link className="button text-button" to="/matches/campus">Try a campus match</Link>}
        </div>
      </div>
      <aside className="preview" aria-label="Example match">
        <div className="preview-top">Example match</div>
        <div className="preview-company"><span className="avatar avatar-large" aria-hidden="true">SN</span><div><strong>SigNoz</strong><span>Observability</span></div></div>
        <div className="preview-reason">
          <span className="pill">Project fit</span>
          <p>SigNoz works on application logs, which fits a project about finding recurring errors.</p>
          <a href="https://signoz.io/docs/logs-management/overview/" target="_blank" rel="noreferrer">View the source <span aria-hidden="true">↗</span></a>
        </div>
      </aside>
    </section>
    <section className="panel profile-panel" id="profile">
      <div className="section-heading">
        <div><h2>Your background</h2><p>Your profile stays in this browser.</p></div>
      </div>
      <ResumeImport form={form} onApply={(values) => {
        setForm((current) => ({ ...current, ...values }));
        setError("");
      }} />
      <form onSubmit={submit}>
        <div className="form-grid">
          {fields.map(({ key, label, required, placeholder, rows }) => <label className="field" key={key}>
            <span id={key + "-label"}>{label}{required && <span className="required"> *</span>}</span>
            {rows ? <textarea rows={rows} value={form[key]} onChange={(event) => set(key, event.target.value)}
              aria-labelledby={key + "-label"} placeholder={placeholder} maxLength={profileFieldLimits[key]} />
              : <input value={form[key]} onChange={(event) => set(key, event.target.value)}
                required={required} placeholder={placeholder} maxLength={profileFieldLimits[key]} autoComplete={key === "name" ? "name" : "off"} />}
          </label>)}
          <label className="field"><span id="projects-label">Projects you've built</span>
            <textarea rows={5} value={form.project} onChange={(event) => set("project", event.target.value)}
              aria-labelledby="projects-label" placeholder="Add a name and description for each project" maxLength={profileFieldLimits.project} />
          </label>
          <label className="field"><span id="project-topics-label">Project topics</span>
            <textarea rows={3} value={form.projectTopics} onChange={(event) => set("projectTopics", event.target.value)}
              aria-labelledby="project-topics-label" aria-describedby="project-topics-help"
              placeholder="e.g. Log analysis, Observability" maxLength={profileFieldLimits.projectTopics} />
            <small id="project-topics-help">Separate each topic with a comma.</small>
          </label>
        </div>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="form-footer">
          <div className="sample-actions">
            <button type="submit" className="button primary">Confirm and find matches</button>
            {form.school.trim() && <button type="button" className="button secondary" onClick={() => confirm("campus")}>Find campus matches</button>}
          </div>
          {catalog && <span>{catalog.companies.length} reviewed companies · {catalog.founders.length} founders</span>}
        </div>
      </form>
    </section>
  </>;
}
