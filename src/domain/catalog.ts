export const evidenceKinds = ["product", "india", "role", "affiliation", "hiring"] as const;
export type EvidenceKind = typeof evidenceKinds[number];

export interface Company {
  id: string;
  name: string;
  domain: string;
  url: string;
  sector: string;
}

export interface Founder {
  id: string;
  companyId: string;
  name: string;
  title: string;
}

export interface Evidence {
  id: string;
  subject: "company" | "founder";
  entityId: string;
  kind: EvidenceKind;
  fact: string;
  tags: string[];
  url: string;
  checkedOn: string;
  affiliationKind: "" | "school" | "employer";
  affiliationId: string;
  publishedOn: string;
}

export interface Alias {
  kind: "school" | "employer" | "topic";
  label: string;
  canonical: string;
}

export interface Catalog {
  catalogVersion: string;
  companies: Company[];
  founders: Founder[];
  evidence: Evidence[];
  aliases: Alias[];
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalize(value: string): string {
  return value.normalize("NFKC").toLowerCase().trim().replace(/[\s,]+/g, " ");
}

function isPublicLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.includes(".") &&
      !url.username && !url.password && !/^\d+(?:\.\d+){3}$/.test(url.hostname) &&
      !/\.(?:localhost|local|internal)$/.test(url.hostname);
  } catch {
    return false;
  }
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function requireFields(value: unknown, keys: string[], context: string): Record<string, string> {
  if (!isObject(value) || keys.some((key) => typeof value[key] !== "string" || !value[key])) {
    throw new Error(`Missing or invalid fields in ${context}.`);
  }
  return value as Record<string, string>;
}

function unique(values: string[], context: string) {
  if (new Set(values).size !== values.length) throw new Error(`Duplicate ${context}.`);
}

export function readCatalog(input: unknown): Catalog {
  if (!isObject(input) || typeof input.catalogVersion !== "string" || !input.catalogVersion ||
    !Array.isArray(input.companies) || !Array.isArray(input.founders) ||
    !Array.isArray(input.evidence) || !Array.isArray(input.aliases)) {
    throw new Error("Invalid founder catalog.");
  }

  const catalog = input as unknown as Catalog;
  const companyIds = new Set<string>();
  const founderIds = new Set<string>();
  for (const company of catalog.companies) {
    requireFields(company, ["id", "name", "domain", "url", "sector"], "a company");
    if (!isPublicLink(company.url) || new URL(company.url).hostname.replace(/^www\./, "") !== company.domain) {
      throw new Error(`Invalid site or domain for ${company.id}.`);
    }
    companyIds.add(company.id);
  }
  for (const founder of catalog.founders) {
    requireFields(founder, ["id", "companyId", "name", "title"], "a founder");
    if (!companyIds.has(founder.companyId)) throw new Error(`Unknown company for ${founder.id}.`);
    founderIds.add(founder.id);
  }
  for (const item of catalog.evidence) {
    requireFields(item, ["id", "subject", "entityId", "kind", "fact", "url", "checkedOn"], "an evidence record");
    const validEntity = item.subject === "company" ? companyIds.has(item.entityId)
      : item.subject === "founder" && founderIds.has(item.entityId);
    const requiredSubject = item.kind === "product" || item.kind === "india" || item.kind === "hiring" ? "company" : "founder";
    const validAffiliation = item.kind === "affiliation"
      ? ["school", "employer"].includes(item.affiliationKind) && Boolean(item.affiliationId)
      : item.affiliationKind === "" && item.affiliationId === "";
    if (!validEntity || item.subject !== requiredSubject || !evidenceKinds.includes(item.kind) ||
      !isPublicLink(item.url) || !isDate(item.checkedOn) || !validAffiliation ||
      (item.kind === "hiring" ? !isDate(item.publishedOn) || item.publishedOn > item.checkedOn : item.publishedOn !== "") ||
      !Array.isArray(item.tags) || item.tags.some((tag) => typeof tag !== "string" || !tag.trim())) {
      throw new Error(`Invalid evidence ${item.id}.`);
    }
  }
  for (const alias of catalog.aliases) {
    requireFields(alias, ["kind", "label", "canonical"], "an alias");
    if (!["school", "employer", "topic"].includes(alias.kind)) throw new Error(`Unknown alias kind: ${alias.kind}.`);
  }
  unique(catalog.companies.map((company) => company.id), "company ID");
  unique(catalog.companies.map((company) => company.domain), "company domain");
  unique(catalog.founders.map((founder) => founder.id), "founder ID");
  unique(catalog.evidence.map((item) => item.id), "evidence ID");
  unique(catalog.aliases.map((alias) => `${alias.kind}:${normalize(alias.label)}`), "alias");
  for (const company of catalog.companies) {
    const evidence = catalog.evidence.filter((item) => item.subject === "company" && item.entityId === company.id);
    if (!evidence.some((item) => item.kind === "product") || !evidence.some((item) => item.kind === "india")) {
      throw new Error(`Missing product or India evidence for ${company.id}.`);
    }
  }
  for (const founder of catalog.founders) {
    const role = catalog.evidence.some((item) => item.subject === "founder" && item.entityId === founder.id && item.kind === "role");
    if (!role) throw new Error(`Missing role evidence for ${founder.id}.`);
  }
  return catalog;
}

export function canonicalize(value: string, kind: Alias["kind"], catalog: Catalog): string {
  const normalized = normalize(value);
  return catalog.aliases.find((alias) => alias.kind === kind && normalize(alias.label) === normalized)?.canonical ?? normalized;
}

export function evidenceFor(catalog: Catalog, founder: Founder): Evidence[] {
  return catalog.evidence.filter((item) => item.subject === "founder"
    ? item.entityId === founder.id
    : item.entityId === founder.companyId);
}
