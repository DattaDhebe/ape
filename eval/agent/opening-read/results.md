# First read results by workload

[Method and limitations](README.md) · [Explore by language and price](https://dattadhebe.github.io/ape/opening-read/#sessions) · [All 144 attempts as CSV](../../../docs/opening-read/attempts.csv)

Each pair compares the same request and round. Passes count successful deliveries on the first and only attempt. Lost and gained count individual changes, so improvements cannot cancel out regressions. The tables include all model calls, failures and unchanged fallbacks.

Estimated USD per pass uses discounted cache reads. Saved is the reduction in cost per success. Negative numbers mean higher cost. The full price column gives the same calls no cache discount. The last column shows the two rounds separately with discounted reads. Zero passes or missing usage leave the affected price and comparison undefined (—). A ≥ marks a minimum known total.

† The pause interrupted a Codex repair under First read in round two. Comparisons involving that setup are inconclusive in round two and overall, even when individual workloads have known prices. Read the [continuation rules](continuation.md). The original and guide-only Codex blocks matched directly.

## Original → First read

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex † | **All** | 24 | 4 → 6 | 0 / 2 | 290,403 → ≥335,723 | $0.017516 → — | — | — | 29.2% / — |
| Codex † | Repair | 6 | 0 → 0 | 0 / 0 | 193,398 → ≥225,495 | — → — | — | — | — / — |
| Codex † | Extraction | 6 | 0 → 0 | 0 / 0 | 32,324 → 33,120 | — → — | — | — | — / — |
| Codex † | Classification | 6 | 2 → 4 | 0 / 2 | 32,262 → 32,950 | $0.004685 → $0.002370 | 49.4% | 49.3% | 49.3% / 49.4% |
| Codex † | Writing | 6 | 2 → 2 | 0 / 0 | 32,419 → 44,158 | $0.002780 → $0.003746 | -34.7% | -35.8% | -33.7% / -35.8% |
| Claude Code | **All** | 24 | 7 → 11 | 0 / 4 | 184,762 → 130,188 | $0.015958 → $0.007886 | 50.6% | 56.0% | 42.3% / 58.7% |
| Claude Code | Repair | 6 | 1 → 1 | 0 / 0 | 136,840 → 80,237 | $0.067650 → $0.042116 | 37.7% | 41.4% | 23.1% / — |
| Claude Code | Extraction | 6 | 2 → 4 | 0 / 2 | 13,068 → 13,576 | $0.007187 → $0.003490 | 51.4% | 51.4% | 51.4% / 51.4% |
| Claude Code | Classification | 6 | 2 → 4 | 0 / 2 | 12,826 → 13,459 | $0.006791 → $0.003481 | 48.7% | 48.7% | 48.5% / 49.0% |
| Claude Code | Writing | 6 | 2 → 2 | 0 / 0 | 22,028 → 22,916 | $0.008049 → $0.008375 | -4.0% | -4.1% | -4.0% / -4.0% |

## Original → APE guide

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 24 | 4 → 4 | 0 / 0 | 290,403 → 365,029 | $0.017516 → $0.021620 | -23.4% | -25.7% | -22.7% / -24.1% |
| Codex | Repair | 6 | 0 → 0 | 0 / 0 | 193,398 → 255,213 | — → — | — | — | — / — |
| Codex | Extraction | 6 | 0 → 0 | 0 / 0 | 32,324 → 32,833 | — → — | — | — | — / — |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,262 → 32,790 | $0.004685 → $0.004796 | -2.4% | -1.8% | -2.3% / -2.4% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,419 → 44,193 | $0.002780 → $0.003784 | -36.1% | -36.1% | -32.0% / -40.3% |
| Claude Code | **All** | 24 | 7 → 7 | 0 / 0 | 184,762 → 169,872 | $0.015958 → $0.017059 | -6.9% | 3.5% | -16.1% / 2.3% |
| Claude Code | Repair | 6 | 1 → 1 | 0 / 0 | 136,840 → 120,040 | $0.067650 → $0.073632 | -8.8% | 5.8% | -24.3% / — |
| Claude Code | Extraction | 6 | 2 → 2 | 0 / 0 | 13,068 → 13,592 | $0.007187 → $0.007479 | -4.1% | -4.0% | -4.1% / -4.1% |
| Claude Code | Classification | 6 | 2 → 2 | 0 / 0 | 12,826 → 13,324 | $0.006791 → $0.007037 | -3.6% | -3.6% | -2.8% / -4.5% |
| Claude Code | Writing | 6 | 2 → 2 | 0 / 0 | 22,028 → 22,916 | $0.008049 → $0.008375 | -4.0% | -4.1% | -4.0% / -4.0% |

## APE guide → First read

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex † | **All** | 24 | 4 → 6 | 0 / 2 | 365,029 → ≥335,723 | $0.021620 → — | — | — | 42.4% / — |
| Codex † | Repair | 6 | 0 → 0 | 0 / 0 | 255,213 → ≥225,495 | — → — | — | — | — / — |
| Codex † | Extraction | 6 | 0 → 0 | 0 / 0 | 32,833 → 33,120 | — → — | — | — | — / — |
| Codex † | Classification | 6 | 2 → 4 | 0 / 2 | 32,790 → 32,950 | $0.004796 → $0.002370 | 50.6% | 50.2% | 50.4% / 50.6% |
| Codex † | Writing | 6 | 2 → 2 | 0 / 0 | 44,193 → 44,158 | $0.003784 → $0.003746 | 1.0% | 0.2% | -1.3% / 3.2% |
| Claude Code | **All** | 24 | 7 → 11 | 0 / 4 | 169,872 → 130,188 | $0.017059 → $0.007886 | 53.8% | 54.5% | 50.3% / 57.8% |
| Claude Code | Repair | 6 | 1 → 1 | 0 / 0 | 120,040 → 80,237 | $0.073632 → $0.042116 | 42.8% | 37.8% | 38.1% / — |
| Claude Code | Extraction | 6 | 2 → 4 | 0 / 2 | 13,592 → 13,576 | $0.007479 → $0.003490 | 53.3% | 53.3% | 53.3% / 53.3% |
| Claude Code | Classification | 6 | 2 → 4 | 0 / 2 | 13,324 → 13,459 | $0.007037 → $0.003481 | 50.5% | 50.5% | 49.9% / 51.2% |
| Claude Code | Writing | 6 | 2 → 2 | 0 / 0 | 22,916 → 22,916 | $0.008375 → $0.008375 | 0.0% | 0.0% | 0.0% / 0.0% |
