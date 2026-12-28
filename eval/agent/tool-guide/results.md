# Tool names in native project instructions

[Method](README.md) · [Compare setups, rounds and prices](https://dattadhebe.github.io/ape/reporter/tool-guide.html) · [Download 180 attempts](../../../docs/reporter/tool-guide.csv)

One attempt per task, setup, client and round. First and eventual passes coincide. All known charges count, including failed attempts and internal repairs. Spend is an estimate. A dash marks an undefined comparison. A ≥ marks a known minimum.

## Source use and verification

| Client | Setup | Read source first | Source received | Correct with source | Final pass received | Working fixes | Delivered fixes |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Original | 0/12 | 0/12 | 0/12 | 4/12 | 5/12 | 1/12 |
| Codex | Tool guide | 0/12 | 2/12 | 0/12 | ≥5/12 | ≥7/12 | 4/12 |
| Codex | Guide + reporter | 0/12 | 2/12 | 0/12 | 5/12 | 6/12 | 4/12 |
| Claude Code | Original | 0/12 | 3/12 | 1/12 | ≥7/12 | ≥7/12 | 5/12 |
| Claude Code | Tool guide | 0/12 | 4/12 | 2/12 | 6/12 | 7/12 | 4/12 |
| Claude Code | Guide + reporter | 0/12 | 4/12 | 2/12 | 7/12 | 7/12 | 5/12 |

Read source first counts file-backed document tasks where the first tool read the target directly. Source received also allows a later lookup or search that reached the model. A final pass means a passing public test result reached the agent after the last save. Working fixes must pass independent tests. Delivery also requires all requested receipts and a completed session.

## Results by language

Different projects were written in each language. Comparing the languages cannot isolate the effect of language. The browser can filter each workload and round separately.

| Client | Language | Setup | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | English | Original → Tool guide | 10 | 2 → 3 | 0 / 1 | 138,604 → 223,446 | $0.015978 → $0.017659 | -10.5% † | -8.5% † |
| Codex | Spanish | Original → Tool guide | 10 | 3 → 2 | 1 / 0 | 190,345 → ≥202,600 | $0.013498 → — | — † | — † |
| Codex | French | Original → Tool guide | 10 | 2 → 5 | 0 / 3 | 188,950 → 173,908 | $0.022187 → $0.008485 | 61.8% † | 63.6% † |
| Codex | English | Original → Guide + reporter | 10 | 2 → 3 | 0 / 1 | 138,604 → 231,646 | $0.015978 → $0.021491 | -34.5% | -16.4% |
| Codex | Spanish | Original → Guide + reporter | 10 | 3 → 4 | 1 / 2 | 190,345 → 219,452 | $0.013498 → $0.011221 | 16.9% † | 13.7% † |
| Codex | French | Original → Guide + reporter | 10 | 2 → 3 | 0 / 1 | 188,950 → 194,734 | $0.022187 → $0.014361 | 35.3% † | 31.7% † |
| Codex | English | Tool guide → Guide + reporter | 10 | 3 → 3 | 0 / 0 | 223,446 → 231,646 | $0.017659 → $0.021491 | -21.7% † | -7.3% † |
| Codex | Spanish | Tool guide → Guide + reporter | 10 | 2 → 4 | 0 / 2 | ≥202,600 → 219,452 | — → $0.011221 | — † | — † |
| Codex | French | Tool guide → Guide + reporter | 10 | 5 → 3 | 2 / 0 | 173,908 → 194,734 | $0.008485 → $0.014361 | -69.3% † | -87.7% † |
| Claude Code | English | Original → Tool guide | 10 | 4 → 4 | 1 / 1 | ≥83,993 → 141,271 | — → $0.021888 | — † | — † |
| Claude Code | Spanish | Original → Tool guide | 10 | 5 → 5 | 2 / 2 | 99,967 → 115,482 | $0.010330 → $0.009909 | 4.1% † | -10.6% † |
| Claude Code | French | Original → Tool guide | 10 | 3 → 3 | 0 / 0 | 79,149 → 80,345 | $0.015354 → $0.015098 | 1.7% † | 0.2% † |
| Claude Code | English | Original → Guide + reporter | 10 | 4 → 4 | 0 / 0 | ≥83,993 → 126,907 | — → $0.020479 | — † | — † |
| Claude Code | Spanish | Original → Guide + reporter | 10 | 5 → 6 | 1 / 2 | 99,967 → 108,989 | $0.010330 → $0.008831 | 14.5% † | 9.8% † |
| Claude Code | French | Original → Guide + reporter | 10 | 3 → 3 | 0 / 0 | 79,149 → 77,719 | $0.015354 → $0.014334 | 6.6% † | 4.2% † |
| Claude Code | English | Tool guide → Guide + reporter | 10 | 4 → 4 | 1 / 1 | 141,271 → 126,907 | $0.021888 → $0.020479 | 6.4% † | 8.8% † |
| Claude Code | Spanish | Tool guide → Guide + reporter | 10 | 5 → 6 | 0 / 1 | 115,482 → 108,989 | $0.009909 → $0.008831 | 10.9% | 18.4% † |
| Claude Code | French | Tool guide → Guide + reporter | 10 | 3 → 3 | 0 / 0 | 80,345 → 77,719 | $0.015098 → $0.014334 | 5.1% | 3.9% |

Saved measures change in estimated cost per success with discounted cache reads. Negative savings mean the cost went up. Full price charges every input token at the fresh rate. The tables below also show both rounds at the discounted rate.

† Inconclusive at that price. A round lacked a defined comparison, the target decision differed across rounds, or an [interruption](SUPPLEMENT.md) affected the shared cache or opening comparison. Pooled figures alone cannot qualify a setup.

## Original → Tool guide

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 7 → 10 | 1 / 4 | 517,899 → ≥599,954 | $0.016689 → — | — † | — † | — † / 8.1% |
| Codex | Repair | 12 | 1 → 4 | 1 / 4 | 421,034 → ≥478,432 | $0.103021 → — | — † | — † | — † / — |
| Codex | Extraction | 6 | 2 → 2 | 0 / 0 | 32,443 → 32,964 | $0.002533 → $0.004874 | -92.4% † | -1.1% † | -184.4% † / 1.3% |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,217 → 55,759 | $0.002120 → $0.004469 | -110.8% † | -77.0% † | -104.9% † / -116.8% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,205 → 32,799 | $0.002246 → $0.002323 | -3.4% † | -2.0% † | -3.6% † / -3.2% |
| Claude Code | **All** | 30 | 12 → 12 | 3 / 3 | ≥263,109 → 337,098 | — → $0.015199 | — † | — † | 9.9% / — † |
| Claude Code | Repair | 12 | 5 → 4 | 3 / 2 | ≥210,550 → 277,983 | — → $0.034027 | — † | — † | 28.6% / — † |
| Claude Code | Extraction | 6 | 2 → 2 | 0 / 0 | 13,081 → 13,524 | $0.007159 → $0.007205 | -0.6% † | -0.6% † | 1.7% / -3.1% † |
| Claude Code | Classification | 6 | 2 → 2 | 0 / 0 | 22,280 → 23,067 | $0.008214 → $0.008250 | -0.4% † | -1.6% † | 0.0% / -0.9% † |
| Claude Code | Writing | 6 | 3 → 4 | 0 / 1 | 17,198 → 22,524 | $0.004731 → $0.003843 | 18.8% † | 2.9% † | -3.2% / 43.0% † |

## Original → Guide + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 7 → 10 | 1 / 4 | 517,899 → 645,832 | $0.016689 → $0.015244 | 8.7% | 11.6% | -9.6% / 25.9% |
| Codex | Repair | 12 | 1 → 4 | 1 / 4 | 421,034 → 524,315 | $0.103021 → $0.033487 | 67.5% † | 68.4% † | 31.2% / — |
| Codex | Extraction | 6 | 2 → 2 | 0 / 0 | 32,443 → 32,972 | $0.002533 → $0.002480 | 2.1% | -1.2% | 3.0% / 1.3% |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 32,217 → 55,746 | $0.002120 → $0.004443 | -109.5% | -76.8% | -103.1% / -116.2% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,205 → 32,799 | $0.002246 → $0.002323 | -3.4% | -2.0% | -3.6% / -3.2% |
| Claude Code | **All** | 30 | 12 → 13 | 1 / 2 | ≥263,109 → 313,615 | — → $0.013685 | — † | — † | -25.2% / — † |
| Claude Code | Repair | 12 | 5 → 5 | 1 / 1 | ≥210,550 → 254,500 | — → $0.026324 | — † | — † | -35.1% / — † |
| Claude Code | Extraction | 6 | 2 → 2 | 0 / 0 | 13,081 → 13,524 | $0.007159 → $0.007205 | -0.6% † | -0.6% † | 1.7% / -3.1% † |
| Claude Code | Classification | 6 | 2 → 2 | 0 / 0 | 22,280 → 23,067 | $0.008214 → $0.008250 | -0.4% † | -1.6% † | 0.0% / -0.9% † |
| Claude Code | Writing | 6 | 3 → 4 | 0 / 1 | 17,198 → 22,524 | $0.004731 → $0.003843 | 18.8% † | 2.9% † | -3.2% / 43.0% † |

## Tool guide → Guide + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 30 | 10 → 10 | 2 / 2 | ≥599,954 → 645,832 | — → $0.015244 | — † | — † | — † / 19.4% |
| Codex | Repair | 12 | 4 → 4 | 2 / 2 | ≥478,432 → 524,315 | — → $0.033487 | — † | — † | — † / 49.5% |
| Codex | Extraction | 6 | 2 → 2 | 0 / 0 | 32,964 → 32,972 | $0.004874 → $0.002480 | 49.1% † | -0.1% † | 65.9% † / 0.0% |
| Codex | Classification | 6 | 2 → 2 | 0 / 0 | 55,759 → 55,746 | $0.004469 → $0.004443 | 0.6% † | 0.1% † | 0.9% † / 0.3% |
| Codex | Writing | 6 | 2 → 2 | 0 / 0 | 32,799 → 32,799 | $0.002323 → $0.002323 | 0.0% † | 0.0% † | 0.0% † / 0.0% |
| Claude Code | **All** | 30 | 12 → 13 | 1 / 2 | 337,098 → 313,615 | $0.015199 → $0.013685 | 10.0% † | 12.8% † | -38.8% / 43.5% |
| Claude Code | Repair | 12 | 4 → 5 | 1 / 2 | 277,983 → 254,500 | $0.034027 → $0.026324 | 22.6% † | 25.3% † | -89.3% / 75.8% |
| Claude Code | Extraction | 6 | 2 → 2 | 0 / 0 | 13,524 → 13,524 | $0.007205 → $0.007205 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | Classification | 6 | 2 → 2 | 0 / 0 | 23,067 → 23,067 | $0.008250 → $0.008250 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | Writing | 6 | 4 → 4 | 0 / 0 | 22,524 → 22,524 | $0.003843 → $0.003843 | 0.0% | 0.0% | 0.0% / 0.0% |
