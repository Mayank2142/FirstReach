import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { readCatalog } from "../src/domain/catalog.ts";
import { parseRows } from "./csv.mjs";

const root = new URL("../", import.meta.url);
const inputDirectory = new URL("data/reviewed/", root);

const files = ["companies", "founders", "evidence", "aliases"];
const [companies, founders, evidenceRows, aliases] = await Promise.all(files.map(async (name) => {
  const filename = `${name}.csv`;
  return parseRows(await readFile(new URL(filename, inputDirectory), "utf8"), filename);
}));
const evidence = evidenceRows.map((item) => ({ ...item, tags: item.tags ? item.tags.split("|") : [] }));
const records = { companies, founders, evidence, aliases };
const catalogVersion = createHash("sha256").update(JSON.stringify(records)).digest("hex").slice(0, 16);
const catalog = readCatalog({ catalogVersion, ...records });
const output = new URL("public/catalog/", root);
await mkdir(output, { recursive: true });
await writeFile(new URL("v1.json", output), JSON.stringify(catalog, null, 2) + "\n");
console.log(`Catalog ${catalogVersion}: ${companies.length} companies, ${founders.length} founders, ${evidence.length} source records.`);
