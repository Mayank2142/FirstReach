import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { readCatalog } from "../src/domain/catalog.ts";
import { parseRows } from "./csv.mjs";

const root = new URL("../", import.meta.url);
const inputDirectory = new URL("data/reviewed/", root);

const files = ["companies", "founders", "people", "evidence", "aliases", "contacts"];
const [companies, founders, people, evidenceRows, aliases, contactRows] = await Promise.all(files.map(async (name) => {
  const filename = `${name}.csv`;
  return parseRows(await readFile(new URL(filename, inputDirectory), "utf8"), filename);
}));
const evidence = evidenceRows.map((item) => ({ ...item, tags: item.tags ? item.tags.split("|") : [] }));
const contactFields = ["id", "founderId", "companyId", "kind", "sourceUrl", "checkedOn", "routingStatus", "routingCheckedOn", "mailboxStatus", "mailboxCheckedOn"];
if (contactRows.some((row) => !["yes", "no"].includes(row.published))) throw new Error("Contact publication requires a review decision.");
const contacts = contactRows.filter((row) => row.published === "yes")
  .map((row) => Object.fromEntries(contactFields.map((field) => [field, row[field]])));
const records = { companies, founders: [...founders, ...people], evidence, aliases, contacts };
const catalogVersion = createHash("sha256").update(JSON.stringify(records)).digest("hex").slice(0, 16);
const catalog = readCatalog({ catalogVersion, ...records });
const output = new URL("public/catalog/", root);
await mkdir(output, { recursive: true });
await writeFile(new URL("v1.json", output), JSON.stringify(catalog, null, 2) + "\n");
console.log(`Catalog ${catalogVersion}: ${companies.length} companies, ${records.founders.length} profiles, ${evidence.length} source records.`);
