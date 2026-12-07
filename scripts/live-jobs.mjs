const boards = ["firstwork", "aiprise", "warpbuild"];
const india = /\b(?:india|bengaluru|bangalore|hyderabad|mumbai|pune|delhi|gurugram|noida|chennai|kolkata|ahmedabad|kochi)\b/i;

export function readAshbyBoard(companyId, body) {
  if (!Array.isArray(body?.jobs)) throw new Error("Invalid board response.");
  const rows = [];
  for (const item of body.jobs) {
    const location = [item?.location, ...(Array.isArray(item?.secondaryLocations) ? item.secondaryLocations.map(l => l?.location) : [])]
      .filter(value => typeof value === "string" && india.test(value))[0];
    if (item?.isListed !== true || !location || typeof item.title !== "string" || !item.title.trim() || typeof item.jobUrl !== "string") continue;
    if (!URL.canParse(item.jobUrl)) continue;
    const url = new URL(item.jobUrl);
    const match = url.pathname.match(/^\/([a-z0-9-]+)\/([a-f0-9-]{36})\/?$/);
    if (url.origin !== "https://jobs.ashbyhq.com" || url.username || url.password || match?.[1] !== companyId) continue;
    rows.push({ id: companyId + "-" + match[2], companyId, title: item.title.trim().slice(0, 150), location: location.slice(0, 150), url: url.origin + url.pathname });
  }
  return [...new Map(rows.map(row => [row.id, row])).values()];
}

export async function loadPublicJobBoards(fetchImpl = fetch) {
  const results = await Promise.allSettled(boards.map(async company => {
    const response = await fetchImpl("https://api.ashbyhq.com/posting-api/job-board/" + company, {
      signal: AbortSignal.timeout(8000), redirect: "error",
    });
    if (!response.ok) throw new Error("Board unavailable.");
    return readAshbyBoard(company, await response.json());
  }));
  const successful = results.filter(result => result.status === "fulfilled");
  if (!successful.length) return null;
  return { checkedAt: new Date().toISOString(), jobs: successful.flatMap(result => result.value).slice(0, 60), unavailableBoards: boards.length - successful.length };
}
