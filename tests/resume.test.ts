import { describe, expect, it } from "vitest";
import { suggestProfileFields } from "../src/services/resume";

describe("local résumé intake", () => {
  it("suggests editable profile facts from labeled and conventional résumé text", () => {
    const results = suggestProfileFields([
      "Mira Shah", "contact@example.invalid", "Education", "BITS Pilani, Goa Campus",
      "Technical Skills: TypeScript, accessibility", "Project: an accessible study app",
      "Project topics: Accessibility", "Target role: Software engineering",
    ].join("\n"));
    expect(Object.fromEntries(results.map(({ field, value }) => [field, value]))).toEqual({
      name: "Mira Shah", school: "BITS Pilani, Goa Campus", skills: "TypeScript, accessibility",
      project: "an accessible study app", projectTopics: "Accessibility", role: "Software engineering",
    });
  });

  it("avoids copying contact details or making up unrecognized entries", () => {
    expect(suggestProfileFields("Resume\nName: private@example.invalid\nSkills\nExperience")).toEqual([]);
  });

  it.each([
    "Education\nVellore Institute of Technology, Vellore, CGPA: 8.91/10",
    "School: Vellore Institute of Technology, Vellore (CGPA 8.91 out of 10)",
    "Education\nVellore Institute of Technology | Vellore | GPA: 8.91/10 | 2022–2026",
  ])("keeps the campus when the education line includes a grade", (text) => {
    expect(suggestProfileFields(text).find(({ field }) => field === "school")?.value)
      .toBe("Vellore Institute of Technology, Vellore");
  });

  it("skips standalone grades when the school is listed by its short name", () => {
    expect(suggestProfileFields("Education\nCGPA: 8.91/10\nPlaksha")).toEqual([
      { field: "school", label: "School and campus", value: "Plaksha" },
    ]);
  });
});

describe("section-based résumé intake", () => {
  it("reads multiple employers and projects, joins wrapped descriptions, and collects every skill group", () => {
    const source = [
      "Riya Mehta", "private@example.invalid", "EDUCATION", "Example University     Pune, Maharashtra",
      "B.Tech in Computer Science   2022 – 2026",
      "WORK EXPERIENCE", "Indigo Labs    Remote", "Software Engineer Intern    Jun 2025 – Aug 2025",
      "– Maintained an API.", "Web Developer Intern | Harbor Software | 2025", "– Built interfaces.",
      "PROJECTS", "City Routes – Transit Planner | TypeScript, PostgreSQL | GitHub",
      "– Built a live route planner", "with a fallback routing service.",
      "Equipment Monitor | Python, MQTT | Live Demo", "– Tracked equipment outages.",
      "ACHIEVEMENTS, HACKATHONS & CERTIFICATIONS", "• Won a local competition.",
      "TECHNICAL SKILLS", "Languages: TypeScript, Python", "Data: PostgreSQL (Joins, Schema Design), Redis",
      "Testing: Playwright, pytest", "Career interests", "Developer tools",
    ].join("\n");
    const fields = Object.fromEntries(suggestProfileFields(source).map(({ field, value }) => [field, value]));
    expect(fields).toEqual({
      name: "Riya Mehta",
      school: "Example University, Pune, Maharashtra",
      employer: "Indigo Labs\nHarbor Software",
      project: "City Routes – Transit Planner\n• Built a live route planner with a fallback routing service.\n\nEquipment Monitor\n• Tracked equipment outages.",
      projectTopics: "Transit Planner, TypeScript, PostgreSQL, Python, MQTT",
      skills: "TypeScript, Python, PostgreSQL (Joins, Schema Design), Redis, Playwright, pytest",
      sector: "Developer tools",
    });
  });
});
