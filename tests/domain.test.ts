import { describe, expect, it } from "vitest";
import catalogJson from "../public/catalog/v1.json";
import { canonicalize, readCatalog } from "../src/domain/catalog";
import { emptyProfile, findCampusMatches, rankFounders, samples } from "../src/domain/matching";
import { captureDraft, createDraft, reviseDraft, validationMessage } from "../src/domain/outreach";
import { parseWorkspace } from "../src/storage/workspace";

const catalog = readCatalog(catalogJson);
const campusFounder = "sanskriti-dawle";

describe("reviewed catalog", () => {
  it("ships the full reviewed seed and resolves every founder", () => {
    expect(catalog.companies).toHaveLength(34);
    expect(catalog.founders).toHaveLength(48);
    expect(() => readCatalog({ ...catalog, companies: catalog.companies.slice(1) })).toThrow("Unknown company");
  });

  it("rejects duplicate company domains and missing founder evidence", () => {
    expect(() => readCatalog({
      ...catalog, companies: [...catalog.companies, { ...catalog.companies[0], id: "copy" }],
    })).toThrow("Duplicate company domain");
    expect(() => readCatalog({
      ...catalog, evidence: catalog.evidence.filter((item) => item.id !== `${campusFounder}-role`),
    })).toThrow("Missing role evidence");
  });
});

describe("deterministic matches", () => {
  it("lists only sourced VIT founders in the campus view, without a self-reported profile", () => {
    const all = rankFounders(catalog, emptyProfile);
    const vit = findCampusMatches(all, catalog, "");
    expect(vit).toHaveLength(24);
    expect(vit.some(({ founder }) => founder.id === campusFounder)).toBe(false);
    expect(new Set(vit.map(({ reasons }) => reasons[0].evidence.affiliationId))).toEqual(
      new Set(["vit", "vit-vellore", "vit-chennai", "vit-ap", "vit-bhopal"]));
    expect(vit.every(({ reasons }) => reasons[0].field === null && reasons[0].evidence.kind === "affiliation")).toBe(true);
  });

  it("filters founders by the person's documented campuses, including colleges outside VIT", () => {
    const all = rankFounders(catalog, emptyProfile);
    const vellore = findCampusMatches(all, catalog, "Vellore Institute of Technology, Vellore, Tamil Nadu");
    expect(vellore).toHaveLength(6);
    expect(vellore.every(({ reasons }) => reasons[0].evidence.affiliationId === "vit-vellore")).toBe(true);
    expect(findCampusMatches(all, catalog, "VIT Campus")).toHaveLength(24);
    const combined = findCampusMatches(all, catalog, "BITS Goa\nIndian Institute of Technology Roorkee");
    expect(combined.map(({ founder }) => founder.id)).toEqual(["harshil-mathur", "sanskriti-dawle", "shashank-kumar"]);
    expect(findCampusMatches(all, catalog, "BITS Pilani, Hyderabad Campus")).toEqual([]);
  });

  it("recognizes VIT aliases and keeps an explicit Chennai match campus-specific", () => {
    expect(canonicalize("VIT, Vellore", "school", catalog)).toBe("vit-vellore");
    expect(canonicalize("Vellore Institute of Technology, Vellore, Tamil Nadu", "school", catalog)).toBe("vit-vellore");
    expect(canonicalize("VIT Campus", "school", catalog)).toBe("vit");
    const chennai = rankFounders(catalog, { ...emptyProfile, school: "VIT, Chennai" })
      .filter(({ reasons }) => reasons.some(({ kind }) => kind === "shared_school"));
    expect(chennai).toHaveLength(3);
    expect(chennai.every(({ reasons }) => reasons[0].evidence.affiliationId === "vit-chennai")).toBe(true);
    const acrossVIT = rankFounders(catalog, { ...emptyProfile, school: "VIT Campus" })
      .filter(({ reasons }) => reasons.some(({ kind }) => kind === "shared_school"));
    expect(acrossVIT).toHaveLength(24);
  });
  it("matches the Goa campus exactly, including reviewed aliases", () => {
    const exact = rankFounders(catalog, { ...samples.campus, school: "BITS Goa" })[0];
    expect(exact.founder.id).toBe(campusFounder);
    expect(exact.reasons[0]).toMatchObject({ kind: "shared_school", points: 35 });
    for (const school of ["BITS Pilani, Hyderabad Campus", "BITS Pilani", ""]) {
      const other = rankFounders(catalog, { ...samples.campus, school }).find((match) => match.founder.id === campusFounder);
      expect(other?.reasons.some((reason) => reason.kind === "shared_school")).toBe(false);
    }
  });

  it("uses a later employer for ranking and mentions only that employer in the email", () => {
    const profile = { ...emptyProfile, name: "Riya Mehta", employer: "Other Employer\nIndigo Labs" };
    const employerCatalog = {
      ...catalog,
      evidence: catalog.evidence.map((item) => item.kind === "affiliation" && item.affiliationKind === "school"
        ? { ...item, affiliationKind: "employer" as const, affiliationId: "indigo labs" }
        : item),
    };
    const match = rankFounders(employerCatalog, profile).find(({ founder }) => founder.id === campusFounder)!;
    expect(match.reasons[0]).toMatchObject({ kind: "shared_employer", profileValue: "Indigo Labs" });
    expect(createDraft(match, profile, catalog.catalogVersion).body).toContain("I previously worked at Indigo Labs.");
  });

  it("finds a sourced project match and keeps zero-score ties stable", () => {
    const top = rankFounders(catalog, samples.engineering)[0];
    expect(top.company.id).toBe("signoz");
    expect(top.reasons[0]).toMatchObject({ kind: "project_fit", evidence: { id: "signoz-product" } });
    const blanks = rankFounders(catalog, emptyProfile);
    expect(blanks.every((match) => match.score === 0 && match.reasons.length === 0)).toBe(true);
    expect(blanks.map(({ founder }) => founder.id)).toEqual(catalog.founders.map(({ id }) => id).sort());
  });
});

describe("draft history", () => {
  it("retains the confirmed candidate fact used for a shared-school introduction", () => {
    const draft = createDraft(rankFounders(catalog, samples.campus)[0], samples.campus, catalog.catalogVersion);
    expect(draft.candidateFact).toEqual({ label: "Your education", value: samples.campus.school });
    expect(draft.body).toContain("I studied at BITS Pilani, Goa Campus.");
  });

  it("deduplicates a revision and preserves exact snapshots when edited", () => {
    const draft = createDraft(rankFounders(catalog, samples.engineering)[0], samples.engineering, catalog.catalogVersion);
    const first = captureDraft(draft, []);
    const edited = reviseDraft(draft, { body: "  Exact copy\nWith a second line.  " });
    const next = captureDraft(edited, first);
    expect(captureDraft(draft, first)).toBe(first);
    expect(next[0]).toMatchObject({ body: "  Exact copy\nWith a second line.  ", revision: 2 });
    expect(next[1]?.body).toBe(draft.body);
    expect(reviseDraft(edited, { body: edited.body })).toBe(edited);
  });

  it("validates email fields and ignores malformed saved records", () => {
    expect(validationMessage("a\nb", "test")).toMatch(/one subject line/);
    expect(validationMessage("", "test")).toMatch(/subject/);
    expect(parseWorkspace(JSON.stringify({
      schemaVersion: 1, profile: samples.engineering, captures: [{ id: "broken" }], drafts: [null],
    }))).toMatchObject({ profile: samples.engineering, captures: [], drafts: [] });
  });
});
