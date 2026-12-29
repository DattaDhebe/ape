# Cost per verified repair after automatic test reports

[Study design](README.md) · [Explore the results](https://dattadhebe.github.io/ape/reporter/combined-checks.html) · [All attempts](../../../docs/reporter/combined-checks.csv)

Each agent attempted the same six projects twice per setup. Each attempt allowed up to eight calls, including corrections. A verified repair passed all independent tests and the agent received every required project test result. First and eventual passes coincide because there were no second attempts.

Prices are estimates in USD. Discounted reads cost 10% of fresh input. Full price treats every input token as fresh. The local model issued no bill. Negative savings mean higher cost per verified repair. A dash means no passes or missing usage. A ≥ sign marks the known minimum when a charge is missing.

## Accuracy and spending

| Agent | Round | Setup | Verified | Working | Calls | Tokens | Estimated spend | USD per verified | Full price per verified |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | 4/6 | 5 | 35 | 215,288 | $0.0528842 | $0.0132210 | $0.0578210 |
| Codex | 1 | On save | 4/6 | 5 | 30 | 189,168 | $0.0583731 | $0.0145933 | $0.0528840 |
| Codex | 2 | Manual | 3/6 | 5 | 32 | 193,322 | $0.0492731 | $0.0164244 | $0.0695217 |
| Codex | 2 | On save | 5/6 | 6 | 27 | 159,341 | $0.0394379 | $0.0078876 | $0.0341566 |
| Codex | Both | Manual | 7/12 | 10 | 67 | 408,610 | $0.1021573 | $0.0145939 | $0.0628356 |
| Codex | Both | On save | 9/12 | 11 | 57 | 348,509 | $0.0978110 | $0.0108679 | $0.0424799 |
| Codex | 1 | Read + save | 3/6 | 3 | 31 | 191,235 | $0.0519120 | $0.0173040 | $0.0696330 |
| Codex | 2 | Read + save | 4/6 | 4 | 30 | 184,528 | $0.0507646 | $0.0126912 | $0.0504925 |
| Codex | Both | Read + save | 7/12 | 7 | 61 | 375,763 | $0.1026766 | $0.0146681 | $0.0586956 |
| Claude Code | 1 | Manual | 2/6 | 5 | 35 | 103,797 | $0.0507369 | $0.0253685 | $0.0612600 |
| Claude Code | 1 | On save | 2/6 | 5 | 30 | 87,482 | $0.0473798 | $0.0236899 | $0.0526690 |
| Claude Code | 2 | Manual | 4/6 | 6 | 34 | 98,050 | $0.0445990 | $0.0111497 | $0.0281463 |
| Claude Code | 2 | On save | 4/6 | 6 | 28 | 78,234 | $0.0407643 | $0.0101911 | $0.0229740 |
| Claude Code | Both | Manual | 6/12 | 11 | 69 | 201,847 | $0.0953359 | $0.0158893 | $0.0391842 |
| Claude Code | Both | On save | 6/12 | 11 | 58 | 165,716 | $0.0881441 | $0.0146907 | $0.0328723 |
| Claude Code | 1 | Read + save | 5/6 | 6 | 28 | 78,029 | $0.0414176 | $0.0082835 | $0.0184852 |
| Claude Code | 2 | Read + save | 4/6 | 5 | 33 | 100,530 | $0.0540960 | $0.0135240 | $0.0303945 |
| Claude Code | Both | Read + save | 9/12 | 11 | 61 | 178,559 | $0.0955136 | $0.0106126 | $0.0237782 |

## Where spending changed

Each row covers one six-session block. The first opening call starts cold. Later openings start the other five sessions. Follow-ups include every call after each opening, even for failed repairs. The three costs add to the discounted spend above. Counts describe follow-up calls only.

| Agent | Round | Setup | Cold USD | Later openings USD | Follow-ups USD | Calls | Fresh | Cached | Output |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | Manual | $0.0055610 | $0.0043390 | $0.0429842 | 29 | 5,740 | 171,962 | 5,012 |
| Codex | 1 | On save | $0.0055610 | $0.0043390 | $0.0484731 | 24 | 5,537 | 143,921 | 7,136 |
| Codex | 2 | Manual | $0.0055560 | $0.0043440 | $0.0393731 | 26 | 5,256 | 150,731 | 4,761 |
| Codex | 2 | On save | $0.0055560 | $0.0043440 | $0.0295379 | 21 | 3,594 | 119,679 | 3,494 |
| Codex | 1 | Read + save | $0.0055610 | $0.0043390 | $0.0420120 | 25 | 4,923 | 148,170 | 5,568 |
| Codex | 2 | Read + save | $0.0055560 | $0.0043440 | $0.0408646 | 24 | 4,714 | 141,746 | 5,494 |
| Claude Code | 1 | Manual | $0.0023290 | $0.0117175 | $0.0366904 | 29 | 5,117 | 79,654 | 5,902 |
| Claude Code | 1 | On save | $0.0023290 | $0.0117175 | $0.0333333 | 24 | 4,452 | 64,293 | 5,613 |
| Claude Code | 2 | Manual | $0.0023670 | $0.0116795 | $0.0305525 | 28 | 4,985 | 75,435 | 4,506 |
| Claude Code | 2 | On save | $0.0023670 | $0.0116795 | $0.0267178 | 22 | 4,187 | 56,708 | 4,215 |
| Claude Code | 1 | Read + save | $0.0023290 | $0.0117175 | $0.0273711 | 22 | 3,874 | 56,571 | 4,460 |
| Claude Code | 2 | Read + save | $0.0023670 | $0.0116795 | $0.0400495 | 27 | 5,854 | 74,875 | 6,677 |

## What reached the agent?

Manual checks remain available in all setups. The counts include repeated tests. Failed automatic runs after saves returned only the ordinary save acknowledgment. Test results count as seen only when a later model input includes the matching tool response. Incomplete metering can also hide tool use.

| Agent | Setup | Checks | Automatic | Hidden failures | Reports seen | Required starting failure seen | Final pass seen |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Manual | 14 | 0 | 0 | 14 | 4/6 | 8/12 |
| Codex | On save | 19 | 13 | 2 | 17 | 4/6 | 11/12 |
| Codex | Read + save | 33 | 29 | 13 | 20 | 6/6 | 7/12 |
| Claude Code | Manual | 17 | 0 | 0 | 17 | 1/6 | 11/12 |
| Claude Code | On save | 22 | 16 | 5 | 17 | 1/6 | 11/12 |
| Claude Code | Read + save | 31 | 25 | 6 | 25 | 4/6 | 11/12 |

## Paired changes

Gains and losses count matched deliveries that changed. The pooled comparison needs both rounds to agree and to keep all matched working and verified repairs. A small effect or an inconclusive estimate cannot justify changing setup.

### All requests

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | All | 1 | Manual → On save | 4 → 4 of 6 | 1 / 1 | 1 / 1 | -10.38% | 8.54% | Miss |
| Codex | All | 2 | Manual → On save | 3 → 5 of 6 | 2 / 0 | 1 / 0 | 51.98% | 50.87% | Meets pilot criteria |
| Codex | All | Both | Manual → On save | 7 → 9 of 12 | 3 / 1 | 2 / 1 | 25.53% | 32.40% | Inconclusive |
| Codex | All | 1 | Manual → Read + save | 4 → 3 of 6 | 1 / 2 | 1 / 3 | -30.88% | -20.43% | Miss |
| Codex | All | 2 | Manual → Read + save | 3 → 4 of 6 | 2 / 1 | 0 / 1 | 22.73% | 27.37% | Miss |
| Codex | All | Both | Manual → Read + save | 7 → 7 of 12 | 3 / 3 | 1 / 4 | -0.51% | 6.59% | Inconclusive |
| Codex | All | 1 | On save → Read + save | 4 → 3 of 6 | 0 / 1 | 0 / 2 | -18.58% | -31.67% | Miss |
| Codex | All | 2 | On save → Read + save | 5 → 4 of 6 | 1 / 2 | 0 / 2 | -60.90% | -47.83% | Miss |
| Codex | All | Both | On save → Read + save | 9 → 7 of 12 | 1 / 3 | 0 / 4 | -34.97% | -38.17% | Miss |
| Claude Code | All | 1 | Manual → On save | 2 → 2 of 6 | 0 / 0 | 0 / 0 | 6.62% | 14.02% | Miss |
| Claude Code | All | 2 | Manual → On save | 4 → 4 of 6 | 0 / 0 | 0 / 0 | 8.60% | 18.38% | Miss |
| Claude Code | All | Both | Manual → On save | 6 → 6 of 12 | 0 / 0 | 0 / 0 | 7.54% | 16.11% | Miss |
| Claude Code | All | 1 | Manual → Read + save | 2 → 5 of 6 | 3 / 0 | 1 / 0 | 67.35% | 69.83% | Meets pilot criteria |
| Claude Code | All | 2 | Manual → Read + save | 4 → 4 of 6 | 1 / 1 | 0 / 1 | -21.29% | -7.99% | Miss |
| Claude Code | All | Both | Manual → Read + save | 6 → 9 of 12 | 4 / 1 | 1 / 1 | 33.21% | 39.32% | Inconclusive |
| Claude Code | All | 1 | On save → Read + save | 2 → 5 of 6 | 3 / 0 | 1 / 0 | 65.03% | 64.90% | Meets pilot criteria |
| Claude Code | All | 2 | On save → Read + save | 4 → 4 of 6 | 1 / 1 | 0 / 1 | -32.70% | -32.30% | Miss |
| Claude Code | All | Both | On save → Read + save | 6 → 9 of 12 | 4 / 1 | 1 / 1 | 27.76% | 27.66% | Inconclusive |

### Required test timing

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | Before and after | 1 | Manual → On save | 1 → 2 of 3 | 1 / 0 | 1 / 0 | 63.05% | 62.94% | Meets pilot criteria |
| Codex | Before and after | 2 | Manual → On save | 1 → 2 of 3 | 1 / 0 | 0 / 0 | 55.70% | 56.31% | Meets pilot criteria |
| Codex | Before and after | Both | Manual → On save | 2 → 4 of 6 | 2 / 0 | 1 / 0 | 60.09% | 59.90% | Meets pilot criteria |
| Codex | Final only | 1 | Manual → On save | 3 → 2 of 3 | 0 / 1 | 0 / 1 | -160.46% | -71.22% | Miss |
| Codex | Final only | 2 | Manual → On save | 2 → 3 of 3 | 1 / 0 | 1 / 0 | 51.48% | 49.59% | Meets pilot criteria |
| Codex | Final only | Both | Manual → On save | 5 → 5 of 6 | 1 / 1 | 1 / 1 | -15.18% | 4.85% | Inconclusive |
| Codex | Before and after | 1 | Manual → Read + save | 1 → 2 of 3 | 1 / 0 | 1 / 1 | 65.16% | 65.60% | Miss |
| Codex | Before and after | 2 | Manual → Read + save | 1 → 3 of 3 | 2 / 0 | 0 / 0 | 72.37% | 72.90% | Meets pilot criteria |
| Codex | Before and after | Both | Manual → Read + save | 2 → 5 of 6 | 3 / 0 | 1 / 1 | 70.00% | 70.19% | Inconclusive |
| Codex | Final only | 1 | Manual → Read + save | 3 → 1 of 3 | 0 / 2 | 0 / 2 | -342.62% | -255.41% | Miss |
| Codex | Final only | 2 | Manual → Read + save | 2 → 1 of 3 | 0 / 1 | 0 / 1 | -140.23% | -129.11% | Miss |
| Codex | Final only | Both | Manual → Read + save | 5 → 2 of 6 | 0 / 3 | 0 / 3 | -229.11% | -191.35% | Miss |
| Codex | Before and after | 1 | On save → Read + save | 2 → 2 of 3 | 0 / 0 | 0 / 1 | 5.70% | 7.17% | Miss |
| Codex | Before and after | 2 | On save → Read + save | 2 → 3 of 3 | 1 / 0 | 0 / 0 | 37.65% | 37.98% | Meets pilot criteria |
| Codex | Before and after | Both | On save → Read + save | 4 → 5 of 6 | 1 / 0 | 0 / 1 | 24.83% | 25.66% | Inconclusive |
| Codex | Final only | 1 | On save → Read + save | 2 → 1 of 3 | 0 / 1 | 0 / 1 | -69.94% | -107.57% | Miss |
| Codex | Final only | 2 | On save → Read + save | 3 → 1 of 3 | 0 / 2 | 0 / 2 | -395.16% | -354.50% | Miss |
| Codex | Final only | Both | On save → Read + save | 5 → 2 of 6 | 0 / 3 | 0 / 3 | -185.74% | -206.20% | Miss |
| Claude Code | Before and after | 1 | Manual → On save | 0 → 0 of 3 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Before and after | 2 | Manual → On save | 1 → 1 of 3 | 0 / 0 | 0 / 0 | 8.05% | 17.23% | Miss |
| Claude Code | Before and after | Both | Manual → On save | 1 → 1 of 6 | 0 / 0 | 0 / 0 | 8.55% | 17.53% | Inconclusive |
| Claude Code | Final only | 1 | Manual → On save | 2 → 2 of 3 | 0 / 0 | 0 / 0 | 4.23% | 9.86% | Miss |
| Claude Code | Final only | 2 | Manual → On save | 3 → 3 of 3 | 0 / 0 | 0 / 0 | 9.39% | 20.17% | Miss |
| Claude Code | Final only | Both | Manual → On save | 5 → 5 of 6 | 0 / 0 | 0 / 0 | 6.36% | 14.27% | Miss |
| Claude Code | Before and after | 1 | Manual → Read + save | 0 → 2 of 3 | 2 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Before and after | 2 | Manual → Read + save | 1 → 2 of 3 | 1 / 0 | 0 / 0 | 50.51% | 55.18% | Meets pilot criteria |
| Claude Code | Before and after | Both | Manual → Read + save | 1 → 4 of 6 | 3 / 0 | 0 / 0 | 75.64% | 77.77% | Inconclusive |
| Claude Code | Final only | 1 | Manual → Read + save | 2 → 3 of 3 | 1 / 0 | 1 / 0 | 54.77% | 58.95% | Meets pilot criteria |
| Claude Code | Final only | 2 | Manual → Read + save | 3 → 2 of 3 | 0 / 1 | 0 / 1 | -130.91% | -105.16% | Miss |
| Claude Code | Final only | Both | Manual → Read + save | 5 → 5 of 6 | 1 / 1 | 1 / 1 | -3.40% | 6.26% | Inconclusive |
| Claude Code | Before and after | 1 | On save → Read + save | 0 → 2 of 3 | 2 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Before and after | 2 | On save → Read + save | 1 → 2 of 3 | 1 / 0 | 0 / 0 | 46.17% | 45.85% | Meets pilot criteria |
| Claude Code | Before and after | Both | On save → Read + save | 1 → 4 of 6 | 3 / 0 | 0 / 0 | 73.36% | 73.04% | Inconclusive |
| Claude Code | Final only | 1 | On save → Read + save | 2 → 3 of 3 | 1 / 0 | 1 / 0 | 52.77% | 54.46% | Meets pilot criteria |
| Claude Code | Final only | 2 | On save → Read + save | 3 → 2 of 3 | 0 / 1 | 0 / 1 | -154.85% | -157.00% | Miss |
| Claude Code | Final only | Both | On save → Read + save | 5 → 5 of 6 | 1 / 1 | 1 / 1 | -10.43% | -9.35% | Inconclusive |

### Request language

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | English | 1 | Manual → On save | 1 → 1 of 2 | 1 / 1 | 1 / 1 | 5.20% | 30.24% | Miss |
| Codex | English | 2 | Manual → On save | 0 → 2 of 2 | 2 / 0 | 1 / 0 | — | — | Inconclusive |
| Codex | English | Both | Manual → On save | 1 → 3 of 4 | 3 / 1 | 2 / 1 | 72.10% | 74.66% | Inconclusive |
| Codex | French | 1 | Manual → On save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 19.74% | 20.23% | Miss |
| Codex | French | 2 | Manual → On save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 18.49% | 19.72% | Miss |
| Codex | French | Both | Manual → On save | 4 → 4 of 4 | 0 / 0 | 0 / 0 | 19.12% | 19.98% | Miss |
| Codex | Spanish | 1 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | -65.46% | -26.16% | Miss |
| Codex | Spanish | 2 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 10.15% | 18.17% | Miss |
| Codex | Spanish | Both | Manual → On save | 2 → 2 of 4 | 0 / 0 | 0 / 0 | -23.96% | -5.13% | Inconclusive |
| Codex | English | 1 | Manual → Read + save | 1 → 1 of 2 | 1 / 1 | 1 / 1 | 29.30% | 30.89% | Miss |
| Codex | English | 2 | Manual → Read + save | 0 → 1 of 2 | 1 / 0 | 0 / 0 | — | — | Inconclusive |
| Codex | English | Both | Manual → Read + save | 1 → 2 of 4 | 2 / 1 | 1 / 1 | 66.24% | 64.30% | Inconclusive |
| Codex | French | 1 | Manual → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 18.31% | 19.89% | Miss |
| Codex | French | 2 | Manual → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 17.36% | 19.42% | Miss |
| Codex | French | Both | Manual → Read + save | 4 → 4 of 4 | 0 / 0 | 0 / 0 | 17.84% | 19.66% | Miss |
| Codex | Spanish | 1 | Manual → Read + save | 1 → 0 of 2 | 0 / 1 | 0 / 2 | — | — | Inconclusive |
| Codex | Spanish | 2 | Manual → Read + save | 1 → 1 of 2 | 1 / 1 | 0 / 1 | -57.30% | -36.34% | Miss |
| Codex | Spanish | Both | Manual → Read + save | 2 → 1 of 4 | 1 / 2 | 0 / 3 | -215.58% | -158.71% | Inconclusive |
| Codex | English | 1 | On save → Read + save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 25.42% | 0.93% | Miss |
| Codex | English | 2 | On save → Read + save | 2 → 1 of 2 | 0 / 1 | 0 / 1 | -84.46% | -77.33% | Miss |
| Codex | English | Both | On save → Read + save | 3 → 2 of 4 | 0 / 1 | 0 / 1 | -20.97% | -40.85% | Inconclusive |
| Codex | French | 1 | On save → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | -1.77% | -0.44% | Miss |
| Codex | French | 2 | On save → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | -1.38% | -0.37% | Miss |
| Codex | French | Both | On save → Read + save | 4 → 4 of 4 | 0 / 0 | 0 / 0 | -1.58% | -0.40% | Miss |
| Codex | Spanish | 1 | On save → Read + save | 1 → 0 of 2 | 0 / 1 | 0 / 2 | — | — | Inconclusive |
| Codex | Spanish | 2 | On save → Read + save | 1 → 1 of 2 | 1 / 1 | 0 / 1 | -75.07% | -66.62% | Miss |
| Codex | Spanish | Both | On save → Read + save | 2 → 1 of 4 | 1 / 2 | 0 / 3 | -154.57% | -146.08% | Inconclusive |
| Claude Code | English | 1 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 9.30% | 20.23% | Miss |
| Claude Code | English | 2 | Manual → On save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 7.27% | 18.65% | Miss |
| Claude Code | English | Both | Manual → On save | 3 → 3 of 4 | 0 / 0 | 0 / 0 | 8.23% | 19.38% | Miss |
| Claude Code | French | 1 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 8.28% | 16.75% | Miss |
| Claude Code | French | 2 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 8.28% | 16.75% | Miss |
| Claude Code | French | Both | Manual → On save | 2 → 2 of 4 | 0 / 0 | 0 / 0 | 8.28% | 16.75% | Miss |
| Claude Code | Spanish | 1 | Manual → On save | 0 → 0 of 2 | 0 / 0 | 0 / 0 | — | — | Inconclusive |
| Claude Code | Spanish | 2 | Manual → On save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 10.42% | 20.65% | Miss |
| Claude Code | Spanish | Both | Manual → On save | 1 → 1 of 4 | 0 / 0 | 0 / 0 | 6.23% | 12.58% | Inconclusive |
| Claude Code | English | 1 | Manual → Read + save | 1 → 2 of 2 | 1 / 0 | 0 / 0 | 53.61% | 59.63% | Meets pilot criteria |
| Claude Code | English | 2 | Manual → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | 0.66% | 15.21% | Miss |
| Claude Code | English | Both | Manual → Read + save | 3 → 4 of 4 | 1 / 0 | 0 / 0 | 27.81% | 37.81% | Inconclusive |
| Claude Code | French | 1 | Manual → Read + save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 7.23% | 16.32% | Miss |
| Claude Code | French | 2 | Manual → Read + save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | 7.23% | 16.32% | Miss |
| Claude Code | French | Both | Manual → Read + save | 2 → 2 of 4 | 0 / 0 | 0 / 0 | 7.23% | 16.32% | Miss |
| Claude Code | Spanish | 1 | Manual → Read + save | 0 → 2 of 2 | 2 / 0 | 1 / 0 | — | — | Inconclusive |
| Claude Code | Spanish | 2 | Manual → Read + save | 1 → 1 of 2 | 1 / 1 | 0 / 1 | -84.05% | -72.24% | Miss |
| Claude Code | Spanish | Both | Manual → Read + save | 1 → 3 of 4 | 3 / 1 | 1 / 1 | 62.93% | 64.30% | Inconclusive |
| Claude Code | English | 1 | On save → Read + save | 1 → 2 of 2 | 1 / 0 | 0 / 0 | 48.85% | 49.39% | Meets pilot criteria |
| Claude Code | English | 2 | On save → Read + save | 2 → 2 of 2 | 0 / 0 | 0 / 0 | -7.13% | -4.23% | Miss |
| Claude Code | English | Both | On save → Read + save | 3 → 4 of 4 | 1 / 0 | 0 / 0 | 21.34% | 22.86% | Inconclusive |
| Claude Code | French | 1 | On save → Read + save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | -1.14% | -0.51% | Miss |
| Claude Code | French | 2 | On save → Read + save | 1 → 1 of 2 | 0 / 0 | 0 / 0 | -1.14% | -0.51% | Miss |
| Claude Code | French | Both | On save → Read + save | 2 → 2 of 4 | 0 / 0 | 0 / 0 | -1.14% | -0.51% | Miss |
| Claude Code | Spanish | 1 | On save → Read + save | 0 → 2 of 2 | 2 / 0 | 1 / 0 | — | — | Inconclusive |
| Claude Code | Spanish | 2 | On save → Read + save | 1 → 1 of 2 | 1 / 1 | 0 / 1 | -105.46% | -117.08% | Miss |
| Claude Code | Spanish | Both | On save → Read + save | 1 → 3 of 4 | 3 / 1 | 1 / 1 | 60.47% | 59.16% | Inconclusive |

### Sensitivity to the two English projects

| Agent | Projects | Round | Change | Verified before → after | Gained / lost | Working gained / lost | Savings | Full price | Decision |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| Codex | Without 01 | 1 | Manual → On save | 4 → 3 of 5 | 0 / 1 | 0 / 1 | -75.31% | -32.67% | Miss |
| Codex | Without 01 | 2 | Manual → On save | 3 → 4 of 5 | 1 / 0 | 1 / 0 | 41.77% | 40.91% | Meets pilot criteria |
| Codex | Without 01 | Both | Manual → On save | 7 → 7 of 10 | 1 / 1 | 1 / 1 | -2.23% | 10.74% | Inconclusive |
| Codex | Without 04 | 1 | Manual → On save | 3 → 4 of 5 | 1 / 0 | 1 / 0 | 23.41% | 30.15% | Miss |
| Codex | Without 04 | 2 | Manual → On save | 3 → 4 of 5 | 1 / 0 | 0 / 0 | 34.27% | 36.74% | Meets pilot criteria |
| Codex | Without 04 | Both | Manual → On save | 6 → 8 of 10 | 2 / 0 | 1 / 0 | 28.36% | 33.21% | Inconclusive |
| Codex | Without 01 | 1 | Manual → Read + save | 4 → 2 of 5 | 0 / 2 | 0 / 3 | -137.60% | -104.60% | Miss |
| Codex | Without 01 | 2 | Manual → Read + save | 3 → 3 of 5 | 1 / 1 | 0 / 1 | -8.21% | -0.61% | Miss |
| Codex | Without 01 | Both | Manual → Read + save | 7 → 5 of 10 | 1 / 3 | 0 / 4 | -58.27% | -42.05% | Miss |
| Codex | Without 04 | 1 | Manual → Read + save | 3 → 3 of 5 | 1 / 1 | 1 / 2 | 3.81% | 11.75% | Miss |
| Codex | Without 04 | 2 | Manual → Read + save | 3 → 4 of 5 | 2 / 1 | 0 / 1 | 14.00% | 23.62% | Miss |
| Codex | Without 04 | Both | Manual → Read + save | 6 → 7 of 10 | 3 / 2 | 1 / 3 | 10.33% | 18.95% | Miss |
| Codex | Without 01 | 1 | On save → Read + save | 3 → 2 of 5 | 0 / 1 | 0 / 2 | -35.53% | -54.21% | Miss |
| Codex | Without 01 | 2 | On save → Read + save | 4 → 3 of 5 | 1 / 2 | 0 / 2 | -85.83% | -70.27% | Miss |
| Codex | Without 01 | Both | On save → Read + save | 7 → 5 of 10 | 1 / 3 | 0 / 4 | -54.82% | -59.14% | Miss |
| Codex | Without 04 | 1 | On save → Read + save | 4 → 3 of 5 | 0 / 1 | 0 / 2 | -25.59% | -26.34% | Miss |
| Codex | Without 04 | 2 | On save → Read + save | 4 → 4 of 5 | 1 / 1 | 0 / 1 | -30.85% | -20.75% | Miss |
| Codex | Without 04 | Both | On save → Read + save | 8 → 7 of 10 | 1 / 2 | 0 / 3 | -25.18% | -21.35% | Miss |
| Claude Code | Without 01 | 1 | Manual → On save | 2 → 2 of 5 | 0 / 0 | 0 / 0 | 5.63% | 12.89% | Miss |
| Claude Code | Without 01 | 2 | Manual → On save | 3 → 3 of 5 | 0 / 0 | 0 / 0 | 8.47% | 18.25% | Miss |
| Claude Code | Without 01 | Both | Manual → On save | 5 → 5 of 10 | 0 / 0 | 0 / 0 | 6.92% | 15.37% | Miss |
| Claude Code | Without 04 | 1 | Manual → On save | 1 → 1 of 5 | 0 / 0 | 0 / 0 | 6.87% | 13.49% | Miss |
| Claude Code | Without 04 | 2 | Manual → On save | 3 → 3 of 5 | 0 / 0 | 0 / 0 | 9.17% | 18.40% | Miss |
| Claude Code | Without 04 | Both | Manual → On save | 4 → 4 of 10 | 0 / 0 | 0 / 0 | 7.94% | 15.83% | Miss |
| Claude Code | Without 01 | 1 | Manual → Read + save | 2 → 4 of 5 | 2 / 0 | 1 / 0 | 59.82% | 62.58% | Meets pilot criteria |
| Claude Code | Without 01 | 2 | Manual → Read + save | 3 → 3 of 5 | 1 / 1 | 0 / 1 | -25.42% | -12.52% | Miss |
| Claude Code | Without 01 | Both | Manual → Read + save | 5 → 7 of 10 | 3 / 1 | 1 / 1 | 28.02% | 34.08% | Inconclusive |
| Claude Code | Without 04 | 1 | Manual → Read + save | 1 → 4 of 5 | 3 / 0 | 1 / 0 | 80.02% | 81.35% | Meets pilot criteria |
| Claude Code | Without 04 | 2 | Manual → Read + save | 3 → 3 of 5 | 1 / 1 | 0 / 1 | -24.99% | -11.69% | Miss |
| Claude Code | Without 04 | Both | Manual → Read + save | 4 → 7 of 10 | 4 / 1 | 1 / 1 | 42.39% | 47.28% | Inconclusive |
| Claude Code | Without 01 | 1 | On save → Read + save | 2 → 4 of 5 | 2 / 0 | 1 / 0 | 57.42% | 57.05% | Meets pilot criteria |
| Claude Code | Without 01 | 2 | On save → Read + save | 3 → 3 of 5 | 1 / 1 | 0 / 1 | -37.03% | -37.63% | Miss |
| Claude Code | Without 01 | Both | On save → Read + save | 5 → 7 of 10 | 3 / 1 | 1 / 1 | 22.67% | 22.11% | Inconclusive |
| Claude Code | Without 04 | 1 | On save → Read + save | 1 → 4 of 5 | 3 / 0 | 1 / 0 | 78.54% | 78.44% | Meets pilot criteria |
| Claude Code | Without 04 | 2 | On save → Read + save | 3 → 3 of 5 | 1 / 1 | 0 / 1 | -37.61% | -36.89% | Miss |
| Claude Code | Without 04 | Both | On save → Read + save | 4 → 7 of 10 | 4 / 1 | 1 / 1 | 37.42% | 37.36% | Inconclusive |
