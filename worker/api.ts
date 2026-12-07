import { evidenceFor, isObject, type Catalog, type Evidence } from "../src/domain/catalog.ts";
import type { ReasonKind } from "../src/domain/matching.ts";
import { validationMessage } from "../src/domain/outreach.ts";
import { contactEmailPath, handleContactEmail } from "./contact-email.mjs";

interface LimitBinding { limit(input: { key: string }): Promise<{ success: boolean }> }

export interface Environment {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  AI_MODEL?: string;
  AI_LIMIT?: LimitBinding;
  EMAIL?: { send(input: { from: string; to: string; subject: string; text: string }): Promise<{ messageId: string } | { rejected: true }> };
  OWNER_LIMIT?: LimitBinding;
  OWNER_SEND_SECRET?: string;
  OWNER_TEST_TO?: string;
  OWNER_FROM?: string;
  FIREBASE_WEB_API_KEY?: string;
  FOUNDER_CONTACTS_JSON?: string;
}

const topicToken = "[[EVIDENCE_TOPIC]]";
const approvedQuestions = [
  `How does your team approach ${topicToken}?`,
  `What has shaped your approach to ${topicToken}?`,
  `What have you learned about ${topicToken}?`,
  `How do you think about ${topicToken}?`,
];
const evidenceKinds: Record<ReasonKind, Evidence["kind"]> = {
  shared_school: "affiliation", shared_employer: "affiliation", project_fit: "product",
  skill_fit: "product", sector_fit: "product", role_fit: "product", role_proximity: "role",
  hiring_signal: "hiring", company_context: "product",
};

const json = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});
const error = (status: number, code: string, message: string) => json({ code, message }, status);
const fallback = (reason: string) => json({ mode: "template", reason });

function ownerReady(env: Environment) {
  return Boolean(env.EMAIL && env.OWNER_LIMIT && env.OWNER_FROM && env.OWNER_TEST_TO && env.OWNER_SEND_SECRET &&
    env.OWNER_SEND_SECRET.length >= 24);
}

function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 24_000) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    return isObject(value) ? value : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function approvedOpening(output: unknown, topic: string, questions: readonly string[]): string | null {
  if (!isObject(output) || typeof output.response !== "string" || output.response.length > 350) return null;
  try {
    const jsonOutput = output.response.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i, "$1");
    const parsed: unknown = JSON.parse(jsonOutput);
    if (!isObject(parsed) || !exactKeys(parsed, ["opening"]) || typeof parsed.opening !== "string" ||
      !questions.includes(parsed.opening)) return null;
    return parsed.opening.replace(topicToken, topic);
  } catch {
    return null;
  }
}

function withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Provider timed out")), timeoutMs);
    operation.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (cause: unknown) => { clearTimeout(timer); reject(cause); },
    );
  });
}

async function polish(request: Request, env: Environment, catalog: Catalog): Promise<Response> {
  const input = await readBody(request);
  if (!input || !exactKeys(input, ["catalogVersion", "founderId", "evidenceIds", "reasonKind"]) ||
    typeof input.catalogVersion !== "string" || typeof input.founderId !== "string" ||
    typeof input.reasonKind !== "string" || !Object.hasOwn(evidenceKinds, input.reasonKind) ||
    !Array.isArray(input.evidenceIds) || input.evidenceIds.length !== 1 || typeof input.evidenceIds[0] !== "string") {
    return error(400, "invalid_brief", "The opening brief is invalid.");
  }
  if (input.catalogVersion !== catalog.catalogVersion) return error(409, "stale_catalog", "Open the founder again to use the current catalog.");
  const founder = catalog.founders.find((item) => item.id === input.founderId);
  const [requestedId] = input.evidenceIds;
  const selected = founder && evidenceFor(catalog, founder).find((item) => item.id === requestedId);
  const reason = input.reasonKind as ReasonKind;
  if (!selected || selected.kind !== evidenceKinds[reason] ||
    (reason === "shared_school" && selected.affiliationKind !== "school") ||
    (reason === "shared_employer" && selected.affiliationKind !== "employer")) {
    return error(400, "invalid_evidence", "The selected evidence does not support this founder or match reason.");
  }
  if (!env.AI || !env.AI_MODEL || !env.AI_LIMIT) return fallback("integration_unavailable");

  const topic = selected.kind === "affiliation"
    ? catalog.aliases.find((alias) => alias.kind === selected.affiliationKind && alias.canonical === selected.affiliationId)?.label
    : selected.tags[0];
  if (!topic || !/^[\p{L}\p{N}][\p{L}\p{N} &,.'/-]{0,68}$/u.test(topic)) return fallback("no_approved_topic");
  const questions = reason === "shared_school"
    ? [`What did you take away from your time at ${topicToken}?`, `What was most useful to you about studying at ${topicToken}?`]
    : reason === "shared_employer" ? [`What did you learn while working at ${topicToken}?`] : approvedQuestions;
  try {
    const limit = await env.AI_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "default" });
    if (!limit.success) return error(429, "polish_throttled", "Try again shortly. The base draft is still available.");
    const modelOutput = await withTimeout(env.AI.run(env.AI_MODEL, {
      messages: [
        { role: "system", content: `Return JSON with an opening field containing exactly one of these questions, without changing the placeholder: ${JSON.stringify(questions)}` },
        { role: "user", content: `Pick a short professional first-contact opening for the reviewed topic: ${topic}.` },
      ],
      max_tokens: 110,
      temperature: 0.15,
    }), 9000);
    const opening = approvedOpening(modelOutput, topic, questions);
    return opening ? json({ mode: "ai", opening, evidenceIds: [selected.id] }) : fallback("output_rejected");
  } catch {
    return fallback("provider_unavailable");
  }
}

