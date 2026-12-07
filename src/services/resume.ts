import { profileSchools, splitProfileValues, type Profile } from "../domain/matching";

export type ImportField = keyof Profile;
export type ImportSuggestion = { field: ImportField; label: string; value: string };

export const importLimits = { text: 40000, pdfBytes: 8 * 1024 * 1024, pdfPages: 10 };

export const profileFieldLimits: Record<ImportField, number> = {
  name: 100, school: 500, employer: 500, role: 200, sector: 200,
  skills: 3000, project: 12000, projectTopics: 2000,
};

const fields: [ImportField, string, RegExp][] = [
  ["name", "Your name", /^(?:full )?name\s*:\s*(.+)$/i],
  ["school", "School and campus", /^(?:school|university|college|education|campus)\s*:\s*(.+)$/i],
  ["employer", "Previous employers", /^(?:(?:previous|current) )?(?:employers?|compan(?:y|ies))\s*:\s*(.+)$/i],
  ["role", "Role interest", /^(?:target role|desired role|role interest|position sought)\s*:\s*(.+)$/i],
  ["skills", "Skills", /^(?:technical )?skills\s*:\s*(.+)$/i],
  ["sector", "Sector interest", /^(?:sector|industry(?: interest)?|areas? of interest|interests)\s*:\s*(.+)$/i],
  ["project", "Projects", /^(?:projects?|featured project)\s*:\s*(.+)$/i],
  ["projectTopics", "Project topics", /^(?:project topics|project technologies)\s*:\s*(.+)$/i],
];

type Section = "header" | "education" | "experience" | "projects" | "skills" | "interests" | "other";
const headings: [Section, RegExp][] = [
  ["education", /^(?:education(?:al background)?|academic (?:background|qualifications))$/i],
  ["experience", /^(?:(?:work|professional|relevant|industrial|internship|employment) (?:experience|history)|experience|internships?|employment)$/i],
  ["projects", /^(?:(?:selected|personal|academic|technical|key|relevant|featured) )?projects?$/i],
  ["skills", /^(?:technical skills(?: & tools)?|skills(?: & technologies)?|technologies|tech stack|technical proficiencies)$/i],
  ["interests", /^(?:career interests|areas? of interest|interests|industry interests)$/i],
  ["other", /^(?:summary|(?:career|professional|personal) (?:profile|summary|objective)|objective|contact(?: information)?|awards|achievements|certifications?|hackathons|honou?rs|publications|references|leadership|activities|volunteering|positions of responsibility|(?:achievements|awards|hackathons|certifications?|honou?rs)[, &/]+[\w ,&/]+)$/i],
];

