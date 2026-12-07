import { isObject } from "../domain/catalog";
import { isMailAddress, type Draft } from "../domain/outreach";

class UnexpectedApiResponse extends Error {}

async function jsonRequest(path: string, input?: unknown, secret?: string, timeoutMs = 15000): Promise<{ response: Response; data: unknown }> {
  const response = await fetch(path, {
    method: input ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(input ? { "Content-Type": "application/json" } : {}),
      ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
    },
    ...(input ? { body: JSON.stringify(input) } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new UnexpectedApiResponse();
  try {
    const data: unknown = await response.json();
    return { response, data };
  } catch (error) {
    if (error instanceof SyntaxError) throw new UnexpectedApiResponse();
    throw error;
  }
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

export async function getReviewedEmail(contactId: string, idToken: string): Promise<string | undefined> {
  const { response, data } = await jsonRequest("/api/contact-email/" + encodeURIComponent(contactId), undefined, idToken);
  if (response.status === 404) return undefined;
  if (!response.ok || !isObject(data) || typeof data.email !== "string" || !isMailAddress(data.email)) {
    throw new Error("The reviewed email could not be loaded.");
  }
  return data.email;
}

export type ApolloProfile = {
  title: string; company: string; location: string; linkedinUrl: string; workEmail: string; emailStatus: string;
};

export async function getApolloProfile(personId: string, idToken: string): Promise<ApolloProfile> {
  let lookup: Awaited<ReturnType<typeof jsonRequest>>;
  try {
    lookup = await jsonRequest("/api/apollo/profile?" + new URLSearchParams({ personId }), {}, idToken, 22000);
  } catch (error) {
    if (error instanceof UnexpectedApiResponse) {
      throw new Error("The Apollo endpoint did not return a valid response. Refresh the page and try again.");
    }
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("The Apollo lookup timed out. Try again shortly.");
    }
    throw new Error("The Apollo request could not connect. Check your connection and try again.");
  }
  const { response, data } = lookup;
  if (!response.ok && isObject(data) && typeof data.message === "string") throw new Error(data.message);
  if (!response.ok || !isObject(data) ||
    !["title", "company", "location", "linkedinUrl", "workEmail", "emailStatus"].every((field) => typeof data[field] === "string")) {
    throw new Error("Apollo lookup is unavailable in this workspace.");
  }
  return data as ApolloProfile;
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
