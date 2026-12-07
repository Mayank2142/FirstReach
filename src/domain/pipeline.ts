import { canonicalize, isDate, isObject, isPublicLink, normalize, type Catalog } from "./catalog.ts";
import { splitProfileValues, type Profile } from "./matching.ts";

export const draftIntents = ["intro", "role", "referral", "follow_up"] as const;
export type DraftIntent = typeof draftIntents[number];
export const intentLabels: Record<DraftIntent, string> = {
  intro: "Introduction", role: "Ask about a role", referral: "Referral request", follow_up: "Follow up",
};

export const testRecipients = ["founder@example.test", "company@example.test"] as const;
export type TestRecipient = typeof testRecipients[number];

export const pipelineStages = ["saved", "drafted", "captured", "test_sent", "sent", "replied", "chat_booked", "archived"] as const;
export type PipelineStage = typeof pipelineStages[number];

export type Opportunity = {
  id: string;
  title: string;
  companyName: string;
  companyId?: string;
  sourceUrl: string;
  posting: string;
  requirements: string;
  location: string;
  note: string;
  status: "saved" | "reviewed" | "closed";
  checkedOn?: string;
  updatedAt: string;
};

export type OutreachRecord = {
  id: string;
  founderId: string;
  opportunityId?: string;
  stage: PipelineStage;
  note: string;
  dueOn: string;
  chatAt?: string;
  chatTimeZone?: string;
};

export function outreachId(founderId: string, opportunityId?: string): string {
  return opportunityId ? founderId + ":" + opportunityId : founderId;
}

const stageRank = new Map(pipelineStages.map((stage, rank) => [stage, rank]));

export function recordOutreach(records: OutreachRecord[], founderId: string, opportunityId: string | undefined, stage: PipelineStage): OutreachRecord[] {
  const id = outreachId(founderId, opportunityId);
  const current = records.find((item) => item.id === id);
  if (!current) return [{ id, founderId, opportunityId, stage, note: "", dueOn: "" }, ...records];
  if (stageRank.get(current.stage)! >= stageRank.get(stage)!) return records;
  return records.map((item) => item.id === id ? { ...item, stage } : item);
}

export function localDay(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + String(date.getDate()).padStart(2, "0");
}

export function reviewState(opportunity: Opportunity, today = localDay()): "saved" | "reviewed" | "closed" | "stale" {
  if (opportunity.status !== "reviewed") return opportunity.status;
  if (!opportunity.checkedOn) return "saved";
  const days = (Date.parse(today) - Date.parse(opportunity.checkedOn)) / 86_400_000;
  return days >= 0 && days <= 30 ? "reviewed" : "stale";
}

export function requirementMatches(opportunity: Opportunity, profile: Profile, catalog: Catalog): { term: string; field: string }[] {
  const project = profile.project.trim() ? splitProfileValues(profile.projectTopics) : [];
  const skills = new Set(splitProfileValues(profile.skills).map((term) => canonicalize(term, "topic", catalog)));
  const topics = new Set(project.map((term) => canonicalize(term, "topic", catalog)));
  return splitProfileValues(opportunity.requirements).flatMap((term) => {
    const fingerprint = canonicalize(term, "topic", catalog);
    const field = topics.has(fingerprint) ? "Project topic" : skills.has(fingerprint) ? "Skill" : undefined;
    return field ? [{ term, field }] : [];
  });
}

export function companyForOpportunity(catalog: Catalog, companyName: string) {
  const normalized = normalize(companyName);
  return catalog.companies.find((company) => normalize(company.name) === normalized);
}

export function isOpportunity(value: unknown): value is Opportunity {
  return isObject(value) && ["id", "title", "companyName", "sourceUrl", "posting", "requirements", "location", "note", "updatedAt"]
    .every((field) => typeof value[field] === "string") && isPublicLink(String(value.sourceUrl)) &&
    (value.companyId === undefined || typeof value.companyId === "string") &&
    (value.status === "saved" || value.status === "closed" ||
      (value.status === "reviewed" && typeof value.checkedOn === "string" && isDate(value.checkedOn))) &&
    (value.checkedOn === undefined || (typeof value.checkedOn === "string" && isDate(value.checkedOn)));
}

export function isOutreachRecord(value: unknown): value is OutreachRecord {
  return isObject(value) && typeof value.founderId === "string" && typeof value.note === "string" &&
    (value.opportunityId === undefined || typeof value.opportunityId === "string") &&
    value.id === outreachId(value.founderId, value.opportunityId) && pipelineStages.includes(value.stage as PipelineStage) &&
    typeof value.dueOn === "string" && (!value.dueOn || isDate(value.dueOn)) &&
    (value.chatAt === undefined || (typeof value.chatAt === "string" && Number.isFinite(Date.parse(value.chatAt)))) &&
    (value.chatTimeZone === undefined || typeof value.chatTimeZone === "string");
}
