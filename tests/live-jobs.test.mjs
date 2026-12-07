import { describe, expect, it } from "vitest";
import { readAshbyBoard } from "../scripts/live-jobs.mjs";

describe("Ashby job imports", () => {
  it("only keeps published India roles from the selected company board", () => {
    const job = {
      title: "Software Engineer", location: "San Francisco", secondaryLocations: [{ location: "Bengaluru, India" }],
      isListed: true, jobUrl: "https://jobs.ashbyhq.com/aiprise/4994f7fc-b974-420f-9823-32d6c493f5c2?utm_source=test",
    };
    expect(readAshbyBoard("aiprise", { jobs: [
      job, job, { ...job, isListed: false }, { ...job, secondaryLocations: [] },
      { ...job, jobUrl: "https://example.test/aiprise/4994f7fc-b974-420f-9823-32d6c493f5c2" },
      { ...job, jobUrl: "invalid" },
    ] })).toEqual([{
      id: "aiprise-4994f7fc-b974-420f-9823-32d6c493f5c2", companyId: "aiprise",
      title: "Software Engineer", location: "Bengaluru, India",
      url: "https://jobs.ashbyhq.com/aiprise/4994f7fc-b974-420f-9823-32d6c493f5c2",
    }]);
  });
});
