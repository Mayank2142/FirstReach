import { describe, expect, it } from "vitest";
import rawCatalog from "../public/catalog/v1.json";
import { readCatalog } from "../src/domain/catalog";
import { rankFounders, samples } from "../src/domain/matching";
import { captureDraft, createDraft, reviseDraft } from "../src/domain/outreach";
import { recordOutreach, requirementMatches, reviewState, type Opportunity } from "../src/domain/pipeline";
import { parseWorkspace } from "../src/storage/workspace";
import { readReviewedEmail } from "../src/services/contactFile";

const catalog = readCatalog(rawCatalog);
const match = rankFounders(catalog, samples.engineering)[0];

describe("reviewed contact evidence", () => {
  const route = catalog.contacts![0];

  it("keeps the original catalog format and publishes only redacted rows", () => {
    expect(readCatalog({ ...catalog, contacts: undefined }).contacts).toBeUndefined();
    expect(catalog.contacts).toHaveLength(32);
    expect(JSON.stringify(catalog.contacts)).not.toMatch(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  });

  it("loads only a matching contact file row from the founder's work domain", () => {
    const reviewed = catalog.contacts!.find(({ id }) => id === "reviewed-shubham-palriwala")!;
    const example = { ...reviewed, email: "someone@example.test" };
    const read = (rows: unknown, domain = "example.test") => readReviewedEmail(JSON.stringify(rows), reviewed, domain);
    expect(read([example])).toBe(example.email);
    expect(() => read([example], "example.org")).toThrow("company domain");
    expect(() => read([{ ...example, id: "another-contact" }])).toThrow("no address");
    expect(() => read([{ ...example, founderId: "another-founder" }])).toThrow("does not match");
    expect(() => read([{ ...example, kind: "company_inbox" }])).toThrow("does not match");
    expect(() => read([example, example])).toThrow("does not match");
  });

  it.each([
    { companyId: "other-company" },
    { kind: "unknown_kind" },
    { sourceUrl: "mailto:someone@example.test" },
    { sourceUrl: "https://example.com/contact?recipient=person%40example.test" },
    { routingStatus: "routable", routingCheckedOn: "2001-01-01" },
    { mailboxStatus: "accepted", mailboxCheckedOn: "" },
  ])("rejects invalid evidence based on %j", (changes) => {
    expect(() => readCatalog({ ...catalog, contacts: [{ ...route, ...changes }] })).toThrow("Invalid contact route");
  });

  it("rejects duplicate routes", () => {
    expect(() => readCatalog({ ...catalog, contacts: [route, { ...route, id: route.id + "-copy" }] })).toThrow("Duplicate contact route");
  });
});

describe("opportunities and outreach", () => {
  const saved: Opportunity = {
    id: "role", title: "Platform Developer", companyName: match.company.name, companyId: match.company.id,
    sourceUrl: "https://example.com/jobs/platform", posting: "Synthetic position", requirements: "TypeScript, Observability, Rust",
    location: "", note: "", updatedAt: "2026-12-07T10:00:00.000Z", status: "saved",
  };

  it("connects confirmed skills and projects and expires old reviews", () => {
    expect(requirementMatches(saved, samples.engineering, catalog)).toEqual([
      { term: "TypeScript", field: "Skill" }, { term: "Observability", field: "Project topic" },
    ]);
    expect(reviewState(saved, "2026-12-07")).toBe("saved");
    const reviewed = { ...saved, status: "reviewed" as const, checkedOn: "2026-12-07" };
    expect(reviewState(reviewed, "2026-12-07")).toBe("reviewed");
    expect(reviewState(reviewed, "2027-01-07")).toBe("stale");
    expect(reviewState({ ...reviewed, status: "closed" }, "2026-12-07")).toBe("closed");
    expect(createDraft(match, samples.engineering, catalog.catalogVersion,
      { intent: "role", opportunity: { ...reviewed, status: "closed" } }).body).not.toContain("Platform Developer posting");
  });

  it("keeps a single pipeline item per founder and opportunity", () => {
    const saved = recordOutreach([], "founder", undefined, "saved");
    const drafted = recordOutreach(saved, "founder", undefined, "drafted");
    expect(recordOutreach(drafted, "founder", undefined, "saved")).toBe(drafted);
    expect(recordOutreach(drafted, "founder", "role", "saved")).toHaveLength(2);
  });

  it("migrates old draft snapshots and keeps a recipient edit in a new revision", () => {
    const draft = createDraft(match, samples.engineering, catalog.catalogVersion);
    const revised = reviseDraft(draft, { testRecipient: "company@example.test" });
    const captures = captureDraft(revised, []);
    expect(captureDraft(revised, captures)).toBe(captures);
    const v1 = { schemaVersion: 1, profile: samples.engineering, drafts: [revised], captures };
    const serialized = JSON.stringify(v1);
    const migrated = parseWorkspace(serialized);
    expect(migrated).toMatchObject({ schemaVersion: 2, drafts: JSON.parse(serialized).drafts, captures,
      outreach: [{ stage: "captured", founderId: revised.founderId }] });
    expect(captures[0].testRecipient).toBe("company@example.test");
  });
});
