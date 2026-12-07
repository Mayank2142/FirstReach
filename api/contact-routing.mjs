const domains = ["thinkerbelllabs.com","signoz.io","appsmith.com","tooljet.com","frappe.io","postman.com","browserstack.com","razorpay.com","pixxel.space","sarvam.ai","juspay.io"];

async function query(domain) {
  try {
    const dns = new URL("https://dns.google/resolve");
    dns.search = new URLSearchParams({ name: domain, type: "MX" }).toString();
    const response = await fetch(dns, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(3500), redirect: "error" });
    if (!response.ok) return { domain, routing: "unknown" };
    const data = await response.json();
    if (data.Status === 3) return { domain, routing: "domain_not_found" };
    if (data.Status !== 0) return { domain, routing: "unknown" };
    const mx = (Array.isArray(data.Answer) ? data.Answer : []).filter(row => row.type === 15);
    if (mx.some(row => /^0\s+\.$/.test(row.data))) return { domain, routing: mx.length === 1 ? "null_mx" : "unknown" };
    return { domain, routing: mx.length ? "mx_present" : "no_explicit_mx" };
  } catch {
    return { domain, routing: "unknown" };
  }
}

export async function GET() {
  const results = await Promise.all(domains.map(query));
  return Response.json({ checkedAt: new Date().toISOString(), scope: "domain_routing_only", results }, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600" },
  });
}
