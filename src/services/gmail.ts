import { isObject } from "../domain/catalog";
import { isMailAddress, validationMessage } from "../domain/outreach";

const sendScope = "https://www.googleapis.com/auth/gmail.send";
const metadataScope = "https://www.googleapis.com/auth/gmail.metadata";
const libraryUrl = "https://accounts.google.com/gsi/client";
const encoder = new TextEncoder();

interface TokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleOAuth {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    login_hint: string;
    include_granted_scopes: boolean;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type: string }) => void;
  }): { requestAccessToken(): void };
  hasGrantedAllScopes(response: TokenResponse, ...scopes: string[]): boolean;
}

const googleWindow = window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } };
const clientId = import.meta.env.MODE === "reviewer"
  ? undefined : (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim();
export const gmailConfigured = Boolean(clientId);
let library: Promise<GoogleOAuth> | undefined;

export function loadGoogleOAuth(): Promise<GoogleOAuth> {
  const oauth = googleWindow.google?.accounts?.oauth2;
  if (oauth) return Promise.resolve(oauth);

  library ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = libraryUrl;
    script.async = true;
    const timeout = window.setTimeout(failed, 15_000);
    function failed() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("Google authorization couldn't load. Check your connection and try again."));
    }
    script.onerror = failed;
    script.onload = () => {
      window.clearTimeout(timeout);
      const loaded = googleWindow.google?.accounts?.oauth2;
      if (loaded) resolve(loaded);
      else failed();
    };
    document.head.append(script);
  }).catch((error) => {
    library = undefined;
    throw error;
  });
  return library;
}

export function requestGmailToken(oauth: GoogleOAuth, sender: string, access: "send" | "metadata" = "send"): Promise<string> {
  const scope = access === "send" ? sendScope : metadataScope;
  if (!clientId) return Promise.reject(new Error("Gmail sending is unavailable on this site."));
  return new Promise((resolve, reject) => {
    oauth.initTokenClient({
      client_id: clientId,
      scope: `openid email ${scope}`,
      login_hint: sender,
      include_granted_scopes: false,
      callback(response) {
        if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
          reject(new Error("Google did not grant the requested Gmail permission."));
          return;
        }
        resolve(response.access_token);
      },
      error_callback({ type }) {
        const message = type === "popup_failed_to_open" ? "Allow Google pop-ups for FirstReach and try again."
          : type === "popup_closed" ? "Google authorization was closed." : "Google authorization failed. Try again.";
        reject(new Error(message));
      },
    }).requestAccessToken();
  });
}

interface Message {
  from: string;
  to: string;
  subject: string;
  body: string;
}

function base64(value: string): string {
  return btoa(Array.from(encoder.encode(value), (byte) => String.fromCharCode(byte)).join(""));
}

function subjectHeader(subject: string): string {
  const words: string[] = [];
  let word = "";
  for (const character of subject) {
    if (encoder.encode(word + character).length > 42) {
      words.push(word);
      word = "";
    }
    word += character;
  }
  words.push(word);
  return words.map((value) => `=?UTF-8?B?${base64(value)}?=`).join("\r\n ");
}

function encodeMessage({ from, to, subject, body }: Message): string {
  const bodyLines = base64(body.replace(/\r\n|\r|\n/g, "\r\n")).match(/.{1,76}/g) ?? [];
  const mime = [
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subjectHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    ...bodyLines,
    "",
  ].join("\r\n");
  return base64(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type SendResult = { state: "sent"; messageId: string } | { state: "delivery_unknown" };

export async function sendGmail(token: string, message: Message, canSend: () => boolean): Promise<SendResult> {
  const validation = validationMessage(message.subject, message.body);
  if (validation) throw new Error(validation);
  if (!isMailAddress(message.from) || !isMailAddress(message.to)) throw new Error("Enter one valid recipient email address.");

  const authorization = `Bearer ${token}`;
  const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: authorization }, signal: AbortSignal.timeout(15_000),
  }).then((response) => response.ok ? response.json() : null).catch(() => null);
  if (!isObject(profile) || profile.email_verified !== true || typeof profile.email !== "string") {
    throw new Error("Google couldn't verify the sending address. Authorize Gmail and try again.");
  }
  if (profile.email.toLowerCase() !== message.from.toLowerCase()) {
    throw new Error(`Choose ${message.from} in the Google prompt so the email comes from your FirstReach account.`);
  }
  if (!canSend()) throw new Error("The draft or session closed before sending.");

  const raw = encodeMessage(message);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(25_000),
  }).catch(() => null);
  if (!response || response.status === 408 || response.status >= 500) return { state: "delivery_unknown" };
  if (response.status === 429) throw new Error("Gmail's sending limit was reached. Try again later.");
  if (response.status === 401) throw new Error("Google authorization expired. Try sending again.");
  if (response.status === 403) throw new Error("Gmail blocked the send. Check Gmail permissions and the app's Google Cloud setup.");
  if (!response.ok) throw new Error("Gmail couldn't send this message. Check the recipient and that your Google account has a Gmail mailbox.");
  const receipt: unknown = await response.json().catch(() => null);
  return isObject(receipt) && typeof receipt.id === "string" && receipt.id
    ? { state: "sent", messageId: receipt.id } : { state: "delivery_unknown" };
}


export async function checkGmailAttempt(token: string, message: { messageId: string; from: string; to: string }) {
  const headers = { Authorization: "Bearer " + token };
  const options = { headers, signal: AbortSignal.timeout(12_000) };
  const identity = await fetch("https://openidconnect.googleapis.com/v1/userinfo", options);
  const user: unknown = identity.ok ? await identity.json() : null;
  if (!isObject(user) || user.email_verified !== true || typeof user.email !== "string" ||
      user.email.toLowerCase() !== message.from.toLowerCase()) {
    throw new Error("Choose the Gmail account that sent this message.");
  }
  const api = "https://gmail.googleapis.com/gmail/v1/users/me/";
  const result = await fetch(api + "messages/" + encodeURIComponent(message.messageId) + "?format=metadata", options);
  const sent: unknown = result.ok ? await result.json() : null;
  if (!isObject(sent) || typeof sent.threadId !== "string") throw new Error("Gmail could not read this saved message.");
  if (message.from.toLowerCase() === message.to.toLowerCase()) {
    return Array.isArray(sent.labelIds) && sent.labelIds.includes("INBOX") ? "received" : "unconfirmed";
  }
  const response = await fetch(api + "threads/" + encodeURIComponent(sent.threadId) + "?format=metadata&metadataHeaders=From", options);
  const thread: unknown = response.ok ? await response.json() : null;
  if (!isObject(thread) || !Array.isArray(thread.messages)) throw new Error("Gmail could not read this thread.");
  const inbound = thread.messages.some(member => {
    if (!isObject(member) || member.id === message.messageId || !Array.isArray(member.labelIds) ||
        member.labelIds.includes("SENT") || member.labelIds.includes("DRAFT") ||
        !(Number(member.internalDate) >= Number(sent.internalDate)) ||
        !isObject(member.payload) || !Array.isArray(member.payload.headers)) return false;
    return member.payload.headers.some((header: unknown) => isObject(header) && typeof header.name === "string" &&
      header.name.toLowerCase() === "from" && typeof header.value === "string" &&
      (header.value.match(/<([^<>]+)>/)?.[1] ?? header.value).trim().toLowerCase() === message.to.toLowerCase());
  });
  return inbound ? "replied" : "unconfirmed";
}
