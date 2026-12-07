import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startPreview } from "./serve-preview.mjs";

const server = await startPreview(0, () => { throw new Error("Reviewer called an owner handler."); }, { reviewer: true });
const base = "http://127.0.0.1:" + server.address().port;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const videoPath = process.env.FIRSTREACH_DEMO_VIDEO;
const holdFrame = () => videoPath ? new Promise((done) => setTimeout(done, 1400)) : Promise.resolve();
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const recording = videoPath ? { recordVideo: { dir: "test-results/reviewer-video", size: { width: 960, height: 540 } } } : {};
  const context = await browser.newContext({ viewport: { width: 1120, height: 800 }, ...recording });
  const page = await context.newPage();
  const externalRequests = [];
  const unsafeRequests = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    externalRequests.push(url.hostname);
    return route.abort();
  });
  page.on("request", (request) => {
    if (request.method() !== "GET") unsafeRequests.push(request.url());
  });

  const exactSubject = "A quick question about your work";
  const exactMessage = "Hi,\n\nI built a tool that groups recurring application errors. I'd love to hear how your team approaches log management.\n\nThanks,\nAarav";
  await page.goto(base);
  const first = page.locator(".match-card").first();
  await first.getByText("Project fit", { exact: true }).waitFor();
  assert.match(await first.innerText(), /SigNoz/);
  await holdFrame();
  await first.getByRole("link", { name: "View profile" }).click();
  const contact = page.getByRole("region", { name: "Contact evidence" });
  assert.match(await contact.getByRole("link", { name: "Contact source" }).getAttribute("href"), /signoz\.io/);
  await holdFrame();
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByRole("button", { name: "Draft an email", exact: true }).click();
  await page.getByRole("heading", { name: "Review your email" }).waitFor();
  assert.equal(await page.getByRole("form", { name: "Send with Gmail" }).count(), 0);
  assert.equal(await page.getByText("Owner-only inbox test").count(), 0);
  await page.getByLabel("Sample recipient").selectOption("company@example.test");
  await page.getByLabel("Subject").fill(exactSubject);
  await page.getByLabel("Message").fill(exactMessage);
  const draftUrl = page.url();
  await page.reload();
  assert.equal(await page.getByLabel("Subject").inputValue(), exactSubject);
  assert.equal(await page.getByLabel("Message").inputValue(), exactMessage);
  assert.equal(await page.getByLabel("Sample recipient").inputValue(), "company@example.test");
  await holdFrame();
  await page.getByRole("button", { name: "Save test draft" }).click();
  const testDrafts = page.getByRole("region", { name: "Test drafts" });
  await testDrafts.getByRole("button", { name: "Simulate reply", exact: true }).click();
  await testDrafts.getByText("Replied (simulated)", { exact: true }).waitFor();
  await testDrafts.getByText("View draft", { exact: true }).click();
  assert.equal(await testDrafts.locator("pre").textContent(), exactMessage);
  await holdFrame();
  assert.deepEqual(unsafeRequests, []);
  assert.equal(externalRequests.some((host) => /^(?:gmail|identitytoolkit|securetoken|openidconnect)\.googleapis\.com$|accounts\.google\.com$|firebaseapp\.com$/.test(host)), false);
  const video = page.video();
  const workspace = await page.evaluate(() => localStorage.getItem("firstreach:reviewer"));
  if (video) { await context.close(); await video.saveAs(resolve(videoPath)); }
  else await context.close();

  const followup = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await followup.route("**/*", (route) => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await followup.addInitScript((serialized) => {
    if (!localStorage.getItem("firstreach:reviewer") && sessionStorage.getItem("reviewer-tested") !== "yes") {
      localStorage.setItem("firstreach:reviewer", serialized);
      sessionStorage.setItem("reviewer-tested", "yes");
    }
  }, workspace);
  await followup.goto(draftUrl);
  await followup.getByRole("button", { name: "Save test draft" }).click();
  const saved = followup.getByRole("region", { name: "Test drafts" });
  await saved.getByText(exactSubject, { exact: true }).waitFor();
  assert.equal(await saved.locator(".tracker-card").count(), 1);
  const pipeline = followup.getByRole("region", { name: "Outreach pipeline" });
  await pipeline.getByText("Replied (simulated)", { exact: true }).waitFor();
  await pipeline.getByLabel("Follow-up date").fill("2025-01-01");
  await pipeline.getByLabel("Show outreach").selectOption("due");
  assert.equal(await pipeline.locator(".tracker-card").count(), 1);

  await followup.getByRole("link", { name: "Matches", exact: true }).click();
  await followup.getByRole("link", { name: "Find for a role" }).click();
  await followup.getByLabel("Role title").fill("Backend Engineer");
  await followup.getByLabel("Company", { exact: true }).fill("SigNoz");
  await followup.getByLabel("Job posting URL").fill("https://example.com/jobs/backend");
  await followup.getByLabel("Posting excerpt").fill("This synthetic listing uses TypeScript and observability.");
  await followup.getByLabel("Requirements to match").fill("TypeScript, Observability");
  await followup.getByRole("button", { name: "Save opportunity" }).click();
  await followup.getByText("Saved lead", { exact: true }).waitFor();
  await followup.getByText("TypeScript · Skill", { exact: true }).waitFor();
  await followup.getByRole("button", { name: "I checked that this posting is open" }).click();
  await followup.getByText("Reviewed by you", { exact: true }).waitFor();
  const roleFounder = followup.getByRole("region", { name: "People at this company" }).locator(".match-card").first();
  await roleFounder.getByRole("link", { name: "View profile" }).click();
  await followup.getByLabel("Draft purpose").selectOption("role");
  await followup.getByRole("button", { name: "Draft an email", exact: true }).click();
  assert.match(await followup.getByLabel("Message").inputValue(), /Backend Engineer posting/);
  await followup.getByText("This profile has an outreach history.", { exact: false }).waitFor();
  await followup.getByRole("link", { name: "Back to profile", exact: false }).click();
  await followup.getByRole("link", { name: "Back to matches", exact: false }).click();
  await followup.getByRole("button", { name: "Mark closed" }).click();
  await followup.getByText("Closed", { exact: true }).waitFor();

  await followup.getByRole("link", { name: "Matches", exact: true }).click();
  await followup.getByRole("button", { name: "Select people for drafts" }).click();
  await followup.locator(".match-card").nth(1).getByRole("checkbox", { name: /^Select / }).check();
  await followup.getByRole("button", { name: "Prepare selected drafts (1/10)", exact: true }).click();
  await followup.getByText("1 draft ready for review.", { exact: false }).waitFor();
  await followup.locator(".match-card").nth(1).getByRole("checkbox", { name: /^Select / }).check();
  await followup.getByRole("button", { name: "Prepare selected drafts (1/10)", exact: true }).click();
  await followup.getByText("The selected profiles already have introduction drafts.", { exact: false }).waitFor();

  await followup.getByRole("link", { name: "Background", exact: true }).click();
  const sample = join("public", "samples", "firstreach-sample-resume.pdf");
  const sampleResponse = await followup.request.get(base + "/samples/firstreach-sample-resume.pdf");
  assert.deepEqual(await sampleResponse.body(), await readFile(sample));
  await followup.getByLabel("Choose a PDF").setInputFiles(sample);
  const suggested = followup.getByRole("group", { name: "Suggested fields" });
  await suggested.getByRole("checkbox", { name: "Select all fields" }).check();
  await suggested.getByRole("button", { name: "Copy selected fields" }).click();
  assert.equal(await followup.getByLabel("School and campus").inputValue(), "Vellore Institute of Technology, Vellore");
  await followup.getByRole("button", { name: "Find campus matches" }).click();
  await followup.getByRole("heading", { name: "Your campus matches" }).waitFor();
  assert.equal(await followup.getByRole("link", { name: "Campus affiliation source" }).count(), 9);
  assert.equal(await followup.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await followup.getByRole("button", { name: "Reset demo" }).click();
  await followup.getByRole("link", { name: "Tracker", exact: true }).click();
  await followup.getByRole("heading", { name: "No test drafts yet" }).waitFor();
  assert.equal((await followup.request.post(base + "/api/test-send", { data: {} })).status(), 404);

  await followup.getByRole("link", { name: "Matches", exact: true }).click();
  await followup.getByLabel("Role", { exact: true }).selectOption("talent_acquisition");
  const recruiters = followup.locator(".match-card");
  assert.equal(await recruiters.count(), 3);
  await recruiters.filter({ hasText: "Sumit Premi" }).getByRole("link", { name: "View profile" }).click();
  await followup.getByRole("heading", { name: "Sumit Premi" }).waitFor();
  assert.equal(await followup.locator(".fact a").filter({ hasText: "View source" })
    .first().getAttribute("href"), "https://rcm.ac.in/ashwamedha-2026/speakers/sumit-premi/");
  await followup.getByRole("button", { name: "Draft an email", exact: true }).click();
  assert.match(await followup.getByLabel("Message").inputValue(), /^Hi Sumit,/);

  await followup.goto(base + "/opportunities");
  await followup.getByRole("button", { name: "Browse company listings" }).click();
  await followup.getByText("Reviewed snapshot", { exact: false }).waitFor();
  await followup.getByRole("listitem").filter({ hasText: "Software Engineer I, Frontend" })
    .getByRole("button", { name: "Save role", exact: true }).click();
  await followup.getByRole("heading", { name: "Software Engineer I, Frontend", exact: true }).waitFor();

  const blocked = await browser.newPage();
  await blocked.addInitScript(() => { Object.defineProperty(window, "localStorage", { get: () => { throw new Error("Blocked"); } }); });
  await blocked.goto(base);
  await blocked.getByText("Browser storage is blocked.", { exact: false }).waitFor();
  await blocked.locator(".match-card").first().getByRole("link", { name: "View profile" }).waitFor();
  await blocked.close();
  console.log("Reviewer smoke passed: credential-free production build, contact evidence, exact draft, opportunity, tracker, PDF, reset, storage recovery, and zero mail calls.");
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
