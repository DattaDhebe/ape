# Verification reminders after an edit

[Method](README.md) · [Filter the results](https://dattadhebe.github.io/ape/reporter/after-edit.html) · [Download all attempts](../../../docs/reporter/after-edit.csv)

One session per request and setup in each round. First and eventual passes are equal. All calls count toward the estimated spend, including corrections and failures. Lost and gained count changes on individual tasks. A total can hide losses.

Each setup has 12 repair attempts and 18 other requests per client. A reminder counts once when a model call includes it for the first time. Merely saving a file does not establish delivery.

| Agent | Setup | Repairs saved | Attempts with a reminder | Reminders | Working repairs | Delivered repairs |
|---|---|---:|---:|---:|---:|---:|
| Codex | Original | 10 | 0 | 0 | 8 | 5 |
| Codex | Reminder | 12 | 12 | 15 | 9 | 4 |
| Codex | Reminder + reporter | 9 | 9 | 10 | 8 | 1 |
| Claude Code | Original | 11 | 0 | 0 | 9 | 6 |
| Claude Code | Reminder | 11 | 11 | 15 | 8 | 5 |
| Claude Code | Reminder + reporter | 12 | 12 | 14 | 10 | 8 |

Saved measures the reduction in estimated USD per successful task. Negative means more expensive. Full price removes the cache discount on the same calls. The last column shows separate rounds using discounted reads. A dash means zero passes or missing usage made the comparison undefined. A ≥ marks a known minimum.

† Inconclusive at this price. A round had an undefined comparison, rounds disagreed on the target, or an interruption affected the shared cache. A pooled estimate may still be defined.

## Original → Reminder

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 10 → 8 | 3 / 1 | 479,418 → 485,374 | $0.010849 → $0.013885 | -28.0% | -26.6% | 29.8% / -138.4% |
| Codex | Repair | 12 | 5 → 4 | 2 / 1 | 359,708 → 365,626 | $0.017822 → $0.022893 | -28.5% † | -27.1% † | 43.2% / -270.1% |
| Codex | Extraction | 6 | 1 → 0 | 1 / 0 | 55,254 → 55,292 | $0.010061 → — | — † | — † | — / — |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,250 → 32,250 | $0.002317 → $0.002317 | 0.0% | 0.0% | 0.0% / 0.0% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,206 → 32,206 | $0.002343 → $0.002343 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | **All** | 30 | 6 → 5 | 1 / 0 | 251,782 → 248,185 | $0.023150 → $0.027291 | -17.9% | -17.6% | -99.1% / 3.3% |
| Claude Code | Repair | 12 | 6 → 5 | 1 / 0 | 212,855 → 209,258 | $0.016061 → $0.018784 | -17.0% | -17.2% | -98.7% / 5.0% |
| Claude Code | Extraction | 6 | 0 → 0 | 0 / 0 | 13,292 → 13,292 | — → — | — † | — † | — / — |
| Claude Code | Classification | 6 | 0 → 0 | 0 / 0 | 12,876 → 12,876 | — → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 12,759 → 12,759 | — → — | — † | — † | — / — |

## Original → Reminder + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 10 → 5 | 5 / 0 | 479,418 → 451,119 | $0.010849 → $0.019872 | -83.2% | -87.5% | -15.9% / -190.9% |
| Codex | Repair | 12 | 5 → 1 | 4 / 0 | 359,708 → 331,365 | $0.017822 → $0.079826 | -347.9% † | -358.6% † | -68.5% / — |
| Codex | Extraction | 6 | 1 → 0 | 1 / 0 | 55,254 → 55,298 | $0.010061 → — | — † | — † | — / — |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,250 → 32,250 | $0.002317 → $0.002317 | 0.0% | 0.0% | 0.0% / 0.0% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,206 → 32,206 | $0.002343 → $0.002343 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | **All** | 30 | 6 → 8 | 0 / 2 | 251,782 → 236,197 | $0.023150 → $0.016438 | 29.0% † | 29.5% † | 56.3% / -3.3% |
| Claude Code | Repair | 12 | 6 → 8 | 0 / 2 | 212,855 → 197,270 | $0.016061 → $0.011121 | 30.8% † | 30.3% † | 58.8% / -5.0% |
| Claude Code | Extraction | 6 | 0 → 0 | 0 / 0 | 13,292 → 13,292 | — → — | — † | — † | — / — |
| Claude Code | Classification | 6 | 0 → 0 | 0 / 0 | 12,876 → 12,876 | — → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 12,759 → 12,759 | — → — | — † | — † | — / — |

## Reminder → Reminder + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 8 → 5 | 3 / 0 | 485,374 → 451,119 | $0.013885 → $0.019872 | -43.1% | -48.1% | -65.1% / -22.0% |
| Codex | Repair | 12 | 4 → 1 | 3 / 0 | 365,626 → 331,365 | $0.022893 → $0.079826 | -248.7% † | -260.9% † | -196.4% / — |
| Codex | Extraction | 6 | 0 → 0 | 0 / 0 | 55,292 → 55,298 | — → — | — † | — † | — / — |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,250 → 32,250 | $0.002317 → $0.002317 | 0.0% | 0.0% | 0.0% / 0.0% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,206 → 32,206 | $0.002343 → $0.002343 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | **All** | 30 | 5 → 8 | 0 / 3 | 248,185 → 236,197 | $0.027291 → $0.016438 | 39.8% † | 40.0% † | 78.0% / -6.9% |
| Claude Code | Repair | 12 | 5 → 8 | 0 / 3 | 209,258 → 197,270 | $0.018784 → $0.011121 | 40.8% † | 40.5% † | 79.2% / -10.6% |
| Claude Code | Extraction | 6 | 0 → 0 | 0 / 0 | 13,292 → 13,292 | — → — | — † | — † | — / — |
| Claude Code | Classification | 6 | 0 → 0 | 0 / 0 | 12,876 → 12,876 | — → — | — † | — † | — / — |
| Claude Code | Writing | 6 | 0 → 0 | 0 / 0 | 12,759 → 12,759 | — → — | — † | — † | — / — |
