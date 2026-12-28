# Agent results with the installed regression reporter

[Method and limitations](README.md) · [Explore by language and price](https://dattadhebe.github.io/ape/reporter/feedback.html) · [All 180 attempts as CSV](../../../docs/reporter/feedback.csv)

Each pair compares the same request and round. Passes count successful deliveries on the first and only attempt. Lost and gained count individual changes, so improvements cannot cancel out regressions. The tables include all model calls, failures and unchanged fallbacks.

Estimated USD per pass uses discounted cache reads. Saved is the reduction in cost per success. Negative numbers mean higher cost. The full price column gives the same calls no cache discount. The last column shows the two rounds separately with discounted reads. Zero passes or missing usage leave the affected price and comparison undefined (—). A ≥ marks a minimum known total.

† Inconclusive at this price. A round lacked a defined comparison, the target decision differed between rounds or an interruption affected the shared model cache. A pooled estimate can still be calculated when a single round had no passes.

## Original → Guide + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 3 → 2 | 3 / 2 | 581,783 → 612,376 | $0.048965 → $0.074085 | -51.3% | -57.5% | 1.0% / -105.0% |
| Codex | Repair | 12 | 0 → 2 | 0 / 2 | 473,196 → 468,422 | — → $0.062862 | — † | — † | — / — |
| Codex | Extraction | 6 | 3 → 0 | 3 / 0 | 43,746 → 55,828 | $0.002364 → — | — † | — † | — / — |
| Codex | Classification | 6 | 0 → 0 | 0 / 0 | 32,572 → 55,492 | — → — | — † | — † | — / — |
| Codex | Writing | 6 | 0 → 0 | 0 / 0 | 32,269 → 32,634 | — → — | — † | — † | — / — |
| Claude Code | **All** | 30 | 8 → 4 | 6 / 2 | 395,786 → 324,926 | $0.030013 → $0.045189 | -50.6% | -56.2% | -45.0% / -56.4% |
| Claude Code | Repair | 12 | 2 → 2 | 2 / 2 | 329,896 → 255,524 | $0.098497 → $0.066863 | 32.1% † | 26.7% | 35.2% / 28.9% |
| Claude Code | Extraction | 6 | 4 → 2 | 2 / 0 | 22,300 → 23,226 | $0.003550 → $0.007493 | -111.1% | -109.9% | -111.0% / -111.2% |
| Claude Code | Classification | 6 | 2 → 0 | 2 / 0 | 30,916 → 32,996 | $0.007861 → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 12,674 → 13,180 | — → — | — † | — † | — / — |

## Original → Guide only

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 3 → 1 | 3 / 1 | 581,783 → 656,338 | $0.048965 → $0.165140 | -237.3% † | -238.5% † | -11.4% / — |
| Codex | Repair | 12 | 0 → 1 | 0 / 1 | 473,196 → 512,382 | — → $0.142687 | — † | — † | — / — |
| Codex | Extraction | 6 | 3 → 0 | 3 / 0 | 43,746 → 55,830 | $0.002364 → — | — † | — † | — / — |
| Codex | Classification | 6 | 0 → 0 | 0 / 0 | 32,572 → 55,492 | — → — | — † | — † | — / — |
| Codex | Writing | 6 | 0 → 0 | 0 / 0 | 32,269 → 32,634 | — → — | — † | — † | — / — |
| Claude Code | **All** | 30 | 8 → 2 | 6 / 0 | 395,786 → 366,029 | $0.030013 → $0.103632 | -245.3% | -257.4% | -212.0% / -280.3% |
| Claude Code | Repair | 12 | 2 → 0 | 2 / 0 | 329,896 → 296,627 | $0.098497 → — | — † | — † | — / — |
| Claude Code | Extraction | 6 | 4 → 2 | 2 / 0 | 22,300 → 23,226 | $0.003550 → $0.007493 | -111.1% | -109.9% | -111.0% / -111.2% |
| Claude Code | Classification | 6 | 2 → 0 | 2 / 0 | 30,916 → 32,996 | $0.007861 → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 12,674 → 13,180 | — → — | — † | — † | — / — |

## Guide only → Guide + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 1 → 2 | 1 / 2 | 656,338 → 612,376 | $0.165140 → $0.074085 | 55.1% † | 53.5% † | 11.1% / — |
| Codex | Repair | 12 | 1 → 2 | 1 / 2 | 512,382 → 468,422 | $0.142687 → $0.062862 | 55.9% † | 54.4% † | 12.9% / — |
| Codex | Extraction | 6 | 0 → 0 | 0 / 0 | 55,830 → 55,828 | — → — | — † | — † | — / — |
| Codex | Classification | 6 | 0 → 0 | 0 / 0 | 55,492 → 55,492 | — → — | — † | — † | — / — |
| Codex | Writing | 6 | 0 → 0 | 0 / 0 | 32,634 → 32,634 | — → — | — † | — † | — / — |
| Claude Code | **All** | 30 | 2 → 4 | 0 / 2 | 366,029 → 324,926 | $0.103632 → $0.045189 | 56.4% | 56.3% | 53.5% / 58.9% |
| Claude Code | Repair | 12 | 0 → 2 | 0 / 2 | 296,627 → 255,524 | — → $0.066863 | — † | — † | — / — |
| Claude Code | Extraction | 6 | 2 → 2 | 0 / 0 | 23,226 → 23,226 | $0.007493 → $0.007493 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | Classification | 6 | 0 → 0 | 0 / 0 | 32,996 → 32,996 | — → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 13,180 → 13,180 | — → — | — † | — † | — / — |
