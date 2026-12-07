import { localApolloProfile } from "../../scripts/local-apollo.mjs";

const lookup = localApolloProfile({
  VERCEL: "1",
  VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY,
  APOLLO_API_KEY: process.env.APOLLO_API_KEY,
  FIRSTREACH_OWNER_UID: process.env.FIRSTREACH_OWNER_UID,
}, new URL("../../public/catalog/v1.json", import.meta.url));

export function POST(request) {
  return lookup(request);
}

export function GET(request) {
  return lookup(request);
}
