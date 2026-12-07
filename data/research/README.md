# Redacted founder-email pilot

## Reviewer release recheck · 7 December 2026 IST

The same 12 founders and 11 domains were reviewed through the public source pages in the [contact dataset](../reviewed/contacts.csv). The recheck classified one named work route, five company inboxes, three official contact pages, one ambiguous route, and two pages without a founder contact. The named-contact discovery rate remains **1 of 12**. A company inbox or form is a general route. The source for the ambiguous case displays conflicting address information. [SigNoz team](https://signoz.io/about-us/)

The new routing run took 4.017 seconds and returned unknown for all 11 domains after resolver timeouts. Mailbox-provider submissions, lookup credits used, tool spend, and real outreach sends were all zero. Mailbox ownership and external receipt remain unmeasured. [Dated DNS output](dns-observations-2026-12-07.json)

The calculator uses the actual reviewed denominator and accepts labor minutes, hourly wage, and sample tool spend. The following is a reproducible estimate using a 60-minute labor assumption at ₹300 per hour, with shared-domain work included in the sample minutes. It gives **₹25,000 per 1,000 investigated founders**. Human review time was unmeasured, so the projection is an assumption-based estimate. Omit `--minutes` to report the observed sample counts without a labor estimate.

```powershell
node scripts/pilot-cost.mjs --minutes=60 --wage=300 --tools=0
```

## Initial baseline

The initial sample contains 12 founders across 11 domains. The first-party sweep inspected the source in each row of `pilot.csv`. A `not_found` label describes the source checked for that founder. No address was tested or exported. Rows with a company role inbox do not count as personal founder candidates.

| Measure | Observed |
| --- | --- |
| Founder pages or contact routes reviewed | 12 of 12 |
| Clear founder candidate | 1 of 12 (8.3%) |
| General role inbox only | 5 of 12 |
| Conflicting attribution | 1 of 12 |
| No founder address found on the inspected source | 5 of 12 |
| DNS routing checks | 11 domains queried, all unknown because the resolver refused the connection |
| Provider submissions and confirmed receipts | 0 submissions. Provider pass rate and verified receipt are unmeasured. |

The pilot uses public facts and redacts addresses. Routing results describe the domain, and a published contact is a discovery outcome. The controlled loopback SMTP test exercises acceptance, rejection and catch-all behavior with synthetic addresses. A live verifier pass and external inbox receipt remain unmeasured. Effort and cost per 1,000 founders are unmeasured for this first-party sweep.

Re-run routing with `npm run research:dns`. The dated run is in [dns-observations.json](dns-observations.json). The [opening fixture evaluation](opening-evaluation.json) is a separate measurement of Worker validation.

## Hosted routing recheck

The production endpoint reported explicit MX records for all 11 pilot domains at 10:15 PM IST on 7 December 2026. The earlier local resolver recheck timed out after 3.172 seconds. This is automated runtime. Researcher time, the mailbox verifier pass rate, and external inbox receipt remain unmeasured. [Recorded results](dns-observations-production.json) · [Production endpoint](https://first-reach-iota.vercel.app/api/contact-routing)
