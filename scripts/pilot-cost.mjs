import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { parseRows } from "./csv.mjs";

const { values } = parseArgs({ options: {
  minutes: { type: "string" }, wage: { type: "string", default: "300" }, tools: { type: "string", default: "0" },
} });
function nonnegative(text, label) {
  const amount = Number(text);
  if (!text?.trim() || !Number.isFinite(amount) || amount < 0) throw new Error("Enter nonnegative " + label + ".");
  return amount;
}
const wageInrPerHour = nonnegative(values.wage, "hourly wage in INR");
const toolsInr = nonnegative(values.tools, "tool spend in INR");
const estimatedMinutes = values.minutes === undefined ? null : nonnegative(values.minutes, "labor minutes");
const [contacts, pilot] = await Promise.all([
  readFile(new URL("../data/reviewed/contacts.csv", import.meta.url), "utf8").then((csv) => parseRows(csv, "contacts.csv")),
  readFile(new URL("../data/research/pilot.csv", import.meta.url), "utf8").then((csv) => parseRows(csv, "pilot.csv")),
]);
const pilotIds = new Set(pilot.map((row) => row.pilotId.toLowerCase()));
const findings = contacts.filter((row) =>
  pilotIds.has(row.id) && row.published === "yes" && row.checkedOn && row.kind !== "not_checked");
if (!findings.length) throw new Error("No reviewed contact observations.");
const founders = new Set(findings.map((row) => row.founderId)).size;
const companies = new Set(findings.map((row) => row.companyId)).size;
const byKind = Object.fromEntries([...new Set(findings.map((row) => row.kind))].map((kind) =>
  [kind, findings.filter((row) => row.kind === kind).length]));
const sampleLaborInr = estimatedMinutes === null ? null : estimatedMinutes / 60 * wageInrPerHour;
const projectedInrPer1000 = sampleLaborInr === null ? null : Math.round(1000 * (sampleLaborInr + toolsInr) / founders);
console.log(JSON.stringify({ founders, companies, byKind, toolsInr, estimatedMinutes, wageInrPerHour, projectedInrPer1000 }, null, 2));
