import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { startPreview } from "./serve-preview.mjs";

const server = await startPreview(0);
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;
const demoDirectory = process.env.PROOFR_DEMO_FRAMES;
if (demoDirectory) await mkdir(demoDirectory, { recursive: true });
async function captureDemoFrame(page, label) {
  if (demoDirectory) await page.screenshot({ path: join(demoDirectory, label + ".png") });
}
let browser;
try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  desktop.on("pageerror", (error) => pageErrors.push(error.message));
  await desktop.goto(base, { waitUntil: "networkidle" });
  assert.match(await desktop.title(), /^FirstReach/);
  await desktop.getByRole("link", { name: "FirstReach home" }).waitFor();
  await captureDemoFrame(desktop, "01-background");
  await desktop.getByRole("button", { name: "Try a sample", exact: true }).click();

  const firstMatch = desktop.locator(".match-card").first();
  await firstMatch.getByText("Project fit", { exact: true }).waitFor();
  assert.match(await firstMatch.innerText(), /SigNoz/);
  await captureDemoFrame(desktop, "02-match");
  await firstMatch.getByRole("link", { name: "View founder" }).click();
  await desktop.getByRole("heading", { name: "Why this match" }).waitFor();
  const source = await desktop.getByRole("link", { name: "Company source" }).getAttribute("href");
  assert.equal(source, "https://signoz.io/docs/logs-management/overview/");
  await captureDemoFrame(desktop, "03-evidence");

  await desktop.getByRole("button", { name: "Draft an email" }).click();
  const exactBody = "Hi,\n\nI built a tool to find recurring application errors. I saw that SigNoz works on a similar problem for logs.\n\nCould I ask how your team decides which errors deserve attention?\n\nThanks,\nAarav";
  const exactSubject = "Question about building reliable log pipelines";
  await desktop.getByLabel("Subject").fill(exactSubject);
  await desktop.getByLabel("Message").fill(exactBody);
  const draftUrl = desktop.url();
  await desktop.reload({ waitUntil: "networkidle" });
  assert.equal(await desktop.getByLabel("Subject").inputValue(), exactSubject);
  assert.equal(await desktop.getByLabel("Message").inputValue(), exactBody);
  assert.equal(await desktop.getByRole("button", { name: "Suggest an opening", exact: true }).count(), 0);
  await captureDemoFrame(desktop, "04-edit");
  await desktop.getByRole("button", { name: "Save test draft" }).click();
  const tracker = desktop.getByRole("region", { name: "Test drafts" });
  await tracker.getByText("Test draft saved", { exact: true }).waitFor();
  await tracker.getByText("View draft", { exact: true }).click();
  assert.equal(await tracker.locator("pre").textContent(), exactBody);

  await desktop.goto(draftUrl);
  await desktop.getByRole("button", { name: "Save test draft" }).click();
  await tracker.getByText("Test draft saved", { exact: true }).waitFor();
  assert.equal(await tracker.locator(".tracker-card").count(), 1);
  await tracker.getByRole("button", { name: "Simulate reply" }).click();
  await desktop.reload({ waitUntil: "networkidle" });
  await tracker.getByText("Replied (simulated)", { exact: true }).waitFor();
  assert.equal(await tracker.getByText("Test draft saved", { exact: true }).count(), 1);
  assert.equal(await desktop.getByRole("region", { name: "Owner inbox tests" }).count(), 0);
  await captureDemoFrame(desktop, "05-tracker");

  await desktop.getByRole("link", { name: "Background", exact: true }).click();
  await desktop.getByRole("button", { name: "Try a campus match" }).click();
  await firstMatch.getByText("Shared school", { exact: true }).waitFor();
  assert.match(await firstMatch.innerText(), /Sanskriti Dawle/);

  await desktop.getByRole("link", { name: "Background", exact: true }).click();
  await desktop.getByLabel("Your name").fill("Local smoke tester");
  await desktop.getByLabel("School and campus").fill("BITS Pilani, Hyderabad Campus");
  await desktop.getByRole("button", { name: "Confirm and find matches" }).click();
  await desktop.getByRole("heading", { name: "Your founder matches" }).waitFor();
  assert.equal(await desktop.getByText("Shared school", { exact: true }).count(), 0);
  assert.deepEqual(pageErrors, []);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const polishRequests = [];
  mobile.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/polish") polishRequests.push(request.url());
  });
  await mobile.route("**/api/capabilities", (route) => route.fulfill({
    json: { aiPolishConfigured: true, ownerTestConfigured: true },
  }));
  await mobile.goto(base, { waitUntil: "networkidle" });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await mobile.getByRole("button", { name: "Try a sample", exact: true }).click();
  await mobile.locator(".match-card").first().getByRole("link", { name: "View founder" }).click();
  await mobile.getByRole("button", { name: "Draft an email" }).click();
  await mobile.getByRole("heading", { name: "Review your email" }).waitFor();
  await mobile.getByText("Owner-only inbox test", { exact: true }).waitFor();
  assert.equal(await mobile.getByRole("button", { name: "Suggest an opening", exact: true }).count(), 0);
  assert.deepEqual(polishRequests, []);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  const intake = await browser.newPage({ viewport: { width: 1024, height: 860 } });
  const outgoingRequests = [];
  intake.on("request", (request) => {
    if (request.method() === "POST") outgoingRequests.push(request.url());
  });
  await intake.goto(base, { waitUntil: "networkidle" });
  await intake.keyboard.press("Tab");
  assert.equal(await intake.locator(":focus").textContent(), "Skip to content");
  await intake.getByText("Import résumé text or PDF", { exact: true }).click();
  await intake.getByLabel("Paste résumé text").fill("Name: Asha Kumar\nSkills: TypeScript\nProject: a sample workflow");
  await intake.getByRole("button", { name: "Suggest profile fields" }).click();
  await intake.getByRole("group", { name: "Suggested fields" }).waitFor();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "");
  await intake.getByRole("checkbox", { name: "Skills · TypeScript", exact: true }).uncheck();
  await intake.getByRole("button", { name: "Copy selected fields" }).click();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "Asha Kumar");
  assert.equal(await intake.locator(".form-grid").getByLabel("Skills", { exact: true }).inputValue(), "");
  assert.equal(await intake.getByLabel("Paste résumé text").inputValue(), "");
  await intake.getByLabel("Choose a PDF").setInputFiles({
    name: "missing-parser.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-fixture", "utf8"),
  });
  await intake.getByText(/PDF import is unavailable|This PDF could not be read/).waitFor();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "Asha Kumar");
  assert.deepEqual(outgoingRequests, []);

  const pdfIntake = await browser.newPage();
  // Exercise the file-selection and suggestion flow with a controlled parser module.
  await pdfIntake.route("**/pdfjs/build/pdf.mjs", (route) => route.fulfill({
    contentType: "text/javascript",
    body: "export const GlobalWorkerOptions = {}; export const getDocument = () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items: [{str:'Name: Priya Sen', hasEOL:true}, {str:'Skills: Python', hasEOL:true}] }) }) }), destroy: async () => {} });",
  }));
  await pdfIntake.goto(base, { waitUntil: "networkidle" });
  await pdfIntake.getByText("Import résumé text or PDF", { exact: true }).click();
  await pdfIntake.getByLabel("Choose a PDF").setInputFiles({
    name: "controlled.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-fixture", "utf8"),
  });
  await pdfIntake.getByRole("group", { name: "Suggested fields" }).waitFor();
  await pdfIntake.getByRole("button", { name: "Copy selected fields" }).click();
  assert.equal(await pdfIntake.getByLabel("Your name *").inputValue(), "Priya Sen");
  if (process.env.PROOFR_SCREENSHOT) {
    await desktop.goto(base, { waitUntil: "networkidle" });
    await desktop.screenshot({ path: process.env.PROOFR_SCREENSHOT, fullPage: true });
  }
  console.log("Browser smoke passed: matching, sources, exact capture, refresh, dedupe, simulation, mobile, keyboard and résumé intake.");
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
