import { isObject } from "../domain/catalog";
import type { Draft } from "../domain/outreach";

async function jsonRequest(path: string, input?: unknown, secret?: string): Promise<{ response: Response; data: unknown }> {
  const response = await fetch(path, {
    method: input ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(input ? { "Content-Type": "application/json" } : {}),
      ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
    },
    ...(input ? { body: JSON.stringify(input) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Unexpected API response.");
  const data: unknown = await response.json();
  return { response, data };
}

export async function getOwnerTestConfigured(): Promise<boolean> {
  try {
    const { response, data } = await jsonRequest("/api/capabilities");
    return response.ok && isObject(data) && data.ownerTestConfigured === true;
  } catch {
    // The local workspace works without the Worker.
    return false;
  }
}

export async function sendOwnerTest(draft: Draft, secret: string): Promise<{
  state?: "provider_accepted" | "delivery_unknown"; message: string;
}> {
  const unknown = { state: "delivery_unknown" as const, message: "Delivery is uncertain. Check the owner inbox before trying again." };
  try {
    const { response, data } = await jsonRequest("/api/test-send", {
      draftId: draft.id, revision: draft.revision, subject: draft.subject, body: draft.body,
    }, secret);
    if (isObject(data)) {
      if (response.ok && data.state === "provider_accepted") {
        return { state: "provider_accepted", message: "The provider accepted the test. Check the owner inbox to confirm receipt." };
      }
      if (data.code === "delivery_unknown") return unknown;
      if (typeof data.message === "string") return { message: data.message };
    }
  } catch {
    return unknown;
  }
  return { message: "The owner-only test is unavailable. You can still save the draft." };
}
