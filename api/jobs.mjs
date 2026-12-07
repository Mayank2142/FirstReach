import { loadPublicJobBoards } from "../scripts/live-jobs.mjs";

export async function GET() {
  const data = await loadPublicJobBoards();
  if (!data) return Response.json({ code: "boards_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return Response.json(data, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300" } });
}
