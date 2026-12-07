import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { localContactEmail } from "./scripts/local-contact-email.mjs";
import { contactEmailPath } from "./worker/contact-email.mjs";
import { isApolloProfilePath, localApolloProfile } from "./scripts/local-apollo.mjs";

const contactEmailPlugin: Plugin = {
  name: "firstreach-contact-email",
  configureServer(server) {
    if (server.config.mode === "reviewer") return;
    const env = loadEnv(server.config.mode, server.config.envDir, ["VITE_FIREBASE_", "APOLLO_API_KEY"]);
    const catalogUrl = new URL("./public/catalog/v1.json", import.meta.url);
    const lookup = localContactEmail(
      env.VITE_FIREBASE_API_KEY, catalogUrl, env.VITE_FIREBASE_AUTH_EMULATOR_URL,
    );
    const apollo = localApolloProfile(env, catalogUrl);
    server.middlewares.use(async (request, response, next) => {
      if (!request.url) return next();
      const pathname = request.url.split("?", 1)[0];
      const useApollo = isApolloProfilePath(pathname);
      if (!useApollo && !request.url.startsWith(contactEmailPath)) return next();
      const port = request.socket.localPort;
      const host = request.headers.host;
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
        response.writeHead(403).end();
        return;
      }
      if (!useApollo && request.method !== "GET") {
        response.writeHead(405).end();
        return;
      }
      const handler = useApollo ? apollo : lookup;
      const result = await handler(new Request(`http://${host}${request.url}`, {
        method: request.method,
        headers: { Authorization: request.headers.authorization ?? "", ...(request.headers.origin && { Origin: request.headers.origin }) },
      }));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
    });
  },
};

export default defineConfig({
  plugins: [react(), contactEmailPlugin],
  server: {
    host: "127.0.0.1",
    fs: { deny: [".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**", "**/data/private/**"] },
  },
  preview: { host: "127.0.0.1" },
});
