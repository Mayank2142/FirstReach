import { useState } from "react";
import type { Profile } from "../domain/matching";
import { importLimits, readResumePdf, suggestProfileFields, type ImportSuggestion } from "../services/resume";

export function ResumeImport({ form, onApply }: { form: Profile; onApply: (values: Partial<Profile>) => void }) {
  const [text, setText] = useState("");
  const [values, setValues] = useState<ImportSuggestion[]>([]);
  const [selected, setSelected] = useState<ImportSuggestion["field"][]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function review(raw: string) {
    const suggestions = suggestProfileFields(raw);
    setValues(suggestions);
    setSelected(suggestions.filter(({ field }) => !form[field]).map(({ field }) => field));
    setMessage(suggestions.length ? "Check the fields you want to copy into your profile."
      : "No profile fields were recognized. You can enter your details below.");
  }

  async function importPdf(file: File) {
    setBusy(true);
    setValues([]);
    setMessage("");
    try {
      const result = await readResumePdf(file);
      if (result.trim()) review(result);
      else setMessage("No selectable text was found. For scanned PDFs, enter your details below.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The PDF could not be read. You can enter your details below.");
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    onApply(Object.fromEntries(values.filter(({ field }) => selected.includes(field)).map(({ field, value }) => [field, value])));
    setValues([]);
    setSelected([]);
    setText("");
    setMessage("Selected fields copied into your profile. Review them before finding matches.");
  }

  return <details className="resume-import">
    <summary>Import résumé text or PDF</summary>
    <p>Review what FirstReach finds before adding it to your profile. Your résumé stays in this browser.</p>
    <label className="field"><span>Paste résumé text</span>
      <textarea maxLength={importLimits.text} rows={3} value={text} onChange={(event) => setText(event.target.value)}
        placeholder="For example, paste lines starting with Name, Education, Skills, or Project." />
    </label>
    <div className="import-actions">
      <button type="button" disabled={busy || !text.trim()} className="button secondary" onClick={() => { review(text); setText(""); }}>
        Suggest profile fields
      </button>
      <label className="field file-field"><span>Choose a PDF</span>
        <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) { setText(""); void importPdf(file); }
        }} />
      </label>
    </div>
    {(busy || message) && <p className="notice" role="status">{busy ? "Reading the PDF in your browser…" : message}</p>}
    {values.length > 0 && <fieldset className="import-review">
      <legend>Suggested fields</legend>
      {values.map(({ field, label, value }) => <label className="check" key={field}>
        <input type="checkbox" checked={selected.includes(field)} onChange={(event) => setSelected((previous) =>
          event.target.checked ? [...previous, field] : previous.filter((item) => item !== field))} />
        <span><strong>{label}</strong> · {value}</span>
      </label>)}
      <button type="button" className="button secondary" disabled={!selected.length} onClick={apply}>Copy selected fields</button>
    </fieldset>}
  </details>;
}
