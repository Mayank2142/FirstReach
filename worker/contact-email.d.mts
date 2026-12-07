import type { Catalog } from "../src/domain/catalog.ts";

export const contactEmailPath: string;
export function handleContactEmail(request: Request, options: {
  apiKey?: string;
  emulatorOrigin?: string;
  ownerUid?: string;
  readContacts?: () => Promise<string> | string;
  readCatalog: () => Promise<Catalog> | Catalog;
}): Promise<Response>;
