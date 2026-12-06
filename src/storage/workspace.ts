import { isObject } from "../domain/catalog";
import { emptyProfile, type Profile } from "../domain/matching";
import type { Capture, Draft, GmailAttempt, OwnerAttempt } from "../domain/outreach";

export const workspaceKey = "proofr-workspace";

export function accountWorkspaceKey(projectId: string, uid: string): string {
  return `firstreach:workspace:${encodeURIComponent(projectId)}:${encodeURIComponent(uid)}`;
}

export interface Workspace {
  schemaVersion: 1;
  profile: Profile | null;
  drafts: Draft[];
  captures: Capture[];
  ownerAttempts: OwnerAttempt[];
  gmailAttempts: GmailAttempt[];
}

const initialWorkspace: Workspace = {
  schemaVersion: 1, profile: null, drafts: [], captures: [], ownerAttempts: [], gmailAttempts: [],
};

function strings(value: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === "string");
}

function isDraft(value: unknown): value is Draft {
  return isObject(value) && strings(value, ["id", "founderId", "catalogVersion", "reasonKind", "evidenceId",
    "opening", "subject", "body"]) && Number.isSafeInteger(value.revision) && Number(value.revision) > 0 &&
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
  if (!raw) return initialWorkspace;
  const value: unknown = JSON.parse(raw);
  if (!isObject(value) || value.schemaVersion !== 1) return initialWorkspace;
  const profile = isObject(value.profile) && strings(value.profile, Object.keys(emptyProfile))
    ? value.profile as unknown as Profile : null;
  return {
    schemaVersion: 1, profile,
    drafts: Array.isArray(value.drafts) ? value.drafts.filter(isDraft) : [],
    captures: Array.isArray(value.captures) ? value.captures.filter(isCapture) : [],
    ownerAttempts: Array.isArray(value.ownerAttempts) ? value.ownerAttempts.filter(isOwnerAttempt) : [],
    gmailAttempts: Array.isArray(value.gmailAttempts) ? value.gmailAttempts.filter(isGmailAttempt) : [],
  };
}

export function loadWorkspace(key = workspaceKey): { data: Workspace; restricted: boolean } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { data: initialWorkspace, restricted: true };
  }
  try {
    return { data: parseWorkspace(raw), restricted: false };
  } catch {
    return { data: initialWorkspace, restricted: false };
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
