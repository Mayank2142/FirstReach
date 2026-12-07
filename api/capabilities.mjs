import { hostedApolloReady } from "../scripts/local-apollo.mjs";

export function GET() {
  return Response.json({ ownerTestConfigured: false, hostedApolloConfigured: hostedApolloReady(process.env) }, { headers: { "Cache-Control": "no-store" } });
}
