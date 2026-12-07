import { afterEach, describe, expect, it, vi } from "vitest";
import { apolloProfilePath, isApolloProfilePath, localApolloProfile } from "../scripts/local-apollo.mjs";

const origin = "http://127.0.0.1:4173";
const catalog = new URL("../public/catalog/v1.json", import.meta.url);
const providerKey = "synthetic-test-key";
const request = (token?: string) => new Request(origin + apolloProfilePath + "?personId=pranay-prateek", {
  method: "POST", headers: { Origin: origin, ...(token ? { Authorization: "Bearer " + token } : {}) },
});

afterEach(() => vi.unstubAllGlobals());

describe("Apollo enrichment", () => {
  it("matches the fixed and legacy routes without catching other API paths", async () => {
    expect(isApolloProfilePath(apolloProfilePath)).toBe(true);
    expect(isApolloProfilePath(apolloProfilePath + "/pranay-prateek")).toBe(true);
    expect(isApolloProfilePath(apolloProfilePath + "-other")).toBe(false);
    const lookup = localApolloProfile({}, catalog);
    const missing = await lookup(new Request(origin + apolloProfilePath, { method: "POST" }));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ code: "invalid_profile" });
    const diagnostic = await lookup(new Request(origin + apolloProfilePath));
    expect(diagnostic.status).toBe(405);
    expect(await diagnostic.json()).toMatchObject({ code: "method_not_allowed" });
  });
  it("blocks hosted requests when ownership is unconfigured or the caller is not the owner", async () => {
    const auth = vi.fn(async () => Response.json({ users: [{ localId: "other-user" }] }));
    const provider = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", auth);
    const env = { VERCEL: "1", APOLLO_API_KEY: providerKey, VITE_FIREBASE_API_KEY: "test" };

    const unavailable = localApolloProfile(env, catalog, provider);
    const missing = await unavailable(request("identity-token"));
    expect(missing.status).toBe(503);
    expect(await missing.json()).toMatchObject({ code: "apollo_configuration_required" });
    expect(auth).not.toHaveBeenCalled();

    const ownerOnly = localApolloProfile({ ...env, FIRSTREACH_OWNER_UID: "owner" }, catalog, provider);
    const forbidden = await ownerOnly(request("identity-token"));
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toMatchObject({ code: "apollo_owner_required" });
    expect(provider).not.toHaveBeenCalled();
  });

  it("distinguishes provider rejection and rate limits for a signed-in hosted owner", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ users: [{ localId: "owner" }] })));
    const provider = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const lookup = localApolloProfile({
      VERCEL: "1", FIRSTREACH_OWNER_UID: "owner", APOLLO_API_KEY: providerKey, VITE_FIREBASE_API_KEY: "test",
    }, catalog, provider);
    const rejected = await lookup(request("identity-token"));
    expect(rejected.status).toBe(403);
    expect(await rejected.json()).toMatchObject({ code: "apollo_access_denied" });
    const throttled = await lookup(request("identity-token"));
    expect(throttled.status).toBe(429);
    expect(await throttled.json()).toMatchObject({ code: "apollo_rate_limited" });
  });

  it("requires sign-in and returns only work details for the reviewed identity", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ users: [{ localId: "demo-user" }] })));
    const provider = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({
      match_confidence: "high",
      person: {
        name: "Pranay Prateek", title: "Co-founder", email: "example@signoz.io",
        email_status: "verified", city: "Bengaluru", country: "India",
        linkedin_url: "https://www.linkedin.com/in/example-person/?trk=sample",
        organization: { name: "SigNoz", primary_domain: "signoz.io" },
        phone_number: "private", personal_emails: ["private@example.test"],
      },
    }));
    const lookup = localApolloProfile({ APOLLO_API_KEY: providerKey, VITE_FIREBASE_API_KEY: "test" }, catalog, provider);

    expect((await lookup(request())).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
    const result = await lookup(request("identity-token"));
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(await result.json()).toEqual({
      title: "Co-founder", company: "SigNoz", location: "Bengaluru, India",
      linkedinUrl: "https://www.linkedin.com/in/example-person/", workEmail: "example@signoz.io", emailStatus: "verified",
    });
    const [parameters, options] = provider.mock.calls[0];
    expect(String(parameters)).toContain("domain=signoz.io");
    expect(String(parameters)).toContain("reveal_phone_number=false");
    expect(new Headers(options?.headers).get("X-Api-Key")).toBe(providerKey);

    provider.mockImplementationOnce(async () => Response.json({
      person: { name: "Pranay Prateek", organization: { primary_domain: "unrelated.example" } },
    }));
    expect((await lookup(request("identity-token"))).status).toBe(404);
  });
});
