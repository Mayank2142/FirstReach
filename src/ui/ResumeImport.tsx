import { useState } from "react";
import type { Profile } from "../domain/matching";
import { importLimits, suggestProfileFields, type ImportSuggestion } from "../services/resume";
import { readResumePdf } from "../services/resumePdf";

export function ResumeImport({ form, onApply }: { form: Profile; onApply: (values: Partial<Profile>) => void }) {
  const [text, setText] = useState("");
  const [values, setValues] = useState<ImportSuggestion[]>([]);
  const [selected, setSelected] = useState<ImportSuggestion["field"][]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");

  function review(raw: string, note = "") {
    const suggestions = suggestProfileFields(raw);
    setValues(suggestions);
    setSelected(suggestions.filter(({ field }) => !form[field]).map(({ field }) => field));
    setMessage([note, suggestions.length ? "Check the fields you want to copy into your profile."
      : "No profile fields were recognized. You can edit the text or enter your details below."].filter(Boolean).join(" "));
  }

  async function importPdf(file: File) {
    setBusy(true);
    setValues([]);
    setSelected([]);
    setMessage("");
    try {
      const { text: extracted, truncated } = await readResumePdf(file);
      if (extracted.trim()) {
        setText(extracted);
        setFileName(file.name);
        review(extracted, truncated ? "The PDF exceeded the import limit. Review the text extracted so far." : "");
      } else {
        setMessage("This PDF has no selectable text. Paste text from a searchable copy or enter your details below.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The PDF could not be read. Try another copy or paste the résumé text.");
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    onApply(Object.fromEntries(values.filter(({ field }) => selected.includes(field)).map(({ field, value }) => [field, value])));
    setValues([]);
    setSelected([]);
    setMessage("Selected fields copied into your profile. Review them before finding matches.");
  }

  function editText(value: string) {
    setText(value);
    setValues([]);
    setSelected([]);
    setMessage("");
  }

  return <section className="resume-import" aria-labelledby="resume-import-heading">
    <h3 id="resume-import-heading">Import résumé text or PDF</h3>
    <p>Your résumé stays in this browser.</p>
    <label className="field file-field"><span>Choose a PDF</span>
      <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void importPdf(file);
      }} />
    </label>
    <label className="field resume-text"><span id="resume-text-label">{fileName ? "Extracted résumé text" : "Paste résumé text"}</span>
      <textarea maxLength={importLimits.text} rows={fileName ? 7 : 3} value={text} disabled={busy}
        aria-labelledby="resume-text-label" onChange={(event) => editText(event.target.value)}
        placeholder="Paste your résumé here, or choose a PDF above." />
    </label>
    {fileName && <p className="import-file-name">{fileName}</p>}
    <div className="import-actions">
      <button type="button" disabled={busy || !text.trim()} className="button secondary" onClick={() => review(text)}>
        Suggest profile fields
      </button>
      {text && <button type="button" className="button text-button" disabled={busy} onClick={() => {
        editText("");
        setFileName("");
      }}>Clear résumé text</button>}
    </div>
    {(busy || message) && <p className="notice" role="status">{busy ? "Reading the PDF in your browser." : message}</p>}
    {values.length > 0 && <fieldset className="import-review">
      <legend>Suggested fields</legend>
      <label className="check">
        <input type="checkbox" checked={selected.length === values.length}
          ref={(input) => { if (input) input.indeterminate = selected.length > 0 && selected.length < values.length; }}
          onChange={(event) => setSelected(event.target.checked ? values.map(({ field }) => field) : [])} />
        <span><strong>Select all fields</strong></span>
      </label>
      {values.map(({ field, label, value }) => <label className="check" key={field}>
        <input type="checkbox" checked={selected.includes(field)} onChange={(event) => setSelected((previous) =>
          event.target.checked ? [...previous, field] : previous.filter((item) => item !== field))} />
        <span><strong>{label}</strong><span className="import-value">{value}</span></span>
      </label>)}
      <button type="button" className="button secondary" disabled={!selected.length} onClick={apply}>Copy selected fields</button>
    </fieldset>}
  </section>;
}
