import { isObject } from "../domain/catalog";
import { emptyProfile, profileSchools, type Profile } from "../domain/matching";
import type { Capture, Draft, GmailAttempt, OwnerAttempt } from "../domain/outreach";
import { draftIntents, isOpportunity, isOutreachRecord, recordOutreach, testRecipients, type Opportunity, type OutreachRecord } from "../domain/pipeline";

export const workspaceKey = "proofr-workspace";
export const reviewerWorkspaceKey = "firstreach:reviewer";

export function accountWorkspaceKey(projectId: string, uid: string): string {
  return `firstreach:workspace:${encodeURIComponent(projectId)}:${encodeURIComponent(uid)}`;
}

export interface Workspace {
  schemaVersion: 2;
  profile: Profile | null;
  drafts: Draft[];
  captures: Capture[];
  ownerAttempts: OwnerAttempt[];
  gmailAttempts: GmailAttempt[];
  opportunities: Opportunity[];
  outreach: OutreachRecord[];
}

export function newWorkspace(profile: Profile | null = null): Workspace {
  return { schemaVersion: 2, profile, drafts: [], captures: [], ownerAttempts: [], gmailAttempts: [], opportunities: [], outreach: [] };
}

function strings(value: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === "string");
}

function isDraft(value: unknown): value is Draft {
  return isObject(value) && strings(value, ["id", "founderId", "catalogVersion", "reasonKind", "evidenceId",
    "opening", "subject", "body"]) && Number.isSafeInteger(value.revision) && Number(value.revision) > 0 &&
    ["opportunityId", "contactId", "previousDraftId"].every((key) => value[key] === undefined || typeof value[key] === "string") &&
    (value.intent === undefined || draftIntents.some((intent) => value.intent === intent)) &&
    (value.testRecipient === undefined || testRecipients.some((address) => value.testRecipient === address)) &&
    (value.candidateFact === undefined || (isObject(value.candidateFact) && strings(value.candidateFact, ["label", "value"])));
}

function isCapture(value: unknown): value is Capture {
  return isObject(value) && strings(value, ["id", "draftId", "founderId", "subject", "body", "capturedAt", "note"]) &&
    Number.isSafeInteger(value.revision) && (value.demoStage === "captured" || value.demoStage === "replied");
}

function isOwnerAttempt(value: unknown): value is OwnerAttempt {
  return isObject(value) && strings(value, ["id", "draftId", "founderId", "subject", "body", "attemptedAt"]) &&
    Number.isSafeInteger(value.revision) && (value.state === "provider_accepted" ||
      value.state === "received_confirmed" || value.state === "delivery_unknown");
}

function isGmailAttempt(value: unknown): value is GmailAttempt {
  return isObject(value) && strings(value, ["id", "draftId", "founderId", "subject", "body", "attemptedAt", "from", "to"]) &&
    Number.isSafeInteger(value.revision) && (value.state === "delivery_unknown" ||
      (value.state === "sent" && typeof value.messageId === "string" && value.messageId.length > 0));
}

export function parseWorkspace(raw: string | null): Workspace {
  if (!raw) return newWorkspace();
  const value: unknown = JSON.parse(raw);
  if (!isObject(value) || (value.schemaVersion !== 1 && value.schemaVersion !== 2)) return newWorkspace();
  const savedProfile = isObject(value.profile) && strings(value.profile, Object.keys(emptyProfile))
    ? value.profile as unknown as Profile : null;
  const profile = savedProfile ? { ...savedProfile, school: profileSchools(savedProfile.school).join("\n") } : null;
  const drafts = Array.isArray(value.drafts) ? value.drafts.filter(isDraft) : [];
  const captures = Array.isArray(value.captures) ? value.captures.filter(isCapture) : [];
  const ownerAttempts = Array.isArray(value.ownerAttempts) ? value.ownerAttempts.filter(isOwnerAttempt) : [];
  const gmailAttempts = Array.isArray(value.gmailAttempts) ? value.gmailAttempts.filter(isGmailAttempt) : [];
  const opportunities = Array.isArray(value.opportunities) ? value.opportunities.filter(isOpportunity) : [];
  let outreach = Array.isArray(value.outreach) ? value.outreach.filter(isOutreachRecord) : [];
  if (value.schemaVersion === 1) {
    const opportunitiesByDraft = new Map(drafts.map((draft) => [draft.id, draft.opportunityId]));
    for (const draft of drafts) outreach = recordOutreach(outreach, draft.founderId, draft.opportunityId, "drafted");
    for (const capture of captures) {
      outreach = recordOutreach(outreach, capture.founderId, opportunitiesByDraft.get(capture.draftId), "captured");
    }
    for (const attempt of [...ownerAttempts, ...gmailAttempts]) {
      if (attempt.state !== "delivery_unknown") {
        outreach = recordOutreach(outreach, attempt.founderId, opportunitiesByDraft.get(attempt.draftId),
          attempt.state === "sent" ? "sent" : "test_sent");
      }
    }
  }
  return { schemaVersion: 2, profile, drafts, captures, ownerAttempts, gmailAttempts, opportunities, outreach };
}

export function loadWorkspace(key = workspaceKey, defaultProfile: Profile | null = null): { data: Workspace; restricted: boolean } {
  const fallback = newWorkspace(defaultProfile);
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { data: fallback, restricted: true };
  }
  try {
    return { data: raw ? parseWorkspace(raw) : fallback, restricted: false };
  } catch {
    return { data: fallback, restricted: false };
  }
}

export function saveWorkspace(data: Workspace, key = workspaceKey): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