async function secretMatches(actual: string, expected: string): Promise<boolean> {
  const encode = new TextEncoder();
  const hashes = await Promise.all([actual, expected].map((value) => crypto.subtle.digest("SHA-256", encode.encode(value))));
  const left = new Uint8Array(hashes[0]);
  const right = new Uint8Array(hashes[1]);
  let differences = 0;
  for (let i = 0; i < left.length; i++) differences |= left[i] ^ right[i];
  return differences === 0;
}

async function testSend(request: Request, env: Environment): Promise<Response> {
  if (!ownerReady(env)) return error(404, "send_unavailable", "Owner test delivery is unavailable.");
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return error(401, "owner_required", "Enter the owner secret to send a test.");
  const key = authorization.slice(7);
  if (key.length > 256 || !await secretMatches(key, env.OWNER_SEND_SECRET!)) {
    return error(403, "owner_rejected", "The owner secret was rejected.");
  }
  const input = await readBody(request);
  if (!input || !exactKeys(input, ["draftId", "revision", "subject", "body"]) ||
    typeof input.draftId !== "string" || !/^[\w-]{1,80}$/.test(input.draftId) ||
    !Number.isSafeInteger(input.revision) || Number(input.revision) < 1 ||
    typeof input.subject !== "string" || typeof input.body !== "string") {
    return error(400, "invalid_draft", "The reviewed draft payload is invalid.");
  }
  const message = validationMessage(input.subject, input.body);
  if (message) return error(400, "invalid_draft", message);
  try {
    const limit = await env.OWNER_LIMIT!.limit({ key: "owner-inbox" });
    if (!limit.success) return error(429, "owner_throttled", "Wait one minute before requesting another owner test.");
  } catch {
    return error(503, "send_unavailable", "The owner test cooldown could not be verified. No send was attempted.");
  }
  try {
    const receipt = await withTimeout(env.EMAIL!.send({
      from: env.OWNER_FROM!, to: env.OWNER_TEST_TO!, subject: input.subject, text: input.body,
    }), 9500);
    if (receipt && "rejected" in receipt) {
      return error(502, "provider_rejected", "The mail server rejected this test.");
    }
    if (receipt && "messageId" in receipt && typeof receipt.messageId === "string" && receipt.messageId) {
      return json({ state: "provider_accepted", messageId: receipt.messageId });
    }
  } catch {
    // The provider may have accepted an attempt even when its response timed out.
  }
  return error(502, "delivery_unknown", "Delivery is uncertain. Check the owner inbox before trying again.");
}

export async function handleRequest(request: Request, env: Environment, catalog: Catalog): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) {
    return env.ASSETS ? env.ASSETS.fetch(request) : error(404, "not_found", "This page is unavailable.");
  }
  if (url.pathname.startsWith(contactEmailPath)) return handleContactEmail(request, {
    apiKey: env.FIREBASE_WEB_API_KEY,
    readContacts: env.FOUNDER_CONTACTS_JSON ? () => env.FOUNDER_CONTACTS_JSON! : undefined,
    readCatalog: () => catalog,
  });
  if (url.pathname === "/api/capabilities" && request.method === "GET") {
    return json({ aiPolishConfigured: Boolean(env.AI && env.AI_MODEL && env.AI_LIMIT), ownerTestConfigured: ownerReady(env) });
  }
  if (!["/api/polish", "/api/test-send"].includes(url.pathname)) return error(404, "not_found", "This API route is unavailable.");
  if (request.method !== "POST") return error(405, "method_not_allowed", "Use POST for this API route.");
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return error(403, "origin_rejected", "Use the FirstReach app to make this request.");
  return url.pathname === "/api/polish" ? polish(request, env, catalog) : testSend(request, env);
}
