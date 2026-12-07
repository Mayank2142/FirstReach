import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_FIREBASE_AUTH_EMULATOR_URL ??= "http://127.0.0.1:9099";
process.env.VITE_GOOGLE_OAUTH_CLIENT_ID = "gmail-test.apps.googleusercontent.com";
await fetch(process.env.VITE_FIREBASE_AUTH_EMULATOR_URL).catch(() => {
  throw new Error("Start the Firebase Authentication emulator before running this test.");
});

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const id = crypto.randomUUID().slice(0, 8);
  const email = `student-${id}@example.test`;
  const password = `Password-${id}!`;
  const signIn = page.getByRole("heading", { name: "Sign in", exact: true });
  const signOut = page.getByRole("button", { name: "Sign out" });
  const profileName = page.getByLabel("Your name *");
  let authorizedEmail = "different-account@example.test";
  let sendStatus = 200;
  const sent = [];
  const cors = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization, Content-Type" };
  await page.route("https://d8j0ntlcm91z4.cloudfront.net/**", (route) => route.abort());
  await page.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.google = { accounts: { oauth2: {
      initTokenClient: (config) => ({ requestAccessToken: () => {
        if (config.login_hint !== ${JSON.stringify(email)} || !config.scope.includes("/auth/gmail.send")) {
          config.callback({ error: "invalid_configuration" });
        } else config.callback({ access_token: "mock-gmail-token" });
      } }), hasGrantedAllScopes: () => true
    } } };`,
  }));
  await page.route("https://openidconnect.googleapis.com/v1/userinfo", (route) => route.fulfill({
    headers: cors, json: { email: authorizedEmail, email_verified: true },
  }));
  await page.route("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", (route) => {
    assert.equal(route.request().headers().authorization, "Bearer mock-gmail-token");
    sent.push(Buffer.from(route.request().postDataJSON().raw, "base64url").toString("utf8"));
    return route.fulfill({ headers: cors, status: sendStatus, json: { id: `gmail-${sent.length}` } });
  });

  async function checkSignedOut() {
    await signIn.waitFor();
    await page.waitForURL("**/login");
    assert.equal(await page.getByRole("navigation", { name: "Main navigation" }).count(), 0);
    assert.equal(await profileName.count(), 0);
    assert.equal(await page.getByText("Continue as guest", { exact: true }).count(), 0);
  }

  const catalogRequests = [];
  const recordCatalogRequest = (request) => {
    if (new URL(request.url()).pathname === "/catalog/v1.json") catalogRequests.push(request.url());
  };
  page.on("request", recordCatalogRequest);
  for (const path of ["/matches", "/tracker", "/drafts/example", "/background"]) {
    await page.goto(origin + path);
    await checkSignedOut();
  }
  await page.goto(origin);
  await page.getByRole("heading", { name: /A first hello/ }).waitFor();
  assert.equal(await profileName.count(), 0);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await checkSignedOut();
  assert.deepEqual(catalogRequests, []);
  page.off("request", recordCatalogRequest);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create an account" }).click();
  await signOut.waitFor();
  await page.waitForURL(origin + "/background");
  assert.equal(await profileName.inputValue(), "");
  await profileName.fill("Account workspace");
  await page.getByLabel("Skills", { exact: true }).fill("Python");
  await page.getByRole("button", { name: "Confirm and find matches" }).click();
  await page.getByRole("link", { name: "Background", exact: true }).click();
  await page.reload();
  await signOut.waitFor();
  assert.equal(await profileName.inputValue(), "Account workspace");

  await page.getByRole("link", { name: "Matches", exact: true }).click();
  await page.getByRole("link", { name: "View profile" }).first().click();
  await page.getByRole("button", { name: "Draft an email" }).click();
  const draftUrl = page.url();
  const gmail = page.getByRole("form", { name: "Send with Gmail" });
  const selfButton = gmail.getByRole("button", { name: "Send to my inbox" });
  await page.getByLabel("Subject").fill("Résumé — FirstReach");
  await page.getByLabel("Message").fill("Hi,\n\nThis is a test draft. धन्यवाद");
  await selfButton.click();
  await gmail.getByRole("alert").getByText(`Choose ${email}`, { exact: false }).waitFor();
  assert.equal(sent.length, 0);

  authorizedEmail = email;
  await selfButton.click();
  await gmail.getByText(`Sent through Gmail to ${email}.`, { exact: false }).waitFor();
  assert.equal(await selfButton.isDisabled(), true);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].includes(`From: ${email}\r\nTo: ${email}\r\n`));
  assert.ok(sent[0].includes(`Subject: =?UTF-8?B?${Buffer.from("Résumé — FirstReach").toString("base64")}?=`));
  assert.equal(Buffer.from(sent[0].split("\r\n\r\n")[1], "base64").toString("utf8"), "Hi,\r\n\r\nThis is a test draft. धन्यवाद");

  await gmail.getByLabel("Send to").selectOption("founder");
  const founderEmail = gmail.getByLabel("Recipient email address");
  await founderEmail.fill("founder@example.test");
  const founderButton = gmail.getByRole("button", { name: "Send to contact" });
  const recipientConfirmation = gmail.getByRole("checkbox", { name: "I confirmed this recipient address" });
  assert.equal(await founderButton.isDisabled(), true);
  await recipientConfirmation.check();
  await founderButton.click();
  await gmail.getByText("Sent through Gmail to founder@example.test.", { exact: false }).waitFor();
  assert.equal(await founderButton.isDisabled(), true);
  assert.ok(sent[1].includes(`From: ${email}\r\nTo: founder@example.test\r\n`));

  await founderEmail.fill("second-founder@example.test");
  assert.equal(await recipientConfirmation.isChecked(), false);
  await recipientConfirmation.check();
  sendStatus = 503;
  await founderButton.click();
  await gmail.getByText("Gmail may have sent this email.", { exact: false }).waitFor();
  assert.equal(await founderButton.isDisabled(), true);
  assert.equal(sent.length, 3);
  await page.getByRole("link", { name: "Tracker", exact: true }).click();
  const gmailHistory = page.getByRole("region", { name: "Gmail sends" });
  assert.equal(await gmailHistory.getByText("Sent through Gmail", { exact: true }).count(), 2);
  await gmailHistory.getByText("Check Gmail Sent").waitFor();
  const sentSnapshot = gmailHistory.locator(".tracker-card")
    .filter({ has: page.getByText("Sent through Gmail", { exact: true }) }).first().locator("details");
  const sentSummary = sentSnapshot.getByText("View sent draft", { exact: true });
  const sentBody = sentSnapshot.locator("pre");
  assert.equal(await sentSummary.evaluate((element) => getComputedStyle(element).listStyleType), "none");
  await sentBody.waitFor({ state: "hidden" });
  await sentSummary.click();
  await sentBody.waitFor({ state: "visible" });
  assert.match(await sentBody.textContent(), /This is a test draft\./);
  await sentSummary.press("Enter");
  await sentBody.waitFor({ state: "hidden" });
  await page.goto(draftUrl);
  await gmail.getByText(`Sent through Gmail to ${email}.`, { exact: false }).waitFor();
  assert.equal(await selfButton.isDisabled(), true);

  await page.goto(origin + "/founders/shubham-palriwala");
  await page.getByRole("heading", { name: "Shubham Palriwala", exact: true }).waitFor();
  const privateRows = await readFile(new URL("../data/private/founder-work-contacts.json", import.meta.url), "utf8")
    .then(JSON.parse, (error) => {
      if (error.code !== "ENOENT") throw error;
      return [];
    });
  const reviewed = privateRows.find((row) => row.founderId === "shubham-palriwala");
  const contactSection = page.getByRole("region", { name: "Contact evidence" });
  assert.equal((await page.request.get(origin + "/api/contact-email/reviewed-shubham-palriwala")).status(), 401);
  if (reviewed) {
    const address = contactSection.getByText(reviewed.email, { exact: true });
    assert.equal(await address.count(), 0);
    await contactSection.getByRole("button", { name: "Show founder email" }).click();
    await address.waitFor({ state: "visible" });
    await contactSection.getByRole("button", { name: "Hide founder email" }).click();
    await address.waitFor({ state: "hidden" });
    assert.equal(sent.length, 3);
  }
  await page.getByRole("button", { name: "Draft an email" }).click();
  const { contacts } = await fetch(origin + "/catalog/v1.json").then((response) => response.json());
  const reviewedRoute = contacts.find((route) => route.founderId === "shubham-palriwala");
  const contactFile = page.getByLabel("Load reviewed email from file");
  const fixtureEmail = "firstreach-smoke-test@agnost.ai";
  await contactFile.setInputFiles({
    name: "reviewed-contacts.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{ ...reviewedRoute, email: fixtureEmail }])),
  });
  await founderEmail.waitFor();
  assert.equal(await founderEmail.inputValue(), fixtureEmail);
  assert.equal(await recipientConfirmation.isChecked(), false);
  assert.equal(await founderButton.isDisabled(), true);
  assert.equal(sent.length, 3);
  await page.getByLabel("Contact route").selectOption("");
  await selfButton.waitFor();
  assert.equal(await founderEmail.count(), 0);

  await signOut.click();
  await checkSignedOut();
  await page.goBack();
  await checkSignedOut();
  await page.goto(draftUrl);
  await checkSignedOut();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("alert").getByText(/Check your email and password/).waitFor();
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByRole("button", { name: "Send reset email" }).click();
  await page.getByRole("status").getByText(/receive a password reset link/).waitFor();

  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(draftUrl);
  await page.getByRole("heading", { name: "Review your email" }).waitFor();
  await gmail.getByText(`Sent through Gmail to ${email}.`, { exact: false }).waitFor();
  await page.getByRole("link", { name: "Background", exact: true }).click();
  assert.equal(await profileName.inputValue(), "Account workspace");

  await signOut.click();
  await checkSignedOut();
  await page.goto(draftUrl);
  await checkSignedOut();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email address").fill(`second-${email}`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("heading", { name: "Draft not found" }).waitFor();
  await signOut.click();
  await checkSignedOut();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  const googleEmail = `google-${id}@example.test`;
  const auth = getAuth(initializeApp({ apiKey: "demo-firstreach", projectId: "demo-firstreach" }));
  connectAuthEmulator(auth, process.env.VITE_FIREBASE_AUTH_EMULATOR_URL);
  const token = JSON.stringify({ sub: id, email: googleEmail, email_verified: true });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  assert.equal(user.email, googleEmail);
  assert.equal(user.providerData[0]?.providerId, "google.com");
  console.log("Firebase emulator smoke passed: sign-in gate, direct routes, registration, password reset, sign-out, workspace isolation, and mocked Gmail sending.");
} finally {
  await browser?.close();
  await server.close();
}
