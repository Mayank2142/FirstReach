import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { readCatalog } from "../src/domain/catalog.ts";
import { handleRequest } from "../worker/api.ts";
import { startPreview } from "./serve-preview.mjs";
import { smtpTransport } from "./smtp-transport.mjs";

const secret = "local-fixture-owner-secret-123";
const knownOwner = "owner@example.invalid";
const sender = "proofr@example.invalid";
const captured = [];
let catchAll = false;

const smtp = createServer((socket) => {
  let pending = "";
  let message = [];
  let envelope = "";
  let dataMode = false;
  socket.setEncoding("utf8");
  socket.write("220 loopback.test ESMTP\r\n");
  socket.on("data", (chunk) => {
    pending += chunk;
    const lines = pending.split("\r\n");
    pending = lines.pop();
    for (const line of lines) {
      if (dataMode) {
        if (line === ".") {
          captured.push({ envelope, wire: message.join("\r\n") });
          message = [];
          dataMode = false;
          socket.write("250 Queued in local fixture\r\n");
        } else message.push(line.startsWith("..") ? line.slice(1) : line);
      } else if (/^(EHLO|HELO|MAIL FROM:|RSET)/i.test(line)) {
        socket.write("250 fixture ok\r\n");
      } else if (/^RCPT TO:/i.test(line)) {
        envelope = line.match(/<([^>]+)>/)?.[1] ?? "";
        socket.write(catchAll || envelope === knownOwner ? "250 Accepted\r\n" : "550 Recipient rejected\r\n");
      } else if (line.toUpperCase() === "DATA") {
        dataMode = true;
        socket.write("354 End with a single dot\r\n");
      } else if (line.toUpperCase() === "QUIT") socket.end("221 Goodbye\r\n");
      else socket.write("500 Unrecognized command\r\n");
    }
  });
});

await new Promise((resolve) => smtp.listen(0, "127.0.0.1", resolve));
let preview;
try {
  const catalog = readCatalog(JSON.parse(await readFile(new URL("../dist/catalog/v1.json", import.meta.url), "utf8")));
  const sample = { draftId: "smtp-fixture-draft", revision: 3, subject: "Exact reviewed subject", body: " First line.\nDéjà vu. \n\nTrailing space. " };
  const environment = (owner) => ({
    EMAIL: smtpTransport({
      ...process.env, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_MODE: "loopback_fixture",
      OWNER_FROM: sender, OWNER_TEST_TO: owner, SMTP_USER: "", SMTP_PASSWORD: "",
    }),
    OWNER_SEND_SECRET: secret, OWNER_FROM: sender, OWNER_TEST_TO: owner,
    OWNER_LIMIT: { async limit() { return { success: true }; } },
  });
  let configured = environment(knownOwner);
  preview = await startPreview(0, (request) => handleRequest(request, configured, catalog));
  const url = `http://127.0.0.1:${preview.address().port}`;
  const call = (body = sample, auth = secret) => fetch(url + "/api/test-send", {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${auth}`, "Origin": url },
    body: JSON.stringify(body),
  });

  assert.equal((await call({ ...sample, to: "unauthorized@example.invalid" })).status, 400);
  assert.equal((await call(sample, "bad-secret")).status, 403);
  assert.equal(captured.length, 0);

  const accepted = await call();
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).state, "provider_accepted");
  assert.equal(captured[0].envelope, knownOwner);
  const [headers, wireBody] = captured[0].wire.split("\r\n\r\n");
  assert.match(headers, /^Subject: Exact reviewed subject$/m);
  assert.equal(Buffer.from(wireBody, "base64").toString("utf8"), sample.body);

  const unlisted = "unlisted@example.invalid";
  configured = environment(unlisted);
  const refused = await call();
  assert.equal(refused.status, 502);
  assert.equal((await refused.json()).code, "provider_rejected");
  assert.equal(captured.length, 1);

  catchAll = true;
  const ambiguous = await call();
  assert.equal(ambiguous.status, 200);
  assert.equal((await ambiguous.json()).state, "provider_accepted");
  assert.equal(captured[1].envelope, unlisted);
  console.log("SMTP fixture passed: fixed recipient, rejects overrides, exact MIME body, recipient refusal, and catch-all acceptance.");
} finally {
  if (preview) await new Promise((resolve) => preview.close(resolve));
  await new Promise((resolve) => smtp.close(resolve));
}
