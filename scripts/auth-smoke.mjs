import assert from "node:assert/strict";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_FIREBASE_AUTH_EMULATOR_URL = "http://127.0.0.1:9099";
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
  const signIn = page.getByRole("link", { name: "Sign in", exact: true });
  const signOut = page.getByRole("button", { name: "Sign out" });
  const profileName = page.getByLabel("Your name *");

  await page.goto(origin);
  await page.getByRole("button", { name: "Try a sample", exact: true }).click();
  await page.getByRole("link", { name: "Background", exact: true }).click();
  const guestName = await profileName.inputValue();
  assert.ok(guestName);

  await signIn.click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create an account" }).click();
  await signOut.waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
  assert.equal(await profileName.inputValue(), "");
  await profileName.fill("Account workspace");
  await page.getByLabel("Skills", { exact: true }).fill("Python");
  await page.getByRole("button", { name: "Confirm and find matches" }).click();
  await page.getByRole("link", { name: "Background", exact: true }).click();
  await page.reload();
  await signOut.waitFor();
  assert.equal(await profileName.inputValue(), "Account workspace");

  await signOut.click();
  await signIn.waitFor();
  assert.equal(await profileName.inputValue(), guestName);
  await signIn.click();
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
  await signOut.waitFor();
  assert.equal(await profileName.inputValue(), "Account workspace");

  await signOut.click();
  await signIn.click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  const googleEmail = `google-${id}@example.test`;
  const auth = getAuth(initializeApp({ apiKey: "demo-firstreach", projectId: "demo-firstreach" }));
  connectAuthEmulator(auth, process.env.VITE_FIREBASE_AUTH_EMULATOR_URL);
  const token = JSON.stringify({ sub: id, email: googleEmail, email_verified: true });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  assert.equal(user.email, googleEmail);
  assert.equal(user.providerData[0]?.providerId, "google.com");
  console.log("Firebase emulator smoke passed: email registration, sign-in, reset, a simulated Google credential, and workspace isolation.");
} finally {
  await browser?.close();
  await server.close();
}
