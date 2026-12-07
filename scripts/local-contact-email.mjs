import { readFile } from "node:fs/promises";
import { handleContactEmail } from "../worker/contact-email.mjs";

export function localContactEmail(apiKey, catalogUrl, emulatorOrigin) {
  return (request) => handleContactEmail(request, {
    apiKey: emulatorOrigin ? "demo-firstreach" : apiKey,
    emulatorOrigin,
    readCatalog: async () => JSON.parse(await readFile(catalogUrl, "utf8")),
    readContacts: () => readFile(new URL("../data/private/founder-work-contacts.json", import.meta.url), "utf8"),
  });
}
