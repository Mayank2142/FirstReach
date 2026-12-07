import { canonicalize, evidenceFor, type Catalog, type Company, type Evidence, type Founder } from "./catalog.ts";

export interface Profile {
  name: string;
  school: string;
  employer: string;
  project: string;
  projectTopics: string;
  skills: string;
  role: string;
  sector: string;
}

export const emptyProfile: Profile = {
  name: "", school: "", employer: "", project: "", projectTopics: "", skills: "", role: "", sector: "",
};

export const samples: Record<"engineering" | "campus", Profile> = {
  engineering: {
    ...emptyProfile, name: "Aarav Rao", project: "a service that groups application errors and highlights recurring failures",
    projectTopics: "Log analysis, Observability", skills: "TypeScript, Python", role: "Backend engineering", sector: "Developer tools",
  },
  campus: {
    ...emptyProfile, name: "Mira Shah", school: "BITS Pilani, Goa Campus",
    project: "an accessible study app that reads revision cards aloud", projectTopics: "Accessibility",
    skills: "JavaScript, Design", role: "Software engineering", sector: "Assistive technology",
  },
};

export type ReasonKind = "shared_school" | "shared_employer" | "project_fit" | "skill_fit" |
  "sector_fit" | "role_fit" | "role_proximity" | "hiring_signal" | "company_context";

export interface Reason {
  kind: ReasonKind;
  label: string;
  description: string;
  field: keyof Profile | null;
  evidence: Evidence;
  points: number;
  profileValue?: string;
}

export interface Match {
  founder: Founder;
  company: Company;
  reasons: Reason[];
  score: number;
  product: Evidence;
  evidence: Evidence[];
}

export function splitProfileValues(value: string): string[] {
  return value.split(/[;,\n](?![^()]*\))/).map((part) => part.trim()).filter(Boolean);
}

export function profileAffiliations(value: string): string[] {
  return value.split(/[;\n]+/).map((part) => part.trim()).filter(Boolean);
}

const schoolGradeSuffix = /(?:^|[\s,|·–—-]+)\(?\s*(?:CGPA|GPA|SGPA|cumulative GPA)\s*[:=]?\s*\d+(?:\.\d+)?(?:\s*(?:\/|out of)\s*\d+(?:\.\d+)?)?\s*\)?$/i;

export function profileSchools(value: string): string[] {
  return profileAffiliations(value).map((school) => school.replace(schoolGradeSuffix, "").trim()).filter(Boolean);
}

function topics(input: string, catalog: Catalog): Set<string> {
  const terms = splitProfileValues(input).flatMap((value) => [value, value.replace(/\s+\([^()]+\)$/, "")]);
  return new Set(terms.map((value) => canonicalize(value, "topic", catalog)).filter(Boolean));
}

function overlaps(item: Evidence, possible: Set<string>, catalog: Catalog): boolean {
  return item.tags.some((tag) => possible.has(canonicalize(tag, "topic", catalog)));
}

export const contextReason = (product: Evidence): Reason => ({
  kind: "company_context", label: "Company context", description: product.fact,
  field: null, evidence: product, points: 0,
});

const vitCampusNames: Readonly<Record<string, string>> = {
  "vit-vellore": "VIT Vellore",
  "vit-chennai": "VIT Chennai",
  "vit-ap": "VIT-AP",
  "vit-bhopal": "VIT Bhopal",
  vit: "VIT · campus unspecified",
};

function isVitAffiliation(item: Evidence): boolean {
  return item.kind === "affiliation" && item.affiliationKind === "school" &&
    Object.hasOwn(vitCampusNames, item.affiliationId);
}

