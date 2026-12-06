import { useState, type FormEvent } from "react";
import type { Catalog } from "../domain/catalog";
import { emptyProfile, samples, type Profile } from "../domain/matching";
import { ResumeImport } from "../ui/ResumeImport";

const fields: { key: keyof Profile; label: string; placeholder: string; required?: boolean }[] = [
  { key: "name", label: "Your name", placeholder: "e.g. Aarav Rao", required: true },
  { key: "school", label: "School and campus", placeholder: "e.g. BITS Pilani, Goa Campus" },
  { key: "employer", label: "Previous employer", placeholder: "e.g. a company you worked at" },
  { key: "role", label: "Role you’re interested in", placeholder: "e.g. Backend engineering" },
  { key: "skills", label: "Skills", placeholder: "e.g. TypeScript, Python" },
  { key: "sector", label: "Industry or area of interest", placeholder: "e.g. Developer tools" },
];

export function Background({ profile, catalog, onConfirm }: {
  profile: Profile | null; catalog: Catalog | null; onConfirm: (profile: Profile) => void;
}) {
  const [form, setForm] = useState<Profile>(profile ?? emptyProfile);
  const [error, setError] = useState("");
  const set = (key: keyof Profile, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])) as unknown as Profile;
    if (!cleaned.name || ![cleaned.school, cleaned.employer, cleaned.project, cleaned.skills, cleaned.role, cleaned.sector].some(Boolean)) {
      setError("Enter your name and at least one detail to match on.");
      return;
    }
    onConfirm(cleaned);
  };

  return <>
    <section className="hero">
      <div className="hero-copy">
        <h1>Find founders to contact</h1>
        <p>See how your projects, skills, or education connect to what founders are building.</p>
        <div className="sample-actions">
          <button className="button primary" type="button" onClick={() => onConfirm(samples.engineering)}>Try a sample</button>
          <button className="button text-button" type="button" onClick={() => onConfirm(samples.campus)}>Try a campus match</button>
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
          {fields.map((field) => <label className="field" key={field.key}>
            <span>{field.label}{field.required && <span className="required"> *</span>}</span>
            <input value={form[field.key]} onChange={(event) => set(field.key, event.target.value)}
              required={field.required} placeholder={field.placeholder} maxLength={100} autoComplete={field.key === "name" ? "name" : "off"} />
          </label>)}
          <label className="field"><span>A project you’ve built</span>
            <textarea rows={2} value={form.project} onChange={(event) => set("project", event.target.value)}
              placeholder="Describe one project in your own words" maxLength={450} />
          </label>
          <label className="field"><span>Project topics</span>
            <input value={form.projectTopics} onChange={(event) => set("projectTopics", event.target.value)}
              placeholder="e.g. Log analysis, Observability" maxLength={120} />
            <small>Separate each topic with a comma.</small>
          </label>
        </div>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="form-footer">
          <button type="submit" className="button primary">Confirm and find matches</button>
          {catalog && <span>{catalog.companies.length} reviewed companies · {catalog.founders.length} founders</span>}
        </div>
      </form>
    </section>
  </>;
}
