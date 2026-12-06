import type { Evidence } from "./catalog.ts";
import { contextReason, profileAffiliations, splitProfileValues, type Match, type Profile, type ReasonKind } from "./matching.ts";

export interface Draft {
  id: string;
  founderId: string;
  catalogVersion: string;
  reasonKind: ReasonKind;
  evidenceId: string;
  candidateFact?: { label: string; value: string };
  opening: string;
  revision: number;
  subject: string;
  body: string;
}

export interface Capture {
  id: string;
  draftId: string;
  revision: number;
  founderId: string;
  subject: string;
  body: string;
  capturedAt: string;
  demoStage: "captured" | "replied";
  note: string;
}

export interface OwnerAttempt {
  id: string;
  draftId: string;
  revision: number;
  founderId: string;
  subject: string;
  body: string;
  attemptedAt: string;
  state: "provider_accepted" | "delivery_unknown" | "received_confirmed";
}

export type GmailAttempt = Pick<OwnerAttempt, "id" | "draftId" | "revision" | "founderId" | "subject" | "body" | "attemptedAt"> & {
  from: string;
  to: string;
} & ({ state: "sent"; messageId: string } | { state: "delivery_unknown" });

export function baseOpening(evidence: Evidence): string {
  return `I read that ${evidence.fact.replace(/[.!?]+$/, "")}.`;
}

function projectExcerpt(value: string): string {
  const [title, description] = value.trim().split(/\n/);
  const excerpt = description?.startsWith("• ") ? `${title}. ${description.slice(2)}` : value.trim();
  return excerpt.length > 600 ? excerpt.slice(0, 600).replace(/\s+\S*$/, "") + "…" : excerpt.replace(/[.!?]+$/, "");
}

export function createDraft(match: Match, profile: Profile, version: string): Draft {
  const reason = match.reasons[0] ?? contextReason(match.product);
  const greeting = match.founder.name.split(/\s+/)[0];
  const opening = baseOpening(reason.evidence);
  const name = profile.name.trim();
  const project = projectExcerpt(profile.project);
  const skills = splitProfileValues(profile.skills).slice(0, 4).join(", ").replace(/[.!?]+$/, "");
  const [school] = profileAffiliations(profile.school);
  const [employer] = profileAffiliations(profile.employer);
  const candidateFact = (reason.field === "school" || reason.field === "employer") && profile[reason.field].trim()
    ? { label: reason.field === "school" ? "Your education" : "Your experience",
      value: reason.profileValue ?? (reason.field === "school" ? school : employer) ?? profile[reason.field].trim() }
    : project ? { label: "Your project", value: project }
    : skills ? { label: "Your skills", value: skills }
    : profile.role.trim() ? { label: "Your role interest", value: profile.role.trim() }
    : profile.sector.trim() ? { label: "Your sector interest", value: profile.sector.trim() }
    : school ? { label: "Your education", value: school }
    : employer ? { label: "Your experience", value: employer } : undefined;
  const detail = candidateFact?.label === "Your education" ? `I studied at ${candidateFact.value}.`
    : candidateFact?.label === "Your experience" ? `I previously worked at ${candidateFact.value}.`
    : project ? `One project I built was ${project}.`
    : skills ? `I've been building my skills in ${skills}.`
    : candidateFact ? `I'm interested in ${candidateFact.value}.` : "";
  const introduction = [name ? `I'm ${name}.` : "", detail].filter(Boolean).join(" ");
  const body = [
    `Hi ${greeting},`,
    opening,
    introduction,
    `Could I ask you a few questions about the work at ${match.company.name}?`,
    name ? `Thanks,\n${name}` : "Thanks",
  ].filter(Boolean).join("\n\n");
  return {
    id: crypto.randomUUID(), founderId: match.founder.id, catalogVersion: version,
    reasonKind: reason.kind, evidenceId: reason.evidence.id, candidateFact, opening, revision: 1,
    subject: `A question about ${match.company.name}`, body,
  };
}

export function reviseDraft(draft: Draft, changes: Partial<Pick<Draft, "subject" | "body" | "opening">>): Draft {
  if (Object.entries(changes).every(([key, value]) => draft[key as keyof Draft] === value)) return draft;
  return { ...draft, ...changes, revision: draft.revision + 1 };
}

export function validationMessage(subject: string, body: string): string {
  if (!subject.trim() || !body.trim()) return "Add a subject and a message before continuing.";
  if (subject.length > 160 || /[\r\n]/.test(subject)) return "Use one subject line with 160 characters or fewer.";
  if (body.length > 5000) return "Use a message with 5,000 characters or fewer.";
  return "";
}

export function captureDraft(draft: Draft, captures: Capture[], at = new Date()): Capture[] {
  const id = `${draft.id}:${draft.revision}`;
  if (validationMessage(draft.subject, draft.body) || captures.some((capture) => capture.id === id)) return captures;
  return [{
    id, draftId: draft.id, revision: draft.revision, founderId: draft.founderId,
    subject: draft.subject, body: draft.body, capturedAt: at.toISOString(), demoStage: "captured", note: "",
  }, ...captures];
}
