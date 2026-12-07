import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { contactEmailPath } from "../worker/contact-email.mjs";
import { localContactEmail } from "./local-contact-email.mjs";
import { isApolloProfilePath, localApolloProfile } from "./local-apollo.mjs";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".wasm": "application/wasm",
};

function send(response, status, type, body) {
  response.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
  response.end(body);
}

export async function startPreview(port = 4173, apiHandler, { reviewer = false } = {}) {
  const dist = fileURLToPath(new URL(reviewer ? "../dist-reviewer/" : "../dist/", import.meta.url));
  const index = await readFile(resolve(dist, "index.html"));
  const catalogUrl = new URL("../dist/catalog/v1.json", import.meta.url);
  const contactEmail = localContactEmail(process.env.VITE_FIREBASE_API_KEY, catalogUrl);
  const apollo = localApolloProfile({
    APOLLO_API_KEY: process.env.APOLLO_API_KEY, VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_EMULATOR_URL: process.env.VITE_FIREBASE_AUTH_EMULATOR_URL,
  }, catalogUrl);
  const server = createServer(async (request, response) => {
    const method = request.method;
    let url;
    try {
      url = new URL(request.url ?? "/", "http://127.0.0.1");
    } catch {
      send(response, 400, "text/plain", "Invalid request path.");
      return;
    }
    const { pathname, search } = url;
    const routeHandler = isApolloProfilePath(pathname) ? apollo
      : pathname.startsWith(contactEmailPath) ? contactEmail : apiHandler;
    if (!reviewer && routeHandler && pathname.startsWith("/api/")) {
      const port = request.socket.localPort;
      const host = request.headers.host;
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
        send(response, 403, types[".json"], '{"code":"host_rejected"}');
        return;
      }
      try {
        const apiRequest = new Request(`http://${host}${pathname}${search}`, {
          method,
          headers: new Headers(request.rawHeaders.flatMap((value, index) => index % 2 === 0
            ? [[value, request.rawHeaders[index + 1]]] : [])),
          ...(method === "GET" || method === "HEAD" ? {} : { body: Readable.toWeb(request), duplex: "half" }),
        });
        const result = await routeHandler(apiRequest);
        response.writeHead(result.status, Object.fromEntries(result.headers));
        response.end(Buffer.from(await result.arrayBuffer()));
      } catch {
        send(response, 500, types[".json"], '{"code":"local_api_failed"}');
      }
      return;
    }
    if (reviewer && pathname.startsWith("/api/") && pathname !== "/api/capabilities") {
      send(response, 404, types[".json"], '{"code":"integration_unavailable"}');
      return;
    }
    if (method !== "GET" && method !== "HEAD") {
      send(response, 405, "text/plain", "This preview serves the local reviewer flow.");
      return;
    }
    try {
      const assetPath = decodeURIComponent(pathname);
      if (assetPath === "/api/capabilities") {
        send(response, 200, types[".json"], JSON.stringify({ ownerTestConfigured: false }));
        return;
      }
      if (assetPath.startsWith("/api/")) {
        send(response, 404, types[".json"], '{"code":"integration_unavailable"}');
        return;
      }
      const filename = resolve(dist, "." + assetPath);
      const child = relative(dist, filename);
      if (isAbsolute(child) || child.startsWith("..") || assetPath.includes("\\") || assetPath.includes("\0")) {
        send(response, 404, "text/plain", "File not found.");
        return;
      }
      const extension = extname(filename);
      if (!extension) {
        send(response, 200, types[".html"], method === "HEAD" ? undefined : index);
        return;
      }
      const body = await readFile(filename);
      send(response, 200, types[extension] ?? "application/octet-stream", method === "HEAD" ? undefined : body);
    } catch {
      send(response, 404, "text/plain", "File not found.");
    }
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const reviewer = process.argv.includes("--reviewer");
    if (!reviewer) {
      try { loadEnvFile(new URL("../.env.local", import.meta.url)); }
      catch (error) { if (error?.code !== "ENOENT") throw error; }
    }
    const port = Number(process.env.PROOFR_PREVIEW_PORT || (reviewer ? 4174 : 4173));
    const server = await startPreview(port, undefined, { reviewer });
    console.log(`Open FirstReach${reviewer ? " reviewer demo" : ""} at http://127.0.0.1:${server.address().port}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Preview could not start.");
    process.exitCode = 1;
  }
}
