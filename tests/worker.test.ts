import { beforeEach, describe, expect, it, vi } from "vitest";
import data from "../public/catalog/v1.json";
import { readCatalog } from "../src/domain/catalog";
import { handleRequest, type Environment } from "../worker/api";

const catalog = readCatalog(data);
const url = "https://proofr.example";
const secret = "a-placeholder-owner-token-for-tests";
const mail = vi.fn(async () => ({ messageId: "fixture-receipt" }));
const ai = vi.fn<(model: string, input: unknown) => Promise<unknown>>();
const allowed = { limit: async () => ({ success: true }) };
const env: Environment = {
  AI: { run: ai }, AI_MODEL: "fake-model", AI_LIMIT: allowed, EMAIL: { send: mail }, OWNER_LIMIT: allowed,
  OWNER_SEND_SECRET: secret, OWNER_TEST_TO: "owner@example.test", OWNER_FROM: "proofr@example.test",
};
const brief = {
  catalogVersion: catalog.catalogVersion, founderId: "ankit-nayan",
  evidenceIds: ["signoz-product"], reasonKind: "project_fit",
};
const draft = { draftId: "example", revision: 1, subject: "Exact subject", body: "Exact copy\n\nIncluding this spacing.  " };

function request(route: string, body: unknown, authorization?: string, origin = url) {
  return new Request(url + route, {
    method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Origin: origin, ...(authorization ? { Authorization: authorization } : {}) },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ai.mockResolvedValue({ response: JSON.stringify({ opening: "How does your team approach [[EVIDENCE_TOPIC]]?" }) });
});

describe("reviewed contact email", () => {
  it("returns only the matching address after Firebase accepts the signed-in session", async () => {
    const route = catalog.contacts!.find((item) => item.founderId === "shubham-palriwala")!;
    const fixtureEmail = "sample@agnost.ai";
    const contactEnv = {
      ...env, FIREBASE_WEB_API_KEY: "firebase-fixture",
      FOUNDER_CONTACTS_JSON: JSON.stringify([{ ...route, email: fixtureEmail }]),
    };
    const endpoint = url + "/api/contact-email/" + route.id;
    const signedIn = new Request(endpoint, { headers: { Authorization: "Bearer fixture-token" } });
    const verify = vi.fn()
      .mockResolvedValueOnce(Response.json({}, { status: 400 }))
      .mockImplementation(async () => Response.json({ users: [{ localId: "uid-fixture" }] }));
    vi.stubGlobal("fetch", verify);
    try {
      expect((await handleRequest(new Request(endpoint), contactEnv, catalog)).status).toBe(401);
      expect(verify).not.toHaveBeenCalled();
      expect((await handleRequest(signedIn, contactEnv, catalog)).status).toBe(401);
      const response = await handleRequest(signedIn, contactEnv, catalog);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ email: fixtureEmail });
      expect(verify.mock.lastCall?.[1].body).toBe(JSON.stringify({ idToken: "fixture-token" }));
      const mismatched = { ...contactEnv, FOUNDER_CONTACTS_JSON: JSON.stringify([{ ...route, email: "sample@example.test" }]) };
      expect((await handleRequest(signedIn, mismatched, catalog)).status).toBe(404);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("AI API", () => {
  it("exposes capabilities without exposing owner settings", async () => {
    const response = await handleRequest(new Request(url + "/api/capabilities"), env, catalog);
    expect(await response.json()).toEqual({ aiPolishConfigured: true, ownerTestConfigured: true });
  });

  it("uses approved evidence and returns a server-substituted opener", async () => {
    const response = await handleRequest(request("/api/polish", brief), env, catalog);
    expect(await response.json()).toEqual({
      mode: "ai", opening: "How does your team approach log analysis?", evidenceIds: ["signoz-product"],
    });
    expect(ai).toHaveBeenCalledOnce();
  });

  it("rejects stale catalogs, unrelated evidence, and mismatched reasons", async () => {
    const stale = await handleRequest(request("/api/polish", { ...brief, catalogVersion: "old" }), env, catalog);
    const unrelated = await handleRequest(request("/api/polish", { ...brief, evidenceIds: ["tooljet-product"] }), env, catalog);
    const inconsistent = await handleRequest(request("/api/polish", { ...brief, reasonKind: "shared_school" }), env, catalog);
    expect([stale.status, unrelated.status, inconsistent.status]).toEqual([409, 400, 400]);
    expect(ai).not.toHaveBeenCalled();
  });

  it("keeps the template when the response is rejected or the provider fails", async () => {
    ai.mockResolvedValueOnce({ response: '{"opening":"I heard you are hiring 50 engineers. Is that true?"}' });
    ai.mockRejectedValueOnce(new Error("fixture unavailable"));
    const rejected = await handleRequest(request("/api/polish", brief), env, catalog);
    const unavailable = await handleRequest(request("/api/polish", brief), env, catalog);
    expect(await rejected.json()).toEqual({ mode: "template", reason: "output_rejected" });
    expect(await unavailable.json()).toEqual({ mode: "template", reason: "provider_unavailable" });
  });

  it("enforces provider rate limits and requires same-origin browser requests", async () => {
    const limited = await handleRequest(request("/api/polish", brief), {
      ...env, AI_LIMIT: { limit: async () => ({ success: false }) },
    }, catalog);
    const denied = await handleRequest(request("/api/polish", brief, undefined, "https://other.example"), env, catalog);
    expect([limited.status, denied.status]).toEqual([429, 403]);
    expect(ai).not.toHaveBeenCalled();
  });
});

describe("fixed-recipient owner mail", () => {
  it("requires the correct secret and rejects recipient overrides before calling mail", async () => {
    const noAuth = await handleRequest(request("/api/test-send", draft), env, catalog);
    const badAuth = await handleRequest(request("/api/test-send", draft, "Bearer nope"), env, catalog);
    const override = await handleRequest(request("/api/test-send", { ...draft, to: "other@example.test" }, `Bearer ${secret}`), env, catalog);
    expect([noAuth.status, badAuth.status, override.status]).toEqual([401, 403, 400]);
    expect(mail).not.toHaveBeenCalled();
  });

  it("retains the exact subject and body and uses only the configured address", async () => {
    const response = await handleRequest(request("/api/test-send", draft, `Bearer ${secret}`), env, catalog);
    expect(await response.json()).toEqual({ state: "provider_accepted", messageId: "fixture-receipt" });
    expect(mail).toHaveBeenCalledExactlyOnceWith({
      from: env.OWNER_FROM, to: env.OWNER_TEST_TO, subject: draft.subject, text: draft.body,
    });
  });

  it("marks an ambiguous provider response without claiming receipt", async () => {
    mail.mockRejectedValueOnce(new Error("fixture transport failure"));
    const response = await handleRequest(request("/api/test-send", draft, `Bearer ${secret}`), env, catalog);
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "delivery_unknown" });
  });

  it("avoids calling mail when the cooldown rejects a test", async () => {
    const response = await handleRequest(request("/api/test-send", draft, `Bearer ${secret}`), {
      ...env, OWNER_LIMIT: { limit: async () => ({ success: false }) },
    }, catalog);
    expect(response.status).toBe(429);
    expect(mail).not.toHaveBeenCalled();
  });
});
