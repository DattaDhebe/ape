# Stable input across groups of four requests

[Method and replication](README.md) · [Interactive prices and languages](https://dattadhebe.github.io/ape/languages/warm-path.html?study=repeat) · [Download 288 attempts](../../../docs/languages/cache-repeat.csv)

Each client attempted 24 different requests twice in every setup. One attempt per request means first and final results coincide. All estimates count failed attempts. Original uses the existing project rule. APE adds the standard guide. APE + stable also keeps the opening more consistent across requests.

## Usage and cost across both rounds

| Client | Setup | Correct / 48 | Fresh | Cache reads | Writes | Output | Total tokens | Estimated spend | USD per success | At full input price per success |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | Original | 11 | 129,210 | 131,944 | 0 | 3,692 | 264,846 | $0.1571724 | $0.0142884 | $0.0250838 |
| Codex | APE | 12 | 133,239 | 131,945 | 0 | 4,562 | 269,746 | $0.1646815 | $0.0137235 | $0.0236193 |
| Codex | APE + stable | 12 | 71,914 | 193,302 | 0 | 4,071 | 269,287 | $0.1075282 | $0.0089607 | $0.0234583 |
| Claude Code | Original | 22 | 78,004 | 776 | 0 | 2,787 | 81,567 | $0.0892296 | $0.0040559 | $0.0040876 |
| Claude Code | APE | 22 | 82,036 | 776 | 0 | 3,074 | 85,886 | $0.0944096 | $0.0042913 | $0.0043231 |
| Claude Code | APE + stable | 22 | 34,636 | 46,764 | 0 | 3,110 | 84,510 | $0.0517524 | $0.0023524 | $0.0042655 |

## Matched outcomes by workload

Positive savings indicate a lower cost per success. A minus sign means the price rose. A dash means there were no successes or usage was incomplete. A † marks an inconclusive result because a round lacks a defined comparison or the rounds disagree on the 30% and accuracy checks. Each workload has 12 attempts per setup. Gains and losses compare the same request in the same round.

The primary rate is $0.10 per million cache reads, $1 for fresh input, $1.25 for writes and $4 for output. Full price uses $1 for all input. No provider bill was incurred. Percentages use unrounded costs.

### Original → APE + stable

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 11 → 12 | 0 / 1 | 264,846 → 269,287 | $0.0142884 → $0.0089607 | 37.29% | 42.57% / 32.08% | 6.48% † | 14.61% / -1.57% |
| Codex | Repair | 3 → 4 | 0 / 1 | 67,609 → 68,570 | $0.0146368 → $0.0077259 | 47.22% | 61.14% / 37.68% | 24.19% † | 48.59% / 0.60% |
| Codex | JSON | 2 → 2 | 0 / 0 | 66,186 → 67,457 | $0.0189954 → $0.0131147 | 30.96% † | 25.19% / 37.83% | -3.02% | -2.77% / -3.26% |
| Codex | Label | 4 → 4 | 0 / 0 | 65,291 → 66,475 | $0.0089761 → $0.0059456 | 33.76% † | 41.86% / 27.03% | -2.57% | -2.59% / -2.55% |
| Codex | Writing | 2 → 2 | 0 / 0 | 65,760 → 66,785 | $0.0196833 → $0.0133063 | 32.40% † | 39.33% / 26.55% | -1.52% | -1.70% / -1.35% |
| Claude Code | All | 22 → 22 | 0 / 0 | 81,567 → 84,510 | $0.0040559 → $0.0023524 | 42.00% | 41.26% / 42.73% | -4.35% | -5.22% / -3.48% |
| Claude Code | Repair | 8 → 8 | 0 / 0 | 21,192 → 21,870 | $0.0030674 → $0.0018670 | 39.13% | 34.46% / 43.82% | -3.01% | -2.98% / -3.04% |
| Claude Code | JSON | 2 → 2 | 0 / 0 | 20,566 → 21,374 | $0.0109067 → $0.0063651 | 41.64% | 33.93% / 49.37% | -5.75% | -8.15% / -3.35% |
| Claude Code | Label | 8 → 8 | 0 / 0 | 19,827 → 20,536 | $0.0025433 → $0.0013575 | 46.62% | 51.70% / 41.69% | -4.20% | -5.58% / -2.86% |
| Claude Code | Writing | 4 → 4 | 0 / 0 | 19,982 → 20,730 | $0.0056326 → $0.0033065 | 41.30% | 46.51% / 36.10% | -4.59% | -4.52% / -4.66% |

### Original → APE

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 11 → 12 | 0 / 1 | 264,846 → 269,746 | $0.0142884 → $0.0137235 | 3.95% † | 11.70% / -3.62% | 5.84% † | 13.85% / -2.07% |
| Codex | Repair | 3 → 4 | 0 / 1 | 67,609 → 68,897 | $0.0146368 → $0.0115094 | 21.37% † | 45.51% / -0.31% | 22.83% † | 47.15% / -0.17% |
| Codex | JSON | 2 → 2 | 0 / 0 | 66,186 → 67,633 | $0.0189954 → $0.0203813 | -7.30% | -6.04% / -8.80% | -4.09% | -3.68% / -4.50% |
| Codex | Label | 4 → 4 | 0 / 0 | 65,291 → 66,466 | $0.0089761 → $0.0093971 | -4.69% | -5.21% / -4.25% | -2.57% | -2.59% / -2.54% |
| Codex | Writing | 2 → 2 | 0 / 0 | 65,760 → 66,750 | $0.0196833 → $0.0201463 | -2.35% | -2.68% / -2.08% | -1.34% | -1.40% / -1.28% |
| Claude Code | All | 22 → 22 | 0 / 0 | 81,567 → 85,886 | $0.0040559 → $0.0042913 | -5.81% | -6.08% / -5.53% | -5.76% | -6.03% / -5.49% |
| Claude Code | Repair | 8 → 8 | 0 / 0 | 21,192 → 22,104 | $0.0030674 → $0.0031454 | -2.54% | -2.54% / -2.54% | -2.52% | -2.52% / -2.52% |
| Claude Code | JSON | 2 → 2 | 0 / 0 | 20,566 → 21,873 | $0.0109067 → $0.0120087 | -10.10% | -9.60% / -10.61% | -10.02% | -9.53% / -10.51% |
| Claude Code | Label | 8 → 8 | 0 / 0 | 19,827 → 20,891 | $0.0025433 → $0.0026973 | -6.06% | -8.02% / -4.15% | -6.00% | -7.94% / -4.12% |
| Claude Code | Writing | 4 → 4 | 0 / 0 | 19,982 → 21,018 | $0.0056326 → $0.0059126 | -4.97% | -4.80% / -5.14% | -4.93% | -4.76% / -5.11% |

### APE → APE + stable

| Client | Workload | Passes | Lost / gained | Tokens | USD per success | Savings | Round 1 / 2 | Full price | Full round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | 12 → 12 | 0 / 0 | 269,746 → 269,287 | $0.0137235 → $0.0089607 | 34.71% | 34.96% / 34.45% | 0.68% | 0.88% / 0.48% |
| Codex | Repair | 4 → 4 | 0 / 0 | 68,897 → 68,570 | $0.0115094 → $0.0077259 | 32.87% † | 28.68% / 37.87% | 1.76% | 2.72% / 0.77% |
| Codex | JSON | 2 → 2 | 0 / 0 | 67,633 → 67,457 | $0.0203813 → $0.0131147 | 35.65% † | 29.44% / 42.86% | 1.03% | 0.88% / 1.18% |
| Codex | Label | 4 → 4 | 0 / 0 | 66,466 → 66,475 | $0.0093971 → $0.0059456 | 36.73% | 44.74% / 30.01% | 0.00% † | 0.01% / -0.01% |
| Codex | Writing | 2 → 2 | 0 / 0 | 66,750 → 66,785 | $0.0201463 → $0.0133063 | 33.95% † | 40.91% / 28.04% | -0.18% | -0.29% / -0.07% |
| Claude Code | All | 22 → 22 | 0 / 0 | 85,886 → 84,510 | $0.0042913 → $0.0023524 | 45.18% | 44.63% / 45.74% | 1.33% | 0.76% / 1.90% |
| Claude Code | Repair | 8 → 8 | 0 / 0 | 22,104 → 21,870 | $0.0031454 → $0.0018670 | 40.64% | 36.08% / 45.21% | -0.47% | -0.44% / -0.51% |
| Claude Code | JSON | 2 → 2 | 0 / 0 | 21,873 → 21,374 | $0.0120087 → $0.0063651 | 47.00% | 39.71% / 54.23% | 3.89% | 1.26% / 6.49% |
| Claude Code | Label | 8 → 8 | 0 / 0 | 20,891 → 20,536 | $0.0026973 → $0.0013575 | 49.67% | 55.29% / 44.01% | 1.70% | 2.19% / 1.21% |
| Claude Code | Writing | 4 → 4 | 0 / 0 | 21,018 → 20,730 | $0.0059126 → $0.0033065 | 44.08% | 48.96% / 39.22% | 0.33% | 0.23% / 0.43% |

## How cheap would cache reads have to be?

This exploratory calculation compares APE + stable against the original project. Each range shows the whole percentages of the fresh input price at which cost per success fell by at least the target in both rounds and pooled, with no lost matched passes. The calls and cache hits stay fixed. A range does not qualify the overall change for release.

| Client | Workload | 30% target | 50% stretch |
|---|---|---:|---:|
| Codex | All | 0% to 13% | None |
| Codex | Repair | 0% to 21% | None |
| Codex | JSON | 0% to 1% | None |
| Codex | Label | 0% to 4% | None |
| Codex | Writing | 0% to 3% | None |
| Claude Code | All | 0% to 31% | None |
| Claude Code | Repair | 0% to 20% | None |
| Claude Code | JSON | 0% to 18% | None |
| Claude Code | Label | 0% to 33% | None |
| Claude Code | Writing | 0% to 23% | None |

## Changes by language

Original → APE + stable, both rounds. Each client has 16 attempts per language. Different requests were written in each language. The dashboard can further separate workloads and rounds.

| Client | Language | Passes | Lost / gained | Estimated spend | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|
| Codex | en | 2 → 2 | 0 / 0 | $0.0513891 → $0.0352514 | 31.40% | -2.50% |
| Codex | es | 6 → 6 | 0 / 0 | $0.0522181 → $0.0358754 | 31.30% | -2.25% |
| Codex | fr | 3 → 4 | 0 / 1 | $0.0535652 → $0.0364014 | 49.03% | 24.00% † |
| Claude Code | en | 6 → 6 | 0 / 0 | $0.0287200 → $0.0164248 | 42.81% | -5.18% |
| Claude Code | es | 10 → 10 | 0 / 0 | $0.0309158 → $0.0182408 | 41.00% | -3.60% |
| Claude Code | fr | 6 → 6 | 0 / 0 | $0.0295938 → $0.0170868 | 42.26% | -4.33% |

In this replication, † also flags a reversal in the direction of savings or the change in pass counts across rounds.

## Cold starts and later requests

Every group starts cold. An interrupted call also starts a new cache segment. The CSV keeps the scheduled position and actual cold state separately. Different tasks occupy each position. These counts describe this run and do not measure the isolated effect of a cold start.

| Client | Setup | Cache | Tasks | Passed | Fresh input | Cache reads | Output | Estimated USD per success |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Original | Cold | 12 | 1 | 65,327 | 0 | 913 | $0.0689790 |
| Codex | Original | Later | 36 | 10 | 63,883 | 131,944 | 2,779 | $0.0088193 |
| Codex | APE | Cold | 12 | 2 | 66,330 | 0 | 1,158 | $0.0354810 |
| Codex | APE | Later | 36 | 10 | 66,909 | 131,945 | 3,404 | $0.0093720 |
| Codex | APE + stable | Cold | 12 | 2 | 66,338 | 0 | 1,066 | $0.0353010 |
| Codex | APE + stable | Later | 36 | 10 | 5,576 | 193,302 | 3,005 | $0.0036926 |
| Claude Code | Original | Cold | 12 | 4 | 19,729 | 0 | 820 | $0.0057523 |
| Claude Code | Original | Later | 36 | 18 | 58,275 | 776 | 1,967 | $0.0036789 |
| Claude Code | APE | Cold | 12 | 4 | 20,737 | 0 | 985 | $0.0061693 |
| Claude Code | APE | Later | 36 | 18 | 61,299 | 776 | 2,089 | $0.0038740 |
| Claude Code | APE + stable | Cold | 12 | 4 | 20,384 | 0 | 1,079 | $0.0061750 |
| Claude Code | APE + stable | Later | 36 | 18 | 14,252 | 46,764 | 2,031 | $0.0015029 |

## Which correct answers changed?

Each entry gives the task ID and round for Original → APE + stable. Both setups get one attempt per task. Losses stay visible even if other tasks improved.

- Codex lost no passes.
- Codex gained code-03 (fr, round 1).
- Claude Code lost no passes.
- Claude Code gained no passes.
