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
});
