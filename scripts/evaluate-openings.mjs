import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { readCatalog } from "../src/domain/catalog.ts";
import { emptyProfile, rankFounders, samples } from "../src/domain/matching.ts";
import { createDraft } from "../src/domain/outreach.ts";
import { handleRequest } from "../worker/api.ts";

const catalog = readCatalog(JSON.parse(await readFile(new URL("../public/catalog/v1.json", import.meta.url), "utf8")));
const finance = { ...emptyProfile, name: "Dev Sen", project: "a simulator for payment retries and reconciliation",
  projectTopics: "Payments", role: "Backend engineering", sector: "Fintech" };
const cases = [
  ["campus", samples.campus, "sanskriti-dawle"],
  ["campus", samples.campus, "aman-srivastava"],
  ["engineering", samples.engineering, "ankit-nayan"],
  ["engineering", samples.engineering, "pranay-prateek"],
  ["engineering", samples.engineering, "abhinav-asthana"],
  ["finance", finance, "harshil-mathur"],
  ["finance", finance, "nikhil-kumar"],
  ["finance", finance, "vimal-kumar"],
];
const configuredOrigin = process.env.PROOFR_EVALUATION_ORIGIN;
const configuredModel = process.env.PROOFR_EVALUATION_MODEL;
const localOrigin = "https://proofr-fixture.example";
const wantsLive = Boolean(configuredOrigin);
const origin = configuredOrigin ? new URL(configuredOrigin).origin : localOrigin;
if (wantsLive && !configuredModel) throw new Error("Set the model ID deployed at the evaluation origin.");
if (wantsLive && !origin.startsWith("https://")) throw new Error("Live evaluation requires an HTTPS deployment.");

const observations = [];
for (const [index, [profileName, profile, founderId]] of cases.entries()) {
  if (wantsLive && index) await sleep(12_000);
  const match = rankFounders(catalog, profile).find(({ founder }) => founder.id === founderId);
  assert(match);
  const draft = createDraft(match, profile, catalog.catalogVersion);
  const input = { catalogVersion: catalog.catalogVersion, founderId, evidenceIds: [draft.evidenceId], reasonKind: draft.reasonKind };
  const request = new Request(origin + "/api/polish", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    signal: AbortSignal.timeout(15000),
  });
  const observation = { profile: profileName, founderId, model: configuredModel || "controlled-fixture", evidenceId: draft.evidenceId,
    baseOpening: draft.opening, result: "unavailable_fallback" };
  try {
    const response = wantsLive ? await fetch(request) : await handleRequest(request, {
      AI_MODEL: "controlled-fixture", AI_LIMIT: { async limit() { return { success: true }; } },
      AI: { async run() {
        if (index === 7) throw new Error("Intentional fixture provider failure");
        const opening = index === 1 || index === 5 ? "You have 50 new jobs."
          : index === 0 ? "What did you take away from your time at [[EVIDENCE_TOPIC]]?"
          : "How does your team approach [[EVIDENCE_TOPIC]]?";
        return { response: JSON.stringify({ opening }) };
      } },
    }, catalog);
    const result = await response.json();
    if (response.ok && result.mode === "ai" && typeof result.opening === "string") {
      observation.result = "valid";
      observation.suggestedOpening = result.opening;
    } else if (result.reason === "output_rejected") observation.result = "rejected";
    else observation.reason = result.reason ?? result.code ?? `http_${response.status}`;
  } catch {
    observation.reason = "request_unavailable";
  }
  observations.push(observation);
}

const totals = { valid: 0, rejected: 0, unavailable_fallback: 0 };
for (const observation of observations) totals[observation.result]++;
if (!wantsLive) assert.deepEqual(totals, { valid: 5, rejected: 2, unavailable_fallback: 1 });
console.log(JSON.stringify({ mode: wantsLive ? "live" : "fixture", catalogVersion: catalog.catalogVersion, totals, observations }, null, 2));
