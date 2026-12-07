import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_FIREBASE_AUTH_EMULATOR_URL ??= "http://127.0.0.1:9099";
process.env.VITE_GOOGLE_OAUTH_CLIENT_ID = "";
await fetch(process.env.VITE_FIREBASE_AUTH_EMULATOR_URL).catch(() => {
  throw new Error("Start the Firebase Authentication emulator before running this test.");
});

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
const demoDirectory = process.env.PROOFR_DEMO_FRAMES;
if (demoDirectory) await mkdir(demoDirectory, { recursive: true });
async function captureDemoFrame(page, label) {
  if (demoDirectory) await page.screenshot({ path: join(demoDirectory, label + ".png") });
}
async function openWorkspace(page, base) {
  await page.route("https://d8j0ntlcm91z4.cloudfront.net/**", (route) => route.abort());
  await page.goto(base + "/background");
  await page.getByRole("button", { name: "Create an account", exact: true }).click();
  await page.getByLabel("Email address").fill(`preview-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(`Test-${crypto.randomUUID()}`);
  await page.getByRole("button", { name: "Create an account", exact: true }).click();
  await page.getByRole("heading", { name: "Your background" }).waitFor();
}
function makePdf(lines) {
  const escape = (line) => line.replace(/[\\()]/g, "\\$&");
  const stream = "BT /F1 12 Tf 14 TL 40 740 Td\n" + lines.map((line) => "(" + escape(line) + ") Tj T*").join("\n") + "\nET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf);
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
    return String(offset).padStart(10, "0") + " 00000 n \n";
  });
  const xref = Buffer.byteLength(pdf);
  return Buffer.from(pdf + "xref\n0 6\n0000000000 65535 f \n" + offsets.join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
}

let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  desktop.on("pageerror", (error) => pageErrors.push(error.message));
  await openWorkspace(desktop, base);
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
  const savedName = await desktop.getByLabel("Your name *").inputValue();
  await desktop.getByRole("link", { name: "Try a campus match" }).click();
  await desktop.getByRole("heading", { name: "VIT founder matches" }).waitFor();
  const campusCards = desktop.locator(".match-card");
  assert.equal(await campusCards.count(), 27);
  assert.equal(await campusCards.getByRole("link", { name: /Campus affiliation source/ }).count(), 27);
  assert.match(await campusCards.filter({ hasText: "Akhil Reddy K" }).innerText(), /Farm monitoring/);
  assert.equal(await campusCards.getByText("Sanskriti Dawle", { exact: true }).count(), 0);
  await desktop.getByLabel("Campus", { exact: true }).selectOption("vit-chennai");
  assert.equal(await campusCards.count(), 3);
  const chennaiFounder = campusCards.filter({ hasText: "Anuraag Jain" });
  await chennaiFounder.getByRole("link", { name: "View founder" }).click();
  await desktop.getByRole("heading", { name: "Anuraag Jain", exact: true }).waitFor();
  await desktop.getByRole("link", { name: /Back to matches/ }).click();
  await desktop.getByRole("heading", { name: "VIT founder matches" }).waitFor();

  await desktop.getByRole("link", { name: "Background", exact: true }).click();
  assert.equal(await desktop.getByLabel("Your name *").inputValue(), savedName);
  await desktop.getByLabel("Your name").fill("Local smoke tester");
  await desktop.getByLabel("School and campus").fill("BITS Pilani, Hyderabad Campus");
  await desktop.getByRole("button", { name: "Confirm and find matches" }).click();
  await desktop.getByRole("heading", { name: "Your founder matches" }).waitFor();
  assert.equal(await desktop.getByText("Shared school", { exact: true }).count(), 0);
  await desktop.getByRole("link", { name: "View campus matches" }).click();
  await desktop.getByRole("heading", { name: "Your campus matches" }).waitFor();
  await desktop.getByText("There are no reviewed founders for this campus yet.").waitFor();
  assert.deepEqual(pageErrors, []);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const polishRequests = [];
  mobile.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/polish") polishRequests.push(request.url());
  });
  await mobile.route("**/api/capabilities", (route) => route.fulfill({
    json: { aiPolishConfigured: true, ownerTestConfigured: true },
  }));
  await openWorkspace(mobile, base);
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
  await openWorkspace(intake, base);
  await intake.reload({ waitUntil: "networkidle" });
  const outgoingRequests = [];
  intake.on("request", (request) => {
    if (request.method() === "POST") outgoingRequests.push(request.url());
  });
  await intake.keyboard.press("Tab");
  assert.equal(await intake.locator(":focus").textContent(), "Skip to content");
  await intake.getByRole("heading", { name: "Import résumé text or PDF" }).waitFor();
  const pasted = "Name: Asha Kumar\nSkills: TypeScript\nProject: a sample workflow";
  await intake.getByLabel("Paste résumé text").fill(pasted);
  await intake.getByRole("button", { name: "Suggest profile fields" }).click();
  await intake.getByRole("group", { name: "Suggested fields" }).waitFor();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "");
  await intake.getByRole("checkbox", { name: /Skills.*TypeScript/ }).uncheck();
  await intake.getByRole("button", { name: "Copy selected fields" }).click();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "Asha Kumar");
  assert.equal(await intake.locator(".form-grid").getByLabel("Skills", { exact: true }).inputValue(), "");
  assert.equal(await intake.getByLabel("Paste résumé text").inputValue(), pasted);
  await intake.getByRole("button", { name: "Clear résumé text" }).click();
  assert.equal(await intake.getByLabel("Paste résumé text").inputValue(), "");

  const pdfInput = intake.getByLabel("Choose a PDF");
  await pdfInput.setInputFiles({
    name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-broken", "utf8"),
  });
  await intake.getByText(/This PDF could not be read/).waitFor();
  await pdfInput.setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: makePdf([]) });
  await intake.getByText(/This PDF has no selectable text/).waitFor();

  await pdfInput.setInputFiles({
    name: "sample-resume.pdf", mimeType: "application/pdf", buffer: makePdf([
      "Priya Sen", "Education", "Example Institute, Delhi, GPA: 3.8/4.0", "Work Experience", "Indigo Labs     Remote",
      "Software Engineer Intern Jun 2025 - Aug 2025", "- Developed a service.", "Harbor Software", "Web Developer Intern",
      "Projects", "Clean Air Dashboard | Python, PostgreSQL | GitHub", "- Built a dashboard.",
      "Bus Tracker | TypeScript, MapLibre", "- Reported bus arrivals.", "Achievements", "- Won a demo prize.",
      "Technical Skills", "Languages: Python, TypeScript", "Databases: PostgreSQL, Redis",
    ]),
  });
  await intake.getByRole("group", { name: "Suggested fields" }).waitFor();
  const rawText = await intake.getByLabel("Extracted résumé text").inputValue();
  assert.match(rawText, /Won a demo prize/);
  assert.match(rawText, /GPA: 3\.8\/4\.0/);
  assert.equal(await intake.getByRole("checkbox", { name: /Your name.*Priya Sen/ }).isChecked(), false);
  const projectSuggestion = intake.getByRole("checkbox", { name: /^Projects/ });
  assert.equal(await projectSuggestion.isChecked(), false);
  await projectSuggestion.check();
  await intake.getByRole("button", { name: "Copy selected fields" }).click();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "Asha Kumar");
  assert.equal(await intake.getByLabel("School and campus").inputValue(), "Example Institute, Delhi");
  assert.equal(await intake.getByLabel("Previous employers").inputValue(), "Indigo Labs\nHarbor Software");
  assert.match(await intake.getByLabel("Projects you've built").inputValue(), /Clean Air Dashboard[\s\S]*Bus Tracker/);
  assert.match(await intake.getByLabel("Project topics").inputValue(), /MapLibre/);
  assert.equal(await intake.getByLabel("Skills", { exact: true }).inputValue(), "Python, TypeScript, PostgreSQL, Redis");
  await intake.getByRole("button", { name: "Clear résumé text" }).click();
  const campusResume = "Name: Mira Shah\nSchool: Vellore Institute of Technology, Vellore, CGPA: 8.91/10\nSkills: TypeScript";
  await intake.getByLabel("Paste résumé text").fill(campusResume);
  await intake.getByRole("button", { name: "Suggest profile fields" }).click();
  const suggested = intake.getByRole("group", { name: "Suggested fields" });
  const selectAll = suggested.getByRole("checkbox", { name: "Select all fields" });
  const copy = suggested.getByRole("button", { name: "Copy selected fields" });
  assert.equal(await copy.isDisabled(), true);
  await selectAll.check();
  assert.equal(await suggested.locator('input[type="checkbox"]:not(:checked)').count(), 0);
  await selectAll.uncheck();
  assert.equal(await copy.isDisabled(), true);
  await selectAll.check();
  await copy.click();
  assert.equal(await intake.getByLabel("Your name *").inputValue(), "Mira Shah");
  assert.equal(await intake.getByLabel("School and campus").inputValue(), "Vellore Institute of Technology, Vellore");
  assert.equal(await intake.getByLabel("Skills", { exact: true }).inputValue(), "TypeScript");
  await intake.getByRole("button", { name: "Find campus matches" }).click();
  await intake.getByRole("heading", { name: "Your campus matches" }).waitFor();
  assert.equal(await intake.getByRole("link", { name: "Campus affiliation source" }).count(), 6);
  assert.equal(await intake.locator(".match-card").getByText("VIT Vellore", { exact: true }).count(), 6);
  await intake.getByRole("link", { name: "Back to background" }).click();
  await intake.getByLabel("School and campus").fill("NITK Surathkal\nIIM Bangalore\nNIFT Kolkata");
  await intake.getByRole("button", { name: "Find campus matches" }).click();
  const expandedCampusCards = intake.locator(".match-card");
  await expandedCampusCards.getByText("Sahil Barua", { exact: true }).waitFor();
  assert.equal(await expandedCampusCards.count(), 6);
  assert.match(await expandedCampusCards.filter({ hasText: "Sabyasachi Mukherjee" }).innerText(), /Fashion and design/);
  assert.match(await expandedCampusCards.filter({ hasText: "Abhinav Lal" }).innerText(), /Digital healthcare/);
  await intake.getByLabel("Campus", { exact: true }).selectOption("iim-bangalore");
  assert.equal(await expandedCampusCards.count(), 3);
  assert.equal(await expandedCampusCards.filter({ hasText: "Sahil Barua" }).getByRole("link", { name: "Campus affiliation source" }).getAttribute("href"),
    "https://www.iimb.ac.in/iimb-alumnus-et-startup-awards-2019");
  assert.deepEqual(outgoingRequests, []);
  if (process.env.PROOFR_SCREENSHOT) {
    await desktop.goto(base, { waitUntil: "networkidle" });
    await desktop.screenshot({ path: process.env.PROOFR_SCREENSHOT, fullPage: true });
  }
  console.log("Browser smoke passed: matching, sources, exact capture, refresh, dedupe, simulation, mobile, keyboard and résumé intake.");
} finally {
  await browser?.close();
  await server.close();
}
