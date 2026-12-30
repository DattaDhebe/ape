# Two public examples on the first source read

[Study design](README.md) · [Explore the results](https://dattadhebe.github.io/ape/reporter/public-pair.html) · [All attempts](../../../docs/reporter/public-pair.csv)

Each agent attempted the same 12 projects twice per setup. Each attempt allowed up to eight calls, including corrections. A verified repair passed all independent tests and the agent received every required project test result. First and eventual passes coincide because there were no second attempts.

Prices are estimates in USD. Discounted reads cost 10% of fresh input. Full price treats every input token as fresh. The local model issued no bill. Negative savings mean higher cost per verified repair. A dash means no passes or missing usage. A ≥ sign marks the known minimum when a charge is missing.

**Incomplete usage.** An interrupted session counts as a failure. Affected rounds and combined savings remain inconclusive for every filter, even if the individual projects selected have complete prices. See the [stopped collection and follow-up](continuation.md).

## Accuracy and spending

| Agent | Round | Setup | Verified | Working | Calls | Tokens | Estimated spend | USD per verified | Full price per verified |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | 7/12 | 9 | 70 | 436,436 | $0.1055747 | $0.0150821 | $0.0673447 |
| Codex | 1 | Two examples | 5/12 | 7 | 71 | 448,118 | $0.1116134 | $0.0223227 | $0.0971026 |
| Codex | 2 | Manual | 6/12 | 8 | 69 | 430,454 | $0.1018094 | $0.0169682 | $0.0770333 |
| Codex | 2 | Two examples | 5/12 | 6 | 74 | 469,840 | $0.1156054 | $0.0231211 | $0.1015802 |
| Codex | Both | Manual | 13/24 | 17 | 139 | 866,890 | $0.2073841 | $0.0159526 | $0.0718164 |
| Codex | Both | Two examples | 10/24 | 13 | 145 | 917,958 | $0.2272188 | $0.0227219 | $0.0993414 |
| Claude Code | 1 | Manual | 8/12 | ≥8 | ≥73 | ≥223,707 | ≥$0.1059000 | — | — |
| Claude Code | 1 | Two examples | 6/12 | 6 | 71 | 226,172 | $0.1251557 | $0.0208593 | $0.0465703 |
| Claude Code | 2 | Manual | 10/12 | 10 | 74 | 225,522 | $0.1041006 | $0.0104101 | $0.0262488 |
| Claude Code | 2 | Two examples | 9/12 | 9 | 76 | 240,300 | $0.1140519 | $0.0126724 | $0.0314363 |
| Claude Code | Both | Manual | 18/24 | ≥18 | ≥147 | ≥449,229 | ≥$0.2100006 | — | — |
| Claude Code | Both | Two examples | 15/24 | 15 | 147 | 466,472 | $0.2392076 | $0.0159472 | $0.0374899 |

## Where spending changed

Each row covers one 12-session block. The first opening call starts cold. Later openings start the other 11 sessions. Follow-ups include every call after each opening, even for failed repairs. The three costs add to the discounted spend above. Counts describe follow-up calls only.

| Agent | Round | Setup | Cold USD | Later openings USD | Follow-ups USD | Calls | Fresh | Cached | Output |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | $0.0056100 | $0.0098956 | $0.0900691 | 58 | 11,518 | 348,671 | 10,921 |
| Codex | 1 | Two examples | $0.0056100 | $0.0098956 | $0.0961078 | 59 | 13,437 | 357,628 | 11,727 |
| Codex | 2 | Manual | $0.0056510 | $0.0097022 | $0.0864562 | 57 | 12,670 | 342,662 | 9,880 |
| Codex | 2 | Two examples | $0.0056510 | $0.0097022 | $0.1002522 | 62 | 14,501 | 378,112 | 11,985 |
| Claude Code | 1 | Manual | — | — | — | — | — | — | — |
| Claude Code | 1 | Two examples | $0.0023440 | $0.0263257 | $0.0964860 | 59 | 11,625 | 171,170 | 16,936 |
| Claude Code | 2 | Manual | $0.0024300 | $0.0260677 | $0.0756029 | 62 | 11,848 | 175,749 | 11,545 |
| Claude Code | 2 | Two examples | $0.0024300 | $0.0260677 | $0.0855542 | 64 | 13,086 | 187,402 | 13,432 |

## What reached the agent?

Both setups require manual testing. Public examples provide expected behavior only. A test report counts when the next metered model input contains the matching response. Missing usage also leaves the counts of tools and attachments incomplete.

| Agent | Setup | Checks | Automatic | Hidden failures | Reports seen | Required starting failure seen | Final pass seen |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Manual | 31 | 0 | 0 | 31 | 9/12 | 15/24 |
| Codex | Two examples | 33 | 0 | 0 | 32 | 9/12 | 11/24 |
| Claude Code | Manual | ≥40 | 0 | 0 | ≥38 | ≥12/12 | ≥18/24 |
| Claude Code | Two examples | 40 | 0 | 0 | 38 | 12/12 | 15/24 |

## When did examples reach the model?

Authorization is a project property that is identical for both setups. Only the experimental setup can show examples. The model must read the entire target before requesting tests or writing. The count of model inputs includes all later calls carrying the original examples. Their full token cost is already part of each attempt.

| Agent | Round | Setup | Authorized | Saw examples | Saw before a write | Model inputs with examples | Verified |
|---|---|---|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | 9 | 0 | 0 | 0 | 7/12 |
| Codex | 1 | Two examples | 9 | 6 | 6 | 24 | 5/12 |
| Codex | 2 | Manual | 9 | 0 | 0 | 0 | 6/12 |
| Codex | 2 | Two examples | 9 | 7 | 7 | 31 | 5/12 |
| Codex | Both | Manual | 18 | 0 | 0 | 0 | 13/24 |
| Codex | Both | Two examples | 18 | 13 | 13 | 55 | 10/24 |
| Claude Code | 1 | Manual | 9 | 0 | 0 | 0 | 8/12 |
| Claude Code | 1 | Two examples | 9 | 5 | 5 | 15 | 6/12 |
| Claude Code | 2 | Manual | 9 | 0 | 0 | 0 | 10/12 |
| Claude Code | 2 | Two examples | 9 | 5 | 5 | 20 | 9/12 |
| Claude Code | Both | Manual | 18 | 0 | 0 | 0 | 18/24 |
| Claude Code | Both | Two examples | 18 | 10 | 10 | 35 | 15/24 |

## Did the outcome change when examples were absent?

This additional breakdown groups attempts by what the experimental setup delivered. It cannot isolate the effect of showing examples. A difference on an unchanged input can reflect variation in earlier tool choices. Missing usage counts as a failed attempt.

| Agent | Examples | Matched tasks and rounds | Verified manual → experimental | Gained | Lost | Missing usage in either setup |
|---|---|---:|---:|---:|---:|---:|
| Codex | Seen | 13 | 5 → 5 | 3 | 3 | 0 |
| Codex | Absent | 11 | 8 → 5 | 0 | 3 | 0 |
| Claude Code | Seen | 10 | 7 → 5 | 0 | 2 | 1 |
| Claude Code | Absent | 14 | 11 → 10 | 0 | 1 | 0 |

## How often did the same setup change outcomes?

Each row compares the same twelve projects across rounds within one setup. Round two reversed the order, so cache histories can differ. Missing usage counts as failure and is also flagged separately. Repeated requests measure variation and do not constitute a retry within a session.

| Agent | Setup | Verified twice | First round only | Second round only | Neither | Missing usage in either round |
|---|---|---:|---:|---:|---:|---:|
| Codex | Manual | 4 | 3 | 2 | 3 | 0 |
| Codex | Two examples | 2 | 3 | 3 | 4 | 0 |
| Claude Code | Manual | 8 | 0 | 2 | 2 | 1 |
| Claude Code | Two examples | 6 | 0 | 3 | 3 | 0 |

## Why did deliveries fail?

Each attempt appears once. Missing usage takes priority, then an unfinished session, no save, a failed independent check and finally missing test reports. The CSV retains separate working and report flags.

| Agent | Setup | Missing usage | Incomplete | No save | Failed independent tests | Missing initial failure | Missing final pass | Verified |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Manual | 0 | 1 | 0 | 6 | 2 | 2 | 13 |
| Codex | Two examples | 0 | 4 | 4 | 3 | 1 | 2 | 10 |
| Claude Code | Manual | 1 | 2 | 0 | 3 | 0 | 0 | 18 |
| Claude Code | Two examples | 0 | 2 | 1 | 6 | 0 | 0 | 15 |

## Paired changes

Gains and losses count matched deliveries that changed. The pooled comparison needs both rounds to agree and to keep all matched working and verified repairs. A small effect or an inconclusive estimate cannot justify changing setup.

### All requests

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | All | 1 | Manual → Two examples | 7 → 5 of 12 | 2 / 4 | 1 / 3 | -48.01% | -44.19% | Miss |
| Codex | All | 2 | Manual → Two examples | 6 → 5 of 12 | 1 / 2 | 1 / 3 | -36.26% | -31.87% | Miss |
| Codex | All | Both | Manual → Two examples | 13 → 10 of 24 | 3 / 6 | 2 / 6 | -42.43% | -38.33% | Miss |
| Claude Code | All | 1 | Manual → Two examples | 8 → 6 of 12 | 0 / 2 | Unknown | — | — | Inconclusive |
| Claude Code | All | 2 | Manual → Two examples | 10 → 9 of 12 | 0 / 1 | 0 / 1 | -21.73% | -19.76% | Miss |
| Claude Code | All | Both | Manual → Two examples | 18 → 15 of 24 | 0 / 3 | Unknown | — | — | Inconclusive |

### Required test timing

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | Before and after | 1 | Manual → Two examples | 5 → 2 of 6 | 0 / 3 | 0 / 1 | -138.82% | -131.11% | Miss |
| Codex | Before and after | 2 | Manual → Two examples | 3 → 3 of 6 | 0 / 0 | 0 / 1 | -8.42% | -7.06% | Miss |
| Codex | Before and after | Both | Manual → Two examples | 8 → 5 of 12 | 0 / 3 | 0 / 2 | -62.35% | -59.11% | Miss |
| Codex | Final only | 1 | Manual → Two examples | 2 → 3 of 6 | 2 / 1 | 1 / 2 | 21.40% | 22.87% | Miss |
| Codex | Final only | 2 | Manual → Two examples | 3 → 2 of 6 | 1 / 2 | 1 / 2 | -77.51% | -69.28% | Miss |
| Codex | Final only | Both | Manual → Two examples | 5 → 5 of 12 | 3 / 3 | 2 / 4 | -18.13% | -14.24% | Inconclusive |
| Claude Code | Before and after | 1 | Manual → Two examples | 4 → 3 of 6 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
| Claude Code | Before and after | 2 | Manual → Two examples | 5 → 5 of 6 | 0 / 0 | 0 / 0 | 0.00% | 0.00% | Miss |
| Claude Code | Before and after | Both | Manual → Two examples | 9 → 8 of 12 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
| Claude Code | Final only | 1 | Manual → Two examples | 4 → 3 of 6 | 0 / 1 | Unknown | — | — | Inconclusive |
| Claude Code | Final only | 2 | Manual → Two examples | 5 → 4 of 6 | 0 / 1 | 0 / 1 | -50.49% | -46.58% | Miss |
| Claude Code | Final only | Both | Manual → Two examples | 9 → 7 of 12 | 0 / 2 | Unknown | — | — | Inconclusive |

### Request language

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | English | 1 | Manual → Two examples | 2 → 2 of 4 | 1 / 1 | 1 / 1 | -5.81% | -5.20% | Miss |
| Codex | English | 2 | Manual → Two examples | 3 → 1 of 4 | 0 / 2 | 0 / 2 | -245.91% | -233.65% | Miss |
| Codex | English | Both | Manual → Two examples | 5 → 3 of 8 | 1 / 3 | 1 / 3 | -83.81% | -80.30% | Miss |
| Codex | French | 1 | Manual → Two examples | 3 → 2 of 4 | 0 / 1 | 0 / 1 | -91.98% | -79.03% | Miss |
| Codex | French | 2 | Manual → Two examples | 1 → 1 of 4 | 0 / 0 | 0 / 1 | -31.81% | -22.14% | Miss |
| Codex | French | Both | Manual → Two examples | 4 → 3 of 8 | 0 / 1 | 0 / 2 | -73.16% | -61.02% | Miss |
| Codex | Spanish | 1 | Manual → Two examples | 2 → 1 of 4 | 1 / 2 | 0 / 1 | -61.18% | -66.91% | Miss |
| Codex | Spanish | 2 | Manual → Two examples | 2 → 3 of 4 | 1 / 0 | 1 / 0 | 38.24% | 37.32% | Meets this round only |
| Codex | Spanish | Both | Manual → Two examples | 4 → 4 of 8 | 2 / 2 | 1 / 1 | 13.28% | 11.47% | Inconclusive |
| Claude Code | English | 1 | Manual → Two examples | 2 → 2 of 4 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | English | 2 | Manual → Two examples | 4 → 3 of 4 | 0 / 1 | 0 / 1 | -37.57% | -34.87% | Miss |
| Claude Code | English | Both | Manual → Two examples | 6 → 5 of 8 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
| Claude Code | French | 1 | Manual → Two examples | 2 → 1 of 4 | 0 / 1 | Unknown | — | — | Inconclusive |
| Claude Code | French | 2 | Manual → Two examples | 2 → 2 of 4 | 0 / 0 | 0 / 0 | 0.47% | 0.19% | Miss |
| Claude Code | French | Both | Manual → Two examples | 4 → 3 of 8 | 0 / 1 | Unknown | — | — | Inconclusive |
| Claude Code | Spanish | 1 | Manual → Two examples | 4 → 3 of 4 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
| Claude Code | Spanish | 2 | Manual → Two examples | 4 → 4 of 4 | 0 / 0 | 0 / 0 | -29.81% | -26.18% | Miss |
| Claude Code | Spanish | Both | Manual → Two examples | 8 → 7 of 8 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
