export const contactEmailPath = "/api/contact-email/";

const json = (status, data) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

export async function authenticateFirebase(request, { apiKey, emulatorOrigin }) {
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S{1,4096})$/)?.[1];
  if (!token) return { status: 401 };
  if (!apiKey) return { status: 503 };

  try {
    const lookup = new URL("/v1/accounts:lookup", "https://identitytoolkit.googleapis.com");
    if (emulatorOrigin) {
      const emulator = new URL(emulatorOrigin);
      if (emulator.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(emulator.hostname)) return { status: 503 };
      lookup.protocol = emulator.protocol;
      lookup.host = emulator.host;
      lookup.pathname = "/identitytoolkit.googleapis.com/v1/accounts:lookup";
    }
    lookup.searchParams.set("key", apiKey);
    const response = await fetch(lookup, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { status: response.status === 400 || response.status === 401 ? 401 : 503 };
    const account = (await response.json())?.users?.[0];
    if (typeof account?.localId !== "string" || !account.localId || account.disabled === true) return { status: 401 };
    return { status: 200, uid: account.localId };
  } catch {
    return { status: 503 };
  }
}

export async function handleContactEmail(request, { apiKey, emulatorOrigin, readContacts, readCatalog, ownerUid }) {
  const url = new URL(request.url);
  const id = url.pathname.slice(contactEmailPath.length);
  if (!url.pathname.startsWith(contactEmailPath) || !/^[\w-]{1,100}$/.test(id)) return json(404, {});
  if (request.method !== "GET") return json(405, {});
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return json(403, {});
  const auth = await authenticateFirebase(request, { apiKey, emulatorOrigin });
  if (auth.status !== 200) return json(auth.status, {});
  if (ownerUid && auth.uid !== ownerUid) return json(403, {});
  if (!readContacts) return json(503, {});
  try {
    const catalog = await readCatalog();
    const route = catalog.contacts?.find((item) => item.id === id);
    const company = route && catalog.companies.find((item) => item.id === route.companyId);
    if (!company || !["named_work_route", "company_inbox"].includes(route.kind)) return json(404, {});
    const contacts = JSON.parse(await readContacts());
    const rows = contacts.filter((item) => item?.id === id);
    const entry = rows[0];
    if (rows.length !== 1 || entry.founderId !== route.founderId || entry.kind !== route.kind ||
      entry.sourceUrl !== route.sourceUrl || entry.checkedOn !== route.checkedOn || typeof entry.email !== "string") return json(404, {});
    const address = entry.email;
    const domain = address.split("@")[1]?.toLowerCase();
    if (address.length > 254 || !/^[^\s@]+@[a-z\d.-]+\.[a-z\d-]+$/i.test(address) ||
      (domain !== company.domain && !domain?.endsWith("." + company.domain))) return json(404, {});
    return json(200, { email: address });
  } catch {
    return json(503, {});
  }
}
