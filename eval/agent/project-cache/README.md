# How much can more cache hits save in a coding project?

**Discounting the first call of later sessions cannot reach 30% on the full workload in any of the six setups at these prices.** Even if every remaining fresh token on those calls qualified for the read discount, the original project could save at most 1.65% of estimated spend in Codex and 20.59% in Claude Code. These limits hold the calls and pass counts fixed.

[All 90 views by setup, workload and round](results.md) · [Original study](../suite-feedback/README.md) · [Public evidence](../suite-feedback/evidence.json)

## What the project sessions allow

The [original experiment](../suite-feedback/plan.json) used 15 different projects in English, French and Spanish. Two clients ran each project twice in three setups, for 180 sessions and 638 metered calls. A session could use up to eight calls to inspect files, make an edit, see test results or correct a mistake. One session counted as one attempt. First and eventual passes coincide.

Each row below holds one setup fixed. The percentages measure the **largest possible drop in estimated total spend** from two hypothetical changes to that row's input prices. The first column of percentages covers only fresh input in the first call of each later session. The second includes all fresh input, even on cold starts and subsequent tool turns. The scenarios overlap.

| Client | Setup | Passes / 30 | Estimated USD per pass | Later openings only | Every fresh token |
|---|---|---:|---:|---:|---:|
| Codex | Original | 3 | $0.0489651 | 1.65% | 17.63% |
| Codex | Guide | 1 | $0.1651396 | 1.47% | 17.22% |
| Codex | Guide + reporter | 2 | $0.0740846 | 1.63% | 15.61% |
| Claude Code | Original | 8 | $0.0300129 | 20.59% | 29.77% |
| Claude Code | Guide | 2 | $0.1036322 | 24.80% | 34.45% |
| Claude Code | Guide + reporter | 4 | $0.0451894 | 28.44% | 37.56% |

The original Codex opening ceiling was 1.77% in round one and 1.54% in round two. Claude Code reached 20.08% and 21.12%. With **all** fresh input discounted, Claude Code could reach 29.32% and 30.24% respectively. That larger scenario would require reusing task-specific text and unseen tool results. Neither scenario measures savings delivered by APE.

## Why the read-only result may differ

The [read-only study](../cache-repeat/README.md) compared the original setup with the guide plus a stable start. In that study the regular Codex launcher generated a new random home path each time. The [coding project fixture](../native/fixture.mjs) already reused the same home and project paths in every arm and recreated the files for each session. Changing the launcher to reuse those paths would duplicate existing behavior.

In the original project, Codex's 28 later opening calls already had 147,056 cached input tokens and 2,690 fresh ones. Claude Code had 3,982 cached and 54,924 fresh. Its [project client](../suite-feedback/client.mjs) kept the default attribution setting. This analysis does not alter or replay native messages and cannot establish how many tokens a different setting would actually reuse.

- **Repairs** accounted for 74 of 94 Codex calls and 88 of 118 Claude Code calls in the original project. The opening ceilings for repair spend were just 0.78% and 9.59%. A repair study should investigate avoidable tool turns and output while preserving the required test receipts. Codex verified no original repairs. Its cost per successful repair is undefined.
- **Extraction and classification** in Claude Code had opening ceilings of 68.84% and 61.50% respectively. A larger ceiling leaves room to test whether a stable start helps. The six attempts per workload include only three distinct tasks.
- **Writing** had zero original passes in both clients. A ceiling on spending cannot establish any saving per correct answer there.

## Accounting

The local model issued no bill. Rates per million tokens were $1 for fresh input, $0.10 for reads, $1.25 for writes and $4 for output. The one-time local setup over 200 uses and local tool calls had zero provider fees. All calls, including failed work and internal corrections, count toward total spend. The full-price estimate charges $1 per million for all input. At that price additional cache hits have zero price benefit.

1. Keep the original schedule. Each 15-session block starts cold on a repair. Determine cache state before filtering by workload. Reverse order in round two as recorded. An interrupted session with an unmetered call forces the next session to start cold. No such gap occurred in these records.
2. Multiply eligible fresh input by the difference between the fresh and read prices per token. Keep existing reads, writes, fees, outputs, task outcomes and all other usage fixed. Divide the hypothetical discount by total spend for the percentage ceiling. The two ceilings price overlapping tokens and cannot be added.
3. Subtract the hypothetical discount from spend and divide by verified successes for the lowest possible estimated unit cost under each assumption. With no successes this value stays undefined, even if total spending could drop. A missing charge leaves the affected estimate and ceilings undefined.

## Reproduce offline

Run from the repository root with Node 22 or 24. The [script](report.mjs) checks the frozen source hashes, evidence digest and upstream score before computing the limits. The check uses no model, private records or network.

```sh
node eval/agent/project-cache/report.mjs --check
node --test test/project-cache.test.mjs
```

Omit `--check` to print the tables or use `--write` to regenerate [results.md](results.md). The exported `published()` returns summary counts, rates and rows. A round of zero combines both rounds. Each row's `openingCeiling` and `allCeiling` are fractions of spend. A missing estimate is `null`.
