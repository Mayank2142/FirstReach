import { readFile } from "node:fs/promises";
import { authenticateFirebase } from "../worker/contact-email.mjs";

export const apolloProfilePath = "/api/apollo/profile";

export function isApolloProfilePath(pathname) {
  return pathname === apolloProfilePath || pathname.startsWith(apolloProfilePath + "/");
}

function response(status, data) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function failure(code, message) {
  return { code, message };
}

export function hostedApolloReady(env) {
  return Boolean(env.APOLLO_API_KEY?.trim() && env.FIRSTREACH_OWNER_UID?.trim() && env.VITE_FIREBASE_API_KEY?.trim());
}

function text(value) {
  return typeof value === "string" ? value.trim().slice(0, 240) : "";
}

function identity(value) {
  return text(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function hostname(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function linkedinProfile(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol === "https:" && (host === "linkedin.com" || host.endsWith(".linkedin.com")) &&
        !url.username && !url.password && !url.port && /^\/in\/[\w%.-]+\/?$/.test(url.pathname)) {
      return "https://www.linkedin.com" + url.pathname;
    }
  } catch {
    return "";
  }
  return "";
}

export function localApolloProfile(env, catalogUrl, fetchImpl = fetch) {
  const inFlight = new Map();
  const apolloKey = env.APOLLO_API_KEY?.trim();
  const ownerUid = env.FIRSTREACH_OWNER_UID?.trim();
  const hosted = env.VERCEL === "1";
  const emulatorOrigin = env.VITE_FIREBASE_AUTH_EMULATOR_URL;
  const apiKey = emulatorOrigin ? "demo-firstreach" : env.VITE_FIREBASE_API_KEY;

  async function enrich(profile, company) {
    const url = new URL("https://api.apollo.io/api/v1/people/match");
    url.search = new URLSearchParams({
      name: profile.name, domain: company.domain, reveal_personal_emails: "false",
      reveal_phone_number: "false", run_waterfall_email: "false", run_waterfall_phone: "false",
    }).toString();
    const upstream = await fetchImpl(url, {
      method: "POST", headers: { Accept: "application/json", "X-Api-Key": apolloKey },
      redirect: "error", signal: AbortSignal.timeout(9000),
    });
    if (upstream.status === 401 || upstream.status === 403) {
      return [403, failure("apollo_access_denied", "Apollo rejected the API key or this account lacks People Enrichment access.")];
    }
    if (upstream.status === 402) return [402, failure("apollo_credits_required", "Apollo reported a credit or payment issue. Check your Apollo usage dashboard.")];
    if (upstream.status === 429) return [429, failure("apollo_rate_limited", "Apollo is rate-limiting lookups. Wait before trying again.")];
    if (!upstream.ok) return [502, failure("apollo_provider_error", "Apollo could not complete the lookup.")];

    const data = await upstream.json();
    const person = data?.person;
    const confidence = data?.match_confidence ?? person?.match_confidence;
    const domain = text(person?.organization?.primary_domain).toLowerCase().replace(/^www\./, "") ||
      hostname(person?.organization?.website_url);
    const name = person?.name || [person?.first_name, person?.last_name].filter(Boolean).join(" ");
    if (!person || confidence === "low" || confidence === "none" ||
        identity(name) !== identity(profile.name) || domain !== company.domain) {
      return [404, failure("apollo_no_match", "Apollo returned no reliable match for this name and company.")];
    }

    const email = text(person.email);
    const emailDomain = email.split("@")[1]?.toLowerCase();
    const workEmail = /^[^@\s]+@[a-z\d.-]+\.[a-z\d-]+$/i.test(email) &&
      (emailDomain === domain || emailDomain?.endsWith("." + domain)) ? email : "";
    return [200, {
      title: text(person.title),
      company: text(person.organization?.name) || company.name,
      location: [...new Set([person.city, person.state, person.country].map(text).filter(Boolean))].join(", "),
      linkedinUrl: linkedinProfile(person.linkedin_url),
      workEmail,
      emailStatus: workEmail ? text(person.email_status) : "",
    }];
  }

  return async (request) => {
    const url = new URL(request.url);
    if (!isApolloProfilePath(url.pathname)) return response(404, {});
    if (request.method !== "POST") return response(405, failure("method_not_allowed", "Use POST for Apollo lookups."));
    const id = url.pathname === apolloProfilePath
      ? url.searchParams.get("personId") ?? "" : url.pathname.slice(apolloProfilePath.length + 1);
    if (!/^[\w-]{1,100}$/.test(id)) return response(400, failure("invalid_profile", "Choose a reviewed profile to look up."));
    if (request.headers.get("Origin") !== url.origin) return response(403, {});
    if (hosted ? !hostedApolloReady(env) : !apolloKey) {
      const message = hosted ? "Apollo is not configured for this live site. Add the Apollo key and Firebase owner ID in Vercel Production, then redeploy."
        : "Set APOLLO_API_KEY in .env.local and restart FirstReach to enable Apollo.";
      return response(503, failure("apollo_configuration_required", message));
    }
    const auth = await authenticateFirebase(request, { apiKey, emulatorOrigin });
    if (auth.status === 503) return response(503, failure("firebase_unavailable", "FirstReach could not check your Firebase session. Try again shortly."));
    if (auth.status !== 200) return response(401, failure("apollo_sign_in_required", "Sign in again to look up this profile."));
    if (hosted && auth.uid !== ownerUid) return response(403, failure("apollo_owner_required", "Sign in with the FirstReach owner account to use Apollo on this site."));

    try {
      const catalog = JSON.parse(await readFile(catalogUrl, "utf8"));
      const profile = catalog.founders.find((person) => person.id === id);
      const company = profile && catalog.companies.find((item) => item.id === profile.companyId);
      if (!company) return response(404, { message: "This profile is no longer in the reviewed directory." });
      let lookup = inFlight.get(id);
      if (!lookup) {
        lookup = enrich(profile, company).finally(() => inFlight.delete(id));
        inFlight.set(id, lookup);
      }
      const [status, data] = await lookup;
      return response(status, data);
    } catch {
      return response(502, failure("apollo_lookup_failed", "FirstReach could not complete the lookup. Check Apollo usage before retrying."));
    }
  };
}
