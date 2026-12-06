import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { importLimits } from "./resume";

function pageText(items: TextItem[]): string {
  const lines: string[] = [];
  let line = "";
  let previous: TextItem | undefined;
  for (const item of items) {
    const sameRow = previous && Math.abs(previous.transform[5] - item.transform[5]) <= 2;
    if (!sameRow && line) {
      lines.push(line.trimEnd());
      line = "";
    }
    if (line && previous && sameRow && item.str) {
      const gap = item.transform[4] - previous.transform[4] - previous.width;
      if (gap > Math.max(12, item.height * 1.5)) line = line.trimEnd() + "  ";
      else if (gap > 1 && !/\s$/.test(line) && !/^\s/.test(item.str)) line += " ";
    }
    if (line && item.str && !item.str.trim() && item.width > Math.max(12, (previous?.height ?? 0) * 1.5)) {
      line = line.trimEnd() + "  ";
    } else {
      line += item.str;
    }
    if (item.hasEOL) {
      if (line.trim()) lines.push(line.trimEnd());
      line = "";
    }
    previous = item;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines.join("\n");
}

export async function readResumePdf(file: File): Promise<{ text: string; truncated: boolean }> {
  if (file.size === 0 || file.size > importLimits.pdfBytes) throw new Error("Choose a non-empty PDF under 8 MB.");
  if (await file.slice(0, 5).text() !== "%PDF-") throw new Error("This file does not appear to be a PDF.");

  const [pdf, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  const assets = new URL(import.meta.env.BASE_URL + "pdfjs/", window.location.href).href;
  pdf.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: assets + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: assets + "standard_fonts/",
    wasmUrl: assets + "wasm/",
    iccUrl: assets + "iccs/",
  });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= Math.min(document.numPages, importLimits.pdfPages); index++) {
      const page = await document.getPage(index);
      const { items } = await page.getTextContent();
      pages.push(pageText(items.filter((item): item is TextItem => "str" in item)));
    }
    const text = pages.join("\n\n");
    return {
      text: text.slice(0, importLimits.text),
      truncated: text.length > importLimits.text || document.numPages > importLimits.pdfPages,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new Error("This PDF is password-protected. Choose an unlocked copy or paste the résumé text.");
    }
    throw new Error("This PDF could not be read. Try another copy or paste the résumé text.");
  } finally {
    await task.destroy().catch(() => {});
  }
}
