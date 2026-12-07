import { describe, expect, it } from "vitest";
import catalogJson from "../public/catalog/v1.json";
import { canonicalize, profileRole, readCatalog } from "../src/domain/catalog";
import { emptyProfile, findCampusMatches, rankFounders, samples } from "../src/domain/matching";
import { captureDraft, createDraft, reviseDraft, validationMessage } from "../src/domain/outreach";
import { parseWorkspace } from "../src/storage/workspace";

const catalog = readCatalog(catalogJson);
const campusFounder = "sanskriti-dawle";

describe("reviewed catalog", () => {
  it("ships reviewed profiles with role groups and keeps existing founder roles", () => {
    expect(catalog.companies).toHaveLength(108);
    expect(catalog.founders).toHaveLength(208);
    expect(catalog.founders.filter((person) => profileRole(person) === "talent_acquisition")).toHaveLength(3);
    expect(profileRole(catalog.founders.find((person) => person.id === campusFounder)!)).toBe("co_founder");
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
    expect(vit).toHaveLength(30);
    expect(vit.find(({ founder }) => founder.id === "akhil-reddy-kuppismart")?.reasons[0].evidence.affiliationId).toBe("vit");
    expect(vit.some(({ founder }) => founder.id === campusFounder)).toBe(false);
    expect(new Set(vit.map(({ reasons }) => reasons[0].evidence.affiliationId))).toEqual(
      new Set(["vit", "vit-vellore", "vit-chennai", "vit-ap", "vit-bhopal"]));
    expect(vit.every(({ reasons }) => reasons[0].field === null && reasons[0].evidence.kind === "affiliation")).toBe(true);
  });

  it("filters founders by the person's documented campuses, including colleges outside VIT", () => {
    const all = rankFounders(catalog, emptyProfile);
    const vellore = findCampusMatches(all, catalog, "Vellore Institute of Technology, Vellore, Tamil Nadu");
    expect(vellore).toHaveLength(9);
    expect(vellore.map(({ founder }) => founder.id)).toEqual(expect.arrayContaining([
      "nishant-gupta-renaura", "palash-pandey", "paurav-rastogi",
    ]));
    expect(vellore.every(({ reasons }) => reasons[0].evidence.affiliationId === "vit-vellore")).toBe(true);
    expect(findCampusMatches(all, catalog, "VIT Campus")).toHaveLength(30);
    const combined = findCampusMatches(all, catalog, "BITS Goa\nIndian Institute of Technology Roorkee");
    expect(combined.map(({ founder }) => founder.id)).toEqual([
      "harshil-mathur", "rahul-sharma-zetwerk", "sanskriti-dawle", "shashank-kumar",
    ]);
    expect(findCampusMatches(all, catalog, "BITS Pilani, Hyderabad Campus")).toEqual([]);
  });

  it("matches new campuses and keeps all sourced affiliations for founders who share both schools", () => {
    const all = rankFounders(catalog, emptyProfile);
    const matches = findCampusMatches(all, catalog, "National Institute of Technology Karnataka, Surathkal\nIIMB");
    expect(matches.map(({ founder }) => founder.id)).toEqual([
      "abhinav-lal", "peyush-bansal", "sahil-barua", "shashank-nd", "vipul-parekh",
    ]);
    const sahil = matches.find(({ founder }) => founder.id === "sahil-barua");
    expect(sahil?.reasons.map(({ evidence }) => evidence.affiliationId)).toEqual(["nitk-surathkal", "iim-bangalore"]);
    expect(findCampusMatches(all, catalog, "NIFT Kolkata Campus").map(({ company }) => company.sector)).toEqual(["Fashion and design"]);
    expect(findCampusMatches(all, catalog, "BITS Pilani, Pilani Campus").map(({ founder }) => founder.id)).toEqual([
      "hari-menon", "phanindra-sama", "sriharsha-majety",
    ]);
    const healthcare = rankFounders(catalog, { ...emptyProfile, school: "IISc Bangalore", sector: "Healthtech" })[0];
    expect(healthcare.founder.id).toBe("geetha-manjunath");
    expect(healthcare.reasons.map(({ kind }) => kind)).toEqual(["shared_school", "sector_fit"]);
  });

  it("matches VIT Vellore even when a saved school entry contains a CGPA", () => {
    const campus = "Vellore Institute of Technology, Vellore";
    const profile = { ...emptyProfile, school: campus + ", CGPA: 8.91/10" };
    const ranked = rankFounders(catalog, profile);
    const campusMatches = findCampusMatches(ranked, catalog, profile.school);
    expect(campusMatches).toHaveLength(9);
    expect(campusMatches.every(({ reasons }) => reasons[0].evidence.affiliationId === "vit-vellore")).toBe(true);
    expect(ranked.filter(({ reasons }) => reasons.some(({ kind }) => kind === "shared_school"))).toHaveLength(9);
    expect(createDraft(ranked[0], profile, catalog.catalogVersion).candidateFact)
      .toEqual({ label: "Your education", value: campus });
    expect(parseWorkspace(JSON.stringify({ schemaVersion: 1, profile })).profile?.school).toBe(campus);
  });

  it("matches new schools and industries without conflating BIT and BITS campuses", () => {
    const all = rankFounders(catalog, emptyProfile);
    expect(findCampusMatches(all, catalog, "Birla Institute of Technology, Mesra").map(({ founder }) => founder.id))
      .toEqual(["amit-chaudhary-lenskart"]);
    expect(findCampusMatches(all, catalog, "BITS Pilani (campus unspecified)").map(({ founder }) => founder.id))
      .toEqual(["ishan-bansal", "nandan-reddy"]);
    expect(findCampusMatches(all, catalog, "ICT Mumbai").map(({ founder }) => founder.id))
      .toEqual(["nidhi-pant", "vaibhav-tidke"]);
    const cloud = rankFounders(catalog, { ...emptyProfile, school: "IITG", sector: "Cloud data protection" })[0];
    expect(cloud.founder.id).toBe("jaspreet-singh-druva");
    expect(cloud.reasons.map(({ kind }) => kind)).toEqual(["shared_school", "sector_fit"]);
  });

  it("lists the sourced YC founders when their campus is entered", () => {
    const all = rankFounders(catalog, emptyProfile);
    const plaksha = findCampusMatches(all, catalog, "Plaksha University, Mohali");
    expect(plaksha.map(({ founder }) => founder.id)).toEqual(["rishi-laddha", "tushar-goyal-waybill"]);
    expect(plaksha.every(({ reasons }) => reasons[0].evidence.affiliationId === "plaksha-mohali")).toBe(true);
    expect(findCampusMatches(all, catalog, "Stanford").map(({ founder }) => founder.id)).toEqual(["arjun-soin"]);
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
    expect(acrossVIT).toHaveLength(30);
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
