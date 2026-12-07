import { isObject, type ContactRoute } from "../domain/catalog";
import { isMailAddress } from "../domain/outreach";

export function readReviewedEmail(text: string, route: ContactRoute, companyDomain: string): string {
  const rows: unknown = JSON.parse(text);
  if (!Array.isArray(rows)) throw new Error("Choose a FirstReach contact file.");
  const matches = rows.filter((row) => isObject(row) && row.id === route.id);
  if (matches.length === 0) throw new Error("This file has no address for the selected contact route.");
  const row: unknown = matches[0];
  if (matches.length !== 1 || !isObject(row) || row.founderId !== route.founderId ||
    (route.kind !== "named_work_route" && route.kind !== "company_inbox") ||
    row.kind !== route.kind || row.sourceUrl !== route.sourceUrl || row.checkedOn !== route.checkedOn ||
    typeof row.email !== "string" || !isMailAddress(row.email)) {
    throw new Error("The file entry does not match the reviewed contact.");
  }
  const domain = row.email.split("@")[1].toLowerCase();
  if (domain !== companyDomain && !domain.endsWith("." + companyDomain)) {
    throw new Error("The address must use the reviewed company domain.");
  }
  return row.email;
}
