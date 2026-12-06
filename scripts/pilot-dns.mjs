import { Resolver } from "node:dns/promises";
import { readFile } from "node:fs/promises";
import { parseRows } from "./csv.mjs";

const pilot = await readFile(new URL("../data/research/pilot.csv", import.meta.url), "utf8");
const rows = parseRows(pilot, "pilot.csv");
const domains = [...new Set(rows.map(({ domain }) => domain))];
const resolver = new Resolver({ timeout: 3000, tries: 1 });
const started = performance.now();

async function routing(domain) {
  try {
    const mx = await resolver.resolveMx(domain);
    if (mx.some(({ priority, exchange }) => priority === 0 && (exchange === "" || exchange === "."))) {
      return { domain, routing: mx.length === 1 ? "null_mx" : "unknown" };
    }
    if (mx.length) return { domain, routing: "mx_present" };
  } catch (cause) {
    if (cause.code === "ENOTFOUND") return { domain, routing: "no_route", code: cause.code };
    if (cause.code !== "ENODATA") return { domain, routing: "unknown", code: cause.code };
  }
  const addresses = await Promise.allSettled([resolver.resolve4(domain), resolver.resolve6(domain)]);
  if (addresses.some((result) => result.status === "fulfilled" && result.value.length)) {
    return { domain, routing: "implicit_route_possible" };
  }
  const checkFailed = addresses.some((result) => result.status === "rejected" &&
    !["ENOTFOUND", "ENODATA"].includes(result.reason.code));
  return { domain, routing: checkFailed ? "unknown" : "no_route" };
}

const results = await Promise.all(domains.map(routing));
console.log(JSON.stringify({
  kind: "domain-routing-only", domains: domains.length, observedAt: new Date().toISOString(),
  elapsedMs: Math.round(performance.now() - started), results,
}, null, 2));
