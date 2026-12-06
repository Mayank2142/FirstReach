import type { Profile } from "../domain/matching";

export type ImportField = keyof Profile;
export type ImportSuggestion = { field: ImportField; label: string; value: string };

export const importLimits = { text: 16000, pdfBytes: 8 * 1024 * 1024, pdfPages: 5 };

const descriptors: { field: ImportField; label: string; match: RegExp; max: number }[] = [
  { field: "name", label: "Your name", match: /^(?:full )?name\s*:\s*(.+)$/i, max: 100 },
  { field: "school", label: "School and campus", match: /^(?:school|university|education|campus)\s*:\s*(.+)$/i, max: 100 },
  { field: "employer", label: "Previous employer", match: /^(?:previous )?employer\s*:\s*(.+)$/i, max: 100 },
  { field: "role", label: "Role interest", match: /^(?:target role|role interest)\s*:\s*(.+)$/i, max: 100 },
  { field: "skills", label: "Skills", match: /^(?:technical )?skills\s*:\s*(.+)$/i, max: 100 },
  { field: "sector", label: "Sector interest", match: /^(?:sector|industry interest)\s*:\s*(.+)$/i, max: 100 },
  { field: "project", label: "Project", match: /^(?:project|featured project)\s*:\s*(.+)$/i, max: 450 },
  { field: "projectTopics", label: "Project topics", match: /^project topics\s*:\s*(.+)$/i, max: 120 },
];

const heading = /^(?:education|technical skills|skills|experience|projects|summary|contact)\s*$/i;
const likelyContact = /@|https?:|www\.|\b\d{5,}\b/i;

export function suggestProfileFields(text: string): ImportSuggestion[] {
  const lines = text.slice(0, importLimits.text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return descriptors.flatMap((descriptor): ImportSuggestion[] => {
    let suggestion = lines.map((line) => descriptor.match.exec(line)?.[1]).find(Boolean);
    if (!suggestion && descriptor.field === "name" && lines[0] && !heading.test(lines[0]) &&
      !/\b(?:résumé|resume|curriculum|vitae)\b/i.test(lines[0]) &&
      /^[\p{L}.'-]+(?:\s+[\p{L}.'-]+){1,4}$/u.test(lines[0])) suggestion = lines[0];
    if (!suggestion && (descriptor.field === "school" || descriptor.field === "skills")) {
      const label = descriptor.field === "school" ? /^education$/i : /^(?:technical )?skills$/i;
      const index = lines.findIndex((line) => label.test(line));
      if (index >= 0 && lines[index + 1] && !heading.test(lines[index + 1])) suggestion = lines[index + 1];
    }
    if (!suggestion || likelyContact.test(suggestion)) return [];
    return [{ field: descriptor.field, label: descriptor.label, value: suggestion.trim().slice(0, descriptor.max) }];
  });
}

interface PdfTextItem { str?: string; hasEOL?: boolean }
interface PdfDocument {
  numPages: number;
  getPage(page: number): Promise<{ getTextContent(): Promise<{ items: PdfTextItem[] }> }>;
}
interface PdfModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(options: { data: Uint8Array; isEvalSupported: boolean; cMapUrl: string; cMapPacked: boolean;
    standardFontDataUrl: string; wasmUrl: string }): { promise: Promise<PdfDocument>; destroy(): Promise<void> };
}

export async function readResumePdf(file: File): Promise<string> {
  if (file.size === 0 || file.size > importLimits.pdfBytes) throw new Error("Choose a non-empty PDF under 8 MB.");
  if (await file.slice(0, 5).text() !== "%PDF-") throw new Error("This file does not appear to be a PDF.");

  const folder = "/pdfjs/";
  const modulePath = folder + "build/pdf.mjs";
  let pdf: PdfModule;
  try {
    pdf = await import(/* @vite-ignore */ modulePath) as PdfModule;
  } catch {
    throw new Error("PDF import is unavailable here. Paste résumé text or enter your details below.");
  }
  pdf.GlobalWorkerOptions.workerSrc = folder + "build/pdf.worker.mjs";
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, cMapUrl: folder + "cmaps/",
    cMapPacked: true, standardFontDataUrl: folder + "standard_fonts/", wasmUrl: folder + "wasm/",
  });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= Math.min(document.numPages, importLimits.pdfPages); index++) {
      const page = await document.getPage(index);
      const { items } = await page.getTextContent();
      pages.push(items.map((item) => typeof item.str === "string" ? item.str + (item.hasEOL ? "\n" : " ") : "").join(""));
    }
    return pages.join("\n").slice(0, importLimits.text);
  } catch {
    throw new Error("This PDF could not be read. Paste its text or enter your details below.");
  } finally {
    await task.destroy().catch(() => {});
  }
}
