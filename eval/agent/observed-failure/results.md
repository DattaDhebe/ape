# Testing saves after the agent sees a failure

[Study design](README.md) · [Explore the results](https://dattadhebe.github.io/ape/reporter/observed-failure.html) · [All attempts](../../../docs/reporter/observed-failure.csv)

Each agent attempted the same 6 projects twice per setup. Each attempt allowed up to eight calls, including corrections. A verified repair passed all independent tests and the agent received every required project test result. First and eventual passes coincide because there were no second attempts.

Prices are estimates in USD. Discounted reads cost 10% of fresh input. Full price treats every input token as fresh. The local model issued no bill. Negative savings mean higher cost per verified repair. A dash means no passes or missing usage. A ≥ sign marks the known minimum when a charge is missing.

## Accuracy and spending

| Agent | Round | Setup | Verified | Working | Calls | Tokens | Estimated spend | USD per verified | Full price per verified |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | 1/6 | 1 | 41 | 272,980 | $0.0747295 | $0.0747295 | $0.2978980 |
| Codex | 1 | After failure | 1/6 | 1 | 36 | 234,725 | $0.0623234 | $0.0623234 | $0.2538830 |
| Codex | 2 | Manual | 1/6 | 2 | 38 | 252,519 | $0.0709827 | $0.0709827 | $0.2762790 |
| Codex | 2 | After failure | 1/6 | 1 | 40 | 268,232 | $0.0719264 | $0.0719264 | $0.2916650 |
| Codex | Both | Manual | 2/12 | 3 | 79 | 525,499 | $0.1457122 | $0.0728561 | $0.2870885 |
| Codex | Both | After failure | 2/12 | 2 | 76 | 502,957 | $0.1342498 | $0.0671249 | $0.2727740 |
| Claude Code | 1 | Manual | 2/6 | 2 | 40 | 131,076 | $0.0655476 | $0.0327738 | $0.0781455 |
| Claude Code | 1 | After failure | 2/6 | 2 | 38 | 123,587 | $0.0633425 | $0.0316712 | $0.0739330 |
| Claude Code | 2 | Manual | 2/6 | 3 | 38 | 142,218 | $0.0908100 | $0.0454050 | $0.0930600 |
| Claude Code | 2 | After failure | 2/6 | 3 | 36 | 134,681 | $0.0890525 | $0.0445263 | $0.0889975 |
| Claude Code | Both | Manual | 4/12 | 5 | 78 | 273,294 | $0.1563576 | $0.0390894 | $0.0856028 |
| Claude Code | Both | After failure | 4/12 | 5 | 74 | 258,268 | $0.1523950 | $0.0380988 | $0.0814653 |

## Where spending changed

Each row covers one 6-session block. The first opening call starts cold. Later openings start the other 5 sessions. Follow-ups include every call after each opening, even for failed repairs. The three costs add to the discounted spend above. Counts describe follow-up calls only.

| Agent | Round | Setup | Cold USD | Later openings USD | Follow-ups USD | Calls | Fresh | Cached | Output |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | $0.0055790 | $0.0045460 | $0.0646045 | 35 | 10,584 | 221,725 | 7,962 |
| Codex | 1 | After failure | $0.0055790 | $0.0045460 | $0.0521984 | 30 | 9,370 | 186,604 | 6,042 |
| Codex | 2 | Manual | $0.0056560 | $0.0044570 | $0.0608697 | 32 | 10,367 | 201,867 | 7,579 |
| Codex | 2 | After failure | $0.0056560 | $0.0044570 | $0.0618134 | 34 | 10,142 | 217,914 | 7,470 |
| Claude Code | 1 | Manual | $0.0023260 | $0.0118638 | $0.0513578 | 34 | 9,046 | 100,718 | 8,060 |
| Claude Code | 1 | After failure | $0.0023260 | $0.0118638 | $0.0491527 | 32 | 8,780 | 93,807 | 7,748 |
| Claude Code | 2 | Manual | $0.0023970 | $0.0117968 | $0.0766162 | 32 | 8,885 | 105,792 | 14,288 |
| Claude Code | 2 | After failure | $0.0023970 | $0.0117968 | $0.0748587 | 30 | 8,619 | 98,717 | 14,092 |

## What reached the agent?

Manual checks remain available in all setups. The counts include repeated tests. Failed automatic runs after saves returned only the ordinary save acknowledgment. Test results count as seen only when a later model input includes the matching tool response. Incomplete metering can also hide tool use.

| Agent | Setup | Checks | Automatic | Hidden failures | Reports seen | Required starting failure seen | Final pass seen |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Manual | 19 | 0 | 0 | 19 | 6/6 | 2/12 |
| Codex | After failure | 22 | 5 | 2 | 19 | 4/6 | 3/12 |
| Claude Code | Manual | 17 | 0 | 0 | 17 | 4/6 | 6/12 |
| Claude Code | After failure | 17 | 4 | 0 | 17 | 4/6 | 6/12 |

## Why did deliveries fail?

Each attempt appears once. Missing usage takes priority, then an unfinished session, no save, a failed independent check and finally missing test reports. The CSV retains separate working and report flags.

| Agent | Setup | Missing usage | Incomplete | No save | Failed independent tests | Missing initial failure | Missing final pass | Verified |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Manual | 0 | 2 | 1 | 7 | 0 | 0 | 2 |
| Codex | After failure | 0 | 2 | 1 | 7 | 0 | 0 | 2 |
| Claude Code | Manual | 0 | 2 | 0 | 5 | 1 | 0 | 4 |
| Claude Code | After failure | 0 | 2 | 0 | 5 | 1 | 0 | 4 |

## Did the agent see a result in time?

Eligible sessions had a confirmed failure before the first write request. Only the experimental setup can enable automatic tests. The host can accept zero, one or multiple saves. The last column counts reports credited only by the earlier method of grouping identical results across turns. It does not affect the main score.

The two scores use the same attempts and costs. Only the method for matching tool results changes. The grouped score is a sensitivity check. See the [receipt rules](README.md#counting-a-verified-repair).

| Agent | Round | Setup | Eligible | Enabled | Saw automatic pass | Verified | Grouped score | Changed grades | Reports only grouped |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | 3 | 0 | 0 | 1 | 1 | 0 | 0 |
| Codex | 1 | After failure | 2 | 2 | 1 | 1 | 1 | 0 | 0 |
| Codex | 2 | Manual | 3 | 0 | 0 | 1 | 1 | 0 | 0 |
| Codex | 2 | After failure | 2 | 2 | 2 | 1 | 1 | 0 | 0 |
| Codex | Both | Manual | 6 | 0 | 0 | 2 | 2 | 0 | 0 |
| Codex | Both | After failure | 4 | 4 | 3 | 2 | 2 | 0 | 0 |
| Claude Code | 1 | Manual | 2 | 0 | 0 | 2 | 2 | 0 | 0 |
| Claude Code | 1 | After failure | 2 | 2 | 2 | 2 | 2 | 0 | 0 |
| Claude Code | 2 | Manual | 2 | 0 | 0 | 2 | 2 | 0 | 0 |
| Claude Code | 2 | After failure | 2 | 2 | 2 | 2 | 2 | 0 | 0 |
| Claude Code | Both | Manual | 4 | 0 | 0 | 4 | 4 | 0 | 0 |
| Claude Code | Both | After failure | 4 | 4 | 4 | 4 | 4 | 0 | 0 |

## How much spending came after the first eligible save?

This additional analysis uses only recorded manual sessions. It counts all calls after the first successful save where the agent had seen the starting failure before its first write request. It excludes the call issuing the save and gives zero credit for sessions without an eligible save.

The percentages are shares of total baseline spend. They bound what removing these later calls alone could save if earlier calls, prices, cache reuse and success counts stayed fixed. Some later calls were essential for correctness. This calculation does not affect the study decision.

| Agent | Round | Later calls | Later tokens | Spend share with discounted reads | Spend share at full price |
|---|---|---:|---:|---:|---:|
| Codex | 1 | 6 | 46,413 | 16.35% | 17.09% |
| Codex | 2 | 10 | 78,698 | 28.74% | 31.09% |
| Codex | Both | 16 | 125,111 | 22.39% | 23.83% |
| Claude Code | 1 | 4 | 14,723 | 7.00% | 10.72% |
| Claude Code | 2 | 4 | 14,976 | 4.87% | 9.02% |
| Claude Code | Both | 8 | 29,699 | 5.76% | 9.80% |

## Paired changes

Gains and losses count matched deliveries that changed. The pooled comparison needs both rounds to agree and to keep all matched working and verified repairs. A small effect or an inconclusive estimate cannot justify changing setup.

### All requests

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | All | 1 | Manual → After failure | 1 → 1 of 6 | 1 / 1 | 1 / 1 | 16.60% | 14.78% | Miss |
| Codex | All | 2 | Manual → After failure | 1 → 1 of 6 | 0 / 0 | 0 / 1 | -1.33% | -5.57% | Miss |
| Codex | All | Both | Manual → After failure | 2 → 2 of 12 | 1 / 1 | 1 / 2 | 7.87% | 4.99% | Inconclusive |
| Claude Code | All | 1 | Manual → After failure | 2 → 2 of 6 | 0 / 0 | 0 / 0 | 3.36% | 5.39% | Miss |
| Claude Code | All | 2 | Manual → After failure | 2 → 2 of 6 | 0 / 0 | 0 / 0 | 1.94% | 4.37% | Miss |
| Claude Code | All | Both | Manual → After failure | 4 → 4 of 12 | 0 / 0 | 0 / 0 | 2.53% | 4.83% | Miss |

### Required test timing

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | Before and after | 1 | Manual → After failure | 1 → 1 of 3 | 1 / 1 | 1 / 1 | 26.64% | 31.02% | Miss |
| Codex | Before and after | 2 | Manual → After failure | 1 → 1 of 3 | 0 / 0 | 0 / 1 | 15.25% | 14.86% | Miss |
| Codex | Before and after | Both | Manual → After failure | 2 → 2 of 6 | 1 / 1 | 1 / 2 | 21.25% | 22.85% | Miss |
| Codex | Final only | 1 | Manual → After failure | 0 → 0 of 3 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | Final only | 2 | Manual → After failure | 0 → 0 of 3 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | Final only | Both | Manual → After failure | 0 → 0 of 6 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Before and after | 1 | Manual → After failure | 2 → 2 of 3 | 0 / 0 | 0 / 0 | 6.88% | 10.69% | Miss |
| Claude Code | Before and after | 2 | Manual → After failure | 2 → 2 of 3 | 0 / 0 | 0 / 0 | 7.48% | 13.69% | Miss |
| Claude Code | Before and after | Both | Manual → After failure | 4 → 4 of 6 | 0 / 0 | 0 / 0 | 7.13% | 11.98% | Miss |
| Claude Code | Final only | 1 | Manual → After failure | 0 → 0 of 3 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Final only | 2 | Manual → After failure | 0 → 0 of 3 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Final only | Both | Manual → After failure | 0 → 0 of 6 | 0 / 0 | 0 / 0 | — | — | Inconclusive |

### Request language

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | English | 1 | Manual → After failure | 0 → 1 of 2 | 1 / 0 | 1 / 0 | — | — | Inconclusive |
| Codex | English | 2 | Manual → After failure | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 12.57% | 3.45% | Miss |
| Codex | English | Both | Manual → After failure | 1 → 2 of 4 | 1 / 0 | 1 / 0 | 51.49% | 48.60% | Inconclusive |
| Codex | French | 1 | Manual → After failure | 0 → 0 of 2 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | French | 2 | Manual → After failure | 0 → 0 of 2 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | French | Both | Manual → After failure | 0 → 0 of 4 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | Spanish | 1 | Manual → After failure | 1 → 0 of 2 | 0 / 1 | 0 / 1 | — | — | Inconclusive |
| Codex | Spanish | 2 | Manual → After failure | 0 → 0 of 2 | 0 / 0 | 0 / 1 | — | — | Inconclusive |
| Codex | Spanish | Both | Manual → After failure | 1 → 0 of 4 | 0 / 1 | 0 / 2 | — | — | Inconclusive |
| Claude Code | English | 1 | Manual → After failure | 0 → 0 of 2 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | English | 2 | Manual → After failure | 0 → 0 of 2 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | English | Both | Manual → After failure | 0 → 0 of 4 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | French | 1 | Manual → After failure | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 6.00% | 9.43% | Miss |
| Claude Code | French | 2 | Manual → After failure | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 1.26% | 3.96% | Miss |
| Claude Code | French | Both | Manual → After failure | 2 → 2 of 4 | 0 / 0 | 0 / 0 | 2.48% | 5.66% | Miss |
| Claude Code | Spanish | 1 | Manual → After failure | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 6.31% | 9.82% | Miss |
| Claude Code | Spanish | 2 | Manual → After failure | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 7.00% | 11.08% | Miss |
| Claude Code | Spanish | Both | Manual → After failure | 2 → 2 of 4 | 0 / 0 | 0 / 0 | 6.63% | 10.41% | Miss |
