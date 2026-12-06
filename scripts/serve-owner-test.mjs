import { readFile } from "node:fs/promises";
import { readCatalog } from "../src/domain/catalog.ts";
import { handleRequest } from "../worker/api.ts";
import { startPreview } from "./serve-preview.mjs";
import { smtpConfigured, smtpTransport } from "./smtp-transport.mjs";

const configuration = process.env;
if (!smtpConfigured(configuration)) {
  console.error("Configure the fixed owner inbox, SMTP host/port and owner secret before starting this preview.");
  process.exit(1);
}

const catalogPath = new URL("../dist/catalog/v1.json", import.meta.url);
const catalog = readCatalog(JSON.parse(await readFile(catalogPath, "utf8")));
let availableAt = 0;
const environment = {
  EMAIL: smtpTransport(configuration),
  OWNER_SEND_SECRET: configuration.OWNER_SEND_SECRET,
  OWNER_TEST_TO: configuration.OWNER_TEST_TO,
  OWNER_FROM: configuration.OWNER_FROM,
  OWNER_LIMIT: {
    async limit() {
      const now = Date.now();
      if (now < availableAt) return { success: false };
      availableAt = now + 60_000;
      return { success: true };
    },
  },
};

const port = Number(configuration.PROOFR_PREVIEW_PORT || 4173);
const server = await startPreview(port, (request) => handleRequest(request, environment, catalog));
console.log(`Open the owner-test preview at http://127.0.0.1:${server.address().port}`);
