# Redacted founder-email pilot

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
