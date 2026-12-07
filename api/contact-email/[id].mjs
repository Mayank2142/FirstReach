import { readFile } from "node:fs/promises";
import { handleContactEmail } from "../../worker/contact-email.mjs";

const catalog = new URL("../../public/catalog/v1.json", import.meta.url);

export default {
  fetch(request) {
    const ownerUid = process.env.FIRSTREACH_OWNER_UID?.trim();
    const contacts = process.env.FOUNDER_CONTACTS_JSON;
    return handleContactEmail(request, {
      apiKey: process.env.VITE_FIREBASE_API_KEY,
      ownerUid,
      readContacts: ownerUid && contacts ? () => contacts : undefined,
      readCatalog: async () => JSON.parse(await readFile(catalog, "utf8")),
    });
  },
};