export function findCampusMatches(matches: Match[], catalog: Catalog, school: string): Match[] {
  const schools = new Set(profileSchools(school).map((value) => canonicalize(value, "school", catalog)));
  if (!schools.size) schools.add("vit");

  return matches.flatMap((match) => {
    const exactSchools = match.evidence.filter((item) => item.kind === "affiliation" && item.affiliationKind === "school" &&
      schools.has(item.affiliationId));
    const relatedSchools = schools.has("vit")
      ? match.evidence.filter((item) => isVitAffiliation(item) && !schools.has(item.affiliationId)) : [];
    const campusEvidence = [...exactSchools, ...relatedSchools];
    if (!campusEvidence.length) return [];
    const reasons = campusEvidence.map((evidence): Reason => {
      const id = evidence.affiliationId;
      const label = vitCampusNames[id] ?? catalog.aliases.find((alias) => alias.kind === "school" && alias.canonical === id)?.label ?? id;
      return { kind: "shared_school", label, description: evidence.fact, field: null, evidence, points: 0 };
    });
    const matchedEvidence = new Set(campusEvidence.map((item) => item.id));
    return [{ ...match, reasons: [...reasons, ...match.reasons.filter((item) => !matchedEvidence.has(item.evidence.id))] }];
  });
}

export function rankFounders(catalog: Catalog, profile: Profile, today = new Date()): Match[] {
  const projects = profile.project.trim() ? topics(profile.projectTopics, catalog) : new Set<string>();
  const skills = topics(profile.skills, catalog);
  const sector = topics(profile.sector, catalog);
  const role = topics(profile.role, catalog);
  const affiliations = {
    school: new Map(profileSchools(profile.school).map((value) => [canonicalize(value, "school", catalog), value])),
    employer: new Map(profileAffiliations(profile.employer).map((value) => [canonicalize(value, "employer", catalog), value])),
  };
  const millisPerDay = 86_400_000;
  const companies = new Map(catalog.companies.map((company) => [company.id, company]));

  return catalog.founders.map((founder): Match => {
    const company = companies.get(founder.companyId)!;
    const evidence = evidenceFor(catalog, founder);
    const product = evidence.find((item) => item.kind === "product")!;
    const roleFact = evidence.find((item) => item.kind === "role")!;
    const reasons: Reason[] = [];
    const exactAffiliation = evidence.find((item) => item.kind === "affiliation" && item.affiliationKind &&
      affiliations[item.affiliationKind].has(item.affiliationId));
    const relatedVitSchool = !exactAffiliation && affiliations.school.has("vit") ? evidence.find(isVitAffiliation) : undefined;
    const shared = exactAffiliation ?? relatedVitSchool;
    if (shared?.affiliationKind) {
      const field = shared.affiliationKind;
      reasons.push({
        kind: field === "school" ? "shared_school" : "shared_employer",
        label: relatedVitSchool ? "VIT connection" : field === "school" ? "Shared school" : "Shared employer",
        description: shared.fact, field, evidence: shared, points: 35,
        profileValue: affiliations[field].get(shared.affiliationId) ?? affiliations.school.get("vit"),
      });
    }
    if (overlaps(product, projects, catalog)) {
      reasons.push({ kind: "project_fit", label: "Project fit", description: product.fact,
        field: "project", evidence: product, points: 35 });
    } else if (overlaps(product, skills, catalog)) {
      reasons.push({ kind: "skill_fit", label: "Skill fit", description: product.fact,
        field: "skills", evidence: product, points: 20 });
    }
    if (overlaps(product, sector, catalog)) {
      reasons.push({ kind: "sector_fit", label: "Sector fit", description: product.fact,
        field: "sector", evidence: product, points: 10 });
    }
    if (overlaps(product, role, catalog)) {
      reasons.push({ kind: "role_fit", label: "Role fit", description: product.fact,
        field: "role", evidence: product, points: 10 });
    }
    const hiring = evidence.find((item) => {
      if (item.kind !== "hiring" || !overlaps(item, role, catalog)) return false;
      const age = (today.getTime() - Date.parse(item.publishedOn)) / millisPerDay;
      return age >= 0 && age <= 60;
    });
    if (hiring) {
      reasons.push({ kind: "hiring_signal", label: "Recent role listing", description: hiring.fact,
        field: "role", evidence: hiring, points: 10 });
    } else if (overlaps(roleFact, role, catalog)) {
      reasons.push({ kind: "role_proximity", label: "Related founder role", description: roleFact.fact,
        field: "role", evidence: roleFact, points: 5 });
    }
    reasons.sort((a, b) => b.points - a.points);
    return { founder, company, product, reasons, evidence, score: reasons.reduce((sum, reason) => sum + reason.points, 0) };
  }).sort((a, b) => b.score - a.score || a.founder.id.localeCompare(b.founder.id));
}
