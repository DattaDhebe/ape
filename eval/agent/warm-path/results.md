# Stable input across independent tasks

[Method and replication](README.md) · [Interactive prices and languages](https://dattadhebe.github.io/ape/languages/warm-path.html) · [Download 288 attempts](../../../docs/languages/warm-path.csv)

Each client attempted 24 different requests twice in every setup. One attempt per request means first and final results coincide. All estimates count failed attempts. Original uses the existing project rule. APE adds the standard guide. APE + stable also keeps the opening more consistent across requests.

## Usage and cost across both rounds

| Client | Setup | Correct / 48 | Fresh | Cache reads | Writes | Output | Total tokens | Estimated spend | USD per success | At full input price per success |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | Original | 14 | 93,053 | 168,591 | 0 | 2,973 | 264,617 | $0.1218041 | $0.0087003 | $0.0195383 |
| Codex | APE | 13 | 97,078 | 168,591 | 0 | 3,111 | 268,780 | $0.1263811 | $0.0097216 | $0.0213933 |
| Codex | APE + stable | 13 | 18,838 | 246,882 | 0 | 2,940 | 268,660 | $0.0552862 | $0.0042528 | $0.0213446 |
| Claude Code | Original | 16 | 78,330 | 976 | 0 | 2,324 | 81,630 | $0.0877236 | $0.0054827 | $0.0055376 |
| Claude Code | APE | 16 | 82,362 | 976 | 0 | 2,349 | 85,687 | $0.0918556 | $0.0057410 | $0.0057959 |
| Claude Code | APE + stable | 18 | 22,220 | 59,708 | 0 | 2,360 | 84,288 | $0.0376308 | $0.0020906 | $0.0050760 |

## Matched outcomes by workload

Positive savings indicate a lower cost per success. A minus sign means the price rose. A dash means there were no successes or usage was incomplete. A † marks an inconclusive result because a round lacks a defined comparison or the rounds disagree on the 30% and accuracy checks. Each workload has 12 attempts per setup. Gains and losses compare the same request in the same round.

The primary rate is $0.10 per million cache reads, $1 for fresh input, $1.25 for writes and $4 for output. Full price uses $1 for all input. No provider bill was incurred. Percentages use unrounded costs.

### Original → APE + stable

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 14 → 13 | 1 / 0 | 264,617 → 268,660 | $0.0087003 → $0.0042528 | 51.12% † | 54.31% / 47.39% | -9.25% | -1.54% / -18.24% |
| Codex | Repair | 0 → 0 | 0 / 0 | 67,223 → 68,111 | — → — | — † | — / — | — † | — / — |
| Codex | JSON | 8 → 7 | 1 / 0 | 65,928 → 66,953 | $0.0038727 → $0.0021675 | 44.03% † | 62.71% / 22.13% | -16.05% | -1.52% / -35.43% |
| Codex | Label | 4 → 4 | 0 / 0 | 65,540 → 66,585 | $0.0066140 → $0.0023001 | 65.22% | 65.19% / 65.26% | -1.71% | -1.71% / -1.70% |
| Codex | Writing | 2 → 2 | 0 / 0 | 65,926 → 67,011 | $0.0146345 → $0.0060882 | 58.40% | 58.44% / 58.35% | -1.87% | -1.85% / -1.89% |
| Claude Code | All | 16 → 18 | 4 / 6 | 81,630 → 84,288 | $0.0054827 → $0.0020906 | 61.87% | 61.87% / 61.87% | 8.34% | 8.34% / 8.34% |
| Claude Code | Repair | 6 → 2 | 4 / 0 | 21,212 → 21,880 | $0.0039782 → $0.0059699 | -50.06% | -64.63% / -35.47% | -208.85% | -208.85% / -208.85% |
| Claude Code | JSON | 4 → 6 | 0 / 2 | 20,350 → 21,010 | $0.0053775 → $0.0015880 | 70.47% | 74.07% / 66.88% | 31.31% | 31.31% / 31.31% |
| Claude Code | Label | 4 → 8 | 0 / 4 | 19,828 → 20,486 | $0.0049299 → $0.0008242 | 83.28% | 83.28% / 83.28% | 48.34% | 48.34% / 48.34% |
| Claude Code | Writing | 2 → 2 | 0 / 0 | 20,240 → 20,912 | $0.0113124 → $0.0047848 | 57.70% | 57.70% / 57.70% | -3.20% | -3.20% / -3.20% |

### Original → APE

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 14 → 13 | 1 / 0 | 264,617 → 268,780 | $0.0087003 → $0.0097216 | -11.74% | -20.94% / -3.85% | -9.49% | -18.57% / -1.71% |
| Codex | Repair | 0 → 0 | 0 / 0 | 67,223 → 68,261 | — → — | — † | — / — | — † | — / — |
| Codex | JSON | 8 → 7 | 1 / 0 | 65,928 → 66,940 | $0.0038727 → $0.0045728 | -18.08% | -38.40% / -2.93% | -16.03% | -35.42% / -1.49% |
| Codex | Label | 4 → 4 | 0 / 0 | 65,540 → 66,574 | $0.0066140 → $0.0068925 | -4.21% | -4.13% / -4.29% | -1.69% | -1.66% / -1.72% |
| Codex | Writing | 2 → 2 | 0 / 0 | 65,926 → 67,005 | $0.0146345 → $0.0152940 | -4.51% | -4.22% / -4.80% | -1.92% | -1.79% / -2.04% |
| Claude Code | All | 16 → 16 | 2 / 2 | 81,630 → 85,687 | $0.0054827 → $0.0057410 | -4.71% | -4.75% / -4.67% | -4.66% | -4.70% / -4.62% |
| Claude Code | Repair | 6 → 4 | 2 / 0 | 21,212 → 22,244 | $0.0039782 → $0.0062433 | -56.94% | -56.93% / -56.94% | -56.88% | -56.88% / -56.88% |
| Claude Code | JSON | 4 → 4 | 0 / 0 | 20,350 → 21,356 | $0.0053775 → $0.0056275 | -4.65% | -4.65% / -4.64% | -4.60% | -4.60% / -4.60% |
| Claude Code | Label | 4 → 6 | 0 / 2 | 19,828 → 20,840 | $0.0049299 → $0.0034572 | 29.87% | 29.87% / 29.87% | 29.91% | 29.91% / 29.91% |
| Claude Code | Writing | 2 → 2 | 0 / 0 | 20,240 → 21,247 | $0.0113124 → $0.0118143 | -4.44% | -4.60% / -4.28% | -4.39% | -4.55% / -4.24% |

### APE → APE + stable

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 13 → 13 | 1 / 1 | 268,780 → 268,660 | $0.0097216 → $0.0042528 | 56.25% † | 62.22% / 49.34% | 0.23% | 14.37% / -16.25% |
| Codex | Repair | 0 → 0 | 0 / 0 | 68,261 → 68,111 | — → — | — † | — / — | — † | — / — |
| Codex | JSON | 7 → 7 | 1 / 1 | 66,940 → 66,953 | $0.0045728 → $0.0021675 | 52.60% † | 73.06% / 24.34% | -0.02% | 25.03% / -33.44% |
| Codex | Label | 4 → 4 | 0 / 0 | 66,574 → 66,585 | $0.0068925 → $0.0023001 | 66.63% | 66.57% / 66.69% | -0.02% | -0.06% / 0.02% |
| Codex | Writing | 2 → 2 | 0 / 0 | 67,005 → 67,011 | $0.0152940 → $0.0060882 | 60.19% | 60.12% / 60.26% | 0.04% | -0.06% / 0.14% |
| Claude Code | All | 16 → 18 | 2 / 4 | 85,687 → 84,288 | $0.0057410 → $0.0020906 | 63.58% | 63.60% / 63.57% | 12.42% | 12.45% / 12.39% |
| Claude Code | Repair | 4 → 2 | 2 / 0 | 22,244 → 21,880 | $0.0062433 → $0.0059699 | 4.38% | -4.91% / 13.68% | -96.87% | -96.87% / -96.87% |
| Claude Code | JSON | 4 → 6 | 0 / 2 | 21,356 → 21,010 | $0.0056275 → $0.0015880 | 71.78% | 75.22% / 68.35% | 34.33% | 34.33% / 34.33% |
| Claude Code | Label | 6 → 8 | 0 / 2 | 20,840 → 20,486 | $0.0034572 → $0.0008242 | 76.16% | 76.16% / 76.16% | 26.29% | 26.29% / 26.29% |
| Claude Code | Writing | 2 → 2 | 0 / 0 | 21,247 → 20,912 | $0.0118143 → $0.0047848 | 59.50% | 59.56% / 59.44% | 1.14% | 1.29% / 0.99% |

## How cheap would cache reads have to be?

This exploratory calculation compares APE + stable against the original project. Each range shows the whole percentages of the fresh input price at which cost per success fell by at least the target in both rounds and pooled, with no lost matched passes. The calls and cache hits stay fixed. A range does not qualify the overall change for release.

| Client | Workload | 30% target | 50% stretch |
|---|---|---:|---:|
| Codex | All | Lost pass | Lost pass |
| Codex | Repair | Undefined | Undefined |
| Codex | JSON | Lost pass | Lost pass |
| Codex | Label | 0% to 37% | 0% to 19% |
| Codex | Writing | 0% to 34% | 0% to 15% |
| Claude Code | All | Lost pass | Lost pass |
| Claude Code | Repair | Lost pass | Lost pass |
| Claude Code | JSON | 0% to 100% | 0% to 52% |
| Claude Code | Label | 0% to 100% | 0% to 95% |
| Claude Code | Writing | 0% to 50% | 0% to 21% |

## Changes by language

Original → APE + stable, both rounds. Each client has 16 attempts per language. Different requests were written in each language. The dashboard can further separate workloads and rounds.

| Client | Language | Passes | Lost / gained | Estimated spend | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|
| Codex | en | 2 → 2 | 0 / 0 | $0.0401885 → $0.0186975 | 53.48% | -1.66% |
| Codex | es | 4 → 3 | 1 / 0 | $0.0383110 → $0.0155272 | 45.96% † | -35.86% |
| Codex | fr | 8 → 8 | 0 / 0 | $0.0433046 → $0.0210615 | 51.36% | -0.79% |
| Claude Code | en | 6 → 6 | 2 / 2 | $0.0286849 → $0.0122930 | 57.14% | -2.91% |
| Claude Code | es | 2 → 4 | 0 / 2 | $0.0294229 → $0.0120448 | 79.53% | 48.30% |
| Claude Code | fr | 8 → 8 | 2 / 2 | $0.0296158 → $0.0132930 | 55.12% | -3.06% |