const bullet = /^(?:[•●◦▪‣*–—-]|\d+[.)])\s+/u;
const link = /(?:https?:\/\/|www\.|(?:github|linkedin)\.com\/)/i;
const contact = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|^(?:\+?\d[\d ()-]{8,}\d)$/i;
const date = /\b(?:19|20)\d{2}\b|\b(?:present|current)\b/i;
const jobTitle = /\b(?:intern|engineer|developer|analyst|manager|associate|consultant|designer|researcher|architect|specialist|trainee|officer|lead|coordinator|assistant|technician|director|programmer|president|founder|freelancer)\s*$/i;
const trailingDate = /\s+(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(?:19|20)\d{2}\s*$/i;
const separator = /\s{2,}|\s*[|·]\s*|\s+[-–—]\s+/;
const schoolName = /\b(?:school|college|universit(?:y|é)|institute|academy|polytechnic|iit|nit|bits|vit|iiit|iim)\b/i;

function unique(lines: string[]): string[] {
  const seen = new Set<string>();
  return lines.map((line) => line.trim()).filter((line) => {
    const key = line.toLowerCase();
    if (!line || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseSections(lines: string[]) {
  const sections: Record<Section, string[]> = {
    header: [], education: [], experience: [], projects: [], skills: [], interests: [], other: [],
  };
  let current: Section = "header";
  for (const line of lines) {
    const label = line.replace(/:\s*$/, "").replace(/\s+/g, " ");
    const section = headings.find(([, pattern]) => pattern.test(label))?.[0];
    if (section) current = section;
    else sections[current].push(line);
  }
  return sections;
}

function readSchools(lines: string[]): string[] {
  const entries = lines.filter((line) => line && !bullet.test(line) && !contact.test(line) && !link.test(line))
    .map((line) => {
      const [first, ...details] = line.split(separator);
      return { isCampus: schoolName.test(first), schools: profileSchools([first, ...details.filter((part) => !date.test(part))].join(", ")) };
    }).filter(({ schools }) => schools.length > 0);
  const campuses = entries.filter(({ isCampus }) => isCampus);
  return (campuses.length ? campuses : entries.slice(0, 1)).flatMap(({ schools }) => schools);
}

function readEmployers(lines: string[]): string[] {
  const names: string[] = [];
  const entries = lines.map((line) => line && !bullet.test(line) && !contact.test(line) && !link.test(line)
    ? line.split(separator).map((part) => part.trim()).filter(Boolean) : []);
  const isJobTitle = (part = "") => jobTitle.test(part.replace(trailingDate, ""));
  const company = (part = "") => part && !date.test(part) && !isJobTitle(part) && part.split(/\s+/).length <= 12;
  for (const [index, parts] of entries.entries()) {
    const first = parts[0];
    if (!first) continue;
    const at = /^(.*?)\s+(?:at|@)\s+(.+)$/i.exec(first);
    if (at && isJobTitle(at[1]) && company(at[2])) {
      names.push(at[2]);
    } else if (isJobTitle(first)) {
      if (company(parts[1])) names.push(parts[1]);
      else if (company(entries[index - 1]?.[0])) names.push(entries[index - 1][0]);
      else if (company(entries[index + 1]?.[0])) names.push(entries[index + 1][0]);
    } else if (company(first) && (parts.slice(1).some(isJobTitle) || isJobTitle(entries[index + 1]?.[0]))) {
      names.push(first);
    }
  }
  return names.map((name) => name.replace(/\s+(?:\(?remote\)?|\(?hybrid\)?|\(?on[- ]?site\)?)$/i, ""));
}

function readProjects(lines: string[]) {
  const entries: string[][] = [];
  const topics: string[] = [];
  let current: string[] | undefined;
  let separated = true;
  for (const line of lines) {
    if (!line) {
      separated = true;
      continue;
    }
    const [title, ...metadata] = line.split(/\s*\|\s*/);
    if (!bullet.test(line) && (separated || metadata.length || !current)) {
      if (!title || contact.test(title) || link.test(title)) continue;
      current = [title];
      entries.push(current);
      const subtitle = title.split(/\s+[–—-]\s+/)[1];
      if (subtitle) topics.push(subtitle);
      for (const item of metadata) {
        if (!/^(?:github|live demo|demo|repository|source code|link|website)$/i.test(item) && !link.test(item) && !contact.test(item)) {
          topics.push(...splitProfileValues(item));
        }
      }
    } else if (current && bullet.test(line)) {
      current.push("• " + line.replace(bullet, ""));
    } else if (current && !link.test(line) && !contact.test(line)) {
      current[current.length - 1] += " " + line;
    }
    separated = false;
  }
  return { description: entries.map((entry) => entry.join("\n")).join("\n\n"), topics };
}

export function suggestProfileFields(text: string): ImportSuggestion[] {
  const lines = text.slice(0, importLimits.text).split(/\r?\n/).map((line) => line.trim());
  const sections = parseSections(lines);
  const projects = readProjects(sections.projects);
  const first = sections.header.find(Boolean) ?? "";
  const fromSections: Partial<Profile> = {
    name: !/\b(?:résumé|resume|curriculum|vitae)\b/i.test(first) &&
      /^[\p{L}.'’-]+(?:\s+[\p{L}.'’-]+){1,4}$/u.test(first) ? first : "",
    school: unique(readSchools(sections.education)).join("\n"),
    employer: unique(readEmployers(sections.experience)).join("\n"),
    project: projects.description,
    projectTopics: unique(projects.topics).join(", "),
    skills: unique(sections.skills.flatMap((line) => splitProfileValues(line.replace(bullet, "").replace(/^[^:]{1,60}:\s*/, "")))
      .filter((item) => !contact.test(item) && !link.test(item))).join(", "),
    sector: unique(sections.interests.map((line) => line.replace(bullet, ""))).join(", "),
  };
  return fields.flatMap(([field, label, pattern]): ImportSuggestion[] => {
    const labeled = lines.map((line) => pattern.exec(line)?.[1] ?? "")
      .filter((value) => !contact.test(value) && !link.test(value));
    const explicit = unique(field === "school" ? labeled.flatMap(profileSchools) : labeled);
    const multiline = field === "school" || field === "employer" || field === "project";
    const extracted = fromSections[field];
    const value = field === "skills" && extracted && explicit.length
      ? unique(splitProfileValues([...explicit, extracted].join(", "))).join(", ")
      : explicit.length ? explicit.join(multiline ? "\n" : ", ") : extracted;
    if (!value || contact.test(value)) return [];
    return [{ field, label, value: value.slice(0, profileFieldLimits[field]) }];
  });
}
