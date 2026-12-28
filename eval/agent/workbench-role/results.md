# Short native roles in temporary projects

[Method and limitations](README.md) · [Interactive results](https://dattadhebe.github.io/ape/reporter/workbench-role.html) · [All 288 attempts as CSV](../../../docs/reporter/workbench-role.csv)

Each setup has 48 sessions per client. One attempt includes every tool turn and internal repair. First and eventual passes coincide. Lost and gained count individual changes on matched tasks.

Savings compare estimated USD per success with discounted cache reads. Negative savings mean higher cost. Full price removes cache discounts on the same calls. The last column in each workload table compares the two rounds at discounted rates.

A dash means zero passes or missing usage made the estimate undefined. A ≥ marks a minimum known total. A † flags an inconclusive comparison at that price because a round lacked a defined comparison, the target decision varied between rounds or a usage gap affected the shared cache. Savings alone cannot qualify a setup.

## Stock → Short role

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 48 | 9 → 11 | 0 / 2 | 648,544 → 281,538 | $0.014981 → $0.007153 | 52.3% † | 63.4% † | 53.0% / 51.7% |
| Codex | Repair | 12 | 5 → 5 | 0 / 0 | 388,297 → 193,180 | $0.018154 → $0.011496 | 36.7% † | 49.1% † | 38.4% / 34.7% |
| Codex | Extraction | 12 | 2 → 4 | 0 / 2 | 109,509 → 41,271 | $0.009016 → $0.002538 | 71.8% | 80.4% | 70.0% / 73.7% |
| Codex | Classification | 12 | 0 → 0 | 0 / 0 | 64,203 → 23,364 | — → — | — † | — † | — / — |
| Codex | Writing | 12 | 2 → 2 | 0 / 0 | 86,535 → 23,723 | $0.008710 → $0.003523 | 59.5% | 71.4% | 57.5% / 60.7% |
| Claude Code | **All** | 48 | 14 → 14 | 6 / 6 | 357,225 → 316,415 | $0.015310 → $0.015331 | -0.1% | 2.5% | -0.5% / 0.2% |
| Claude Code | Repair | 12 | 4 → 2 | 2 / 0 | 257,503 → 209,559 | $0.031685 → $0.074172 | -134.1% | -85.8% | -136.9% / -131.3% |
| Claude Code | Extraction | 12 | 4 → 10 | 0 / 6 | 30,902 → 45,122 | $0.007655 → $0.002422 | 68.4% | 42.6% | 69.4% / 67.3% |
| Claude Code | Classification | 12 | 0 → 0 | 0 / 0 | 25,307 → 31,176 | — → — | — † | — † | — / — |
| Claude Code | Writing | 12 | 6 → 2 | 4 / 0 | 43,513 → 30,558 | $0.005128 → $0.010126 | -97.5% | -118.3% | -96.5% / -98.4% |

## Stock → Role + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 48 | 9 → 11 | 1 / 3 | 648,544 → 282,248 | $0.014981 → $0.007784 | 48.0% | 62.4% | 58.2% / 35.7% |
| Codex | Repair | 12 | 5 → 5 | 1 / 1 | 388,297 → 193,796 | $0.018154 → $0.012830 | 29.3% † | 47.2% † | 54.9% / -11.3% |
| Codex | Extraction | 12 | 2 → 4 | 0 / 2 | 109,509 → 41,365 | $0.009016 → $0.002607 | 71.1% | 80.2% | 71.2% / 71.0% |
| Codex | Classification | 12 | 0 → 0 | 0 / 0 | 64,203 → 23,364 | — → — | — † | — † | — / — |
| Codex | Writing | 12 | 2 → 2 | 0 / 0 | 86,535 → 23,723 | $0.008710 → $0.003523 | 59.5% | 71.4% | 57.5% / 60.7% |
| Claude Code | **All** | 48 | 14 → 15 | 6 / 7 | 357,225 → 263,048 | $0.015310 → $0.010009 | 34.6% | 29.7% | 31.6% / 37.3% |
| Claude Code | Repair | 12 | 4 → 3 | 2 / 1 | 257,503 → 156,192 | $0.031685 → $0.027951 | 11.8% † | 16.1% † | -28.2% / 31.8% |
| Claude Code | Extraction | 12 | 4 → 10 | 0 / 6 | 30,902 → 45,122 | $0.007655 → $0.002422 | 68.4% | 42.6% | 69.4% / 67.3% |
| Claude Code | Classification | 12 | 0 → 0 | 0 / 0 | 25,307 → 31,176 | — → — | — † | — † | — / — |
| Claude Code | Writing | 12 | 6 → 2 | 4 / 0 | 43,513 → 30,558 | $0.005128 → $0.010126 | -97.5% | -118.3% | -96.5% / -98.4% |

## Short role → Role + reporter

| Agent | Workload | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price | Saved in rounds 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | **All** | 48 | 11 → 11 | 1 / 1 | 281,538 → 282,248 | $0.007153 → $0.007784 | -8.8% | -2.7% | 11.0% / -33.2% |
| Codex | Repair | 12 | 5 → 5 | 1 / 1 | 193,180 → 193,796 | $0.011496 → $0.012830 | -11.6% | -3.7% | 26.8% / -70.4% |
| Codex | Extraction | 12 | 4 → 4 | 0 / 0 | 41,271 → 41,365 | $0.002538 → $0.002607 | -2.7% | -0.6% | 3.8% / -10.1% |
| Codex | Classification | 12 | 0 → 0 | 0 / 0 | 23,364 → 23,364 | — → — | — † | — † | — / — |
| Codex | Writing | 12 | 2 → 2 | 0 / 0 | 23,723 → 23,723 | $0.003523 → $0.003523 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | **All** | 48 | 14 → 15 | 0 / 1 | 316,415 → 263,048 | $0.015331 → $0.010009 | 34.7% | 27.9% † | 31.9% / 37.1% |
| Claude Code | Repair | 12 | 2 → 3 | 0 / 1 | 209,559 → 156,192 | $0.074172 → $0.027951 | 62.3% | 54.9% | 45.9% / 70.5% |
| Claude Code | Extraction | 12 | 10 → 10 | 0 / 0 | 45,122 → 45,122 | $0.002422 → $0.002422 | 0.0% | 0.0% | 0.0% / 0.0% |
| Claude Code | Classification | 12 | 0 → 0 | 0 / 0 | 31,176 → 31,176 | — → — | — † | — † | — / — |
| Claude Code | Writing | 12 | 2 → 2 | 0 / 0 | 30,558 → 30,558 | $0.010126 → $0.010126 | 0.0% | 0.0% | 0.0% / 0.0% |

## What the agent received

| Client | Setup | Read first | Received first read | Received source | Passed with source | Received passing check | Working fixes | Delivered fixes |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Stock | 0/18 | 0/18 | 6/18 | 0/18 | 6/12 | 7/12 | 5/12 |
| Codex | Short role | 0/18 | 0/18 | 4/18 | 0/18 | 6/12 | 7/12 | 5/12 |
| Codex | Role + reporter | 0/18 | 0/18 | 4/18 | 0/18 | 6/12 | 7/12 | 5/12 |
| Claude Code | Stock | 0/18 | 0/18 | 5/18 | 2/18 | 5/12 | 6/12 | 4/12 |
| Claude Code | Short role | 0/18 | 0/18 | 18/18 | 8/18 | 2/12 | 2/12 | 2/12 |
| Claude Code | Role + reporter | 0/18 | 0/18 | 18/18 | 8/18 | 4/12 | 4/12 | 3/12 |

The first four measures cover requests requiring a document. The first action can read it without the response reaching a subsequent model call. A later read or search can also supply the source. The last three measures cover repairs. A passing check must reach the agent after the final save. Working fixes pass 13 executable cases. Delivery also requires the requested receipts and a completed session.

## Charges including failed attempts

| Client | Setup | Calls | Fresh | Cached | Written to cache | Output | Estimated total | Of which failed | Limit | Exit | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | Stock | 113 | 23,752 | 612,330 | 0 | 12,462 | $0.1348330 | $0.1003491 | 0 | 0 | 0 |
| Codex | Short role | 118 | 19,358 | 253,692 | 0 | 8,488 | $0.0786792 | $0.0609449 | 2 | 0 | 0 |
| Codex | Role + reporter | 120 | 16,106 | 255,141 | 0 | 11,001 | $0.0856241 | $0.0684521 | 3 | 0 | 0 |
| Claude Code | Stock | 128 | 115,518 | 222,567 | 0 | 19,140 | $0.2143347 | $0.1617873 | 3 | 0 | 0 |
| Claude Code | Short role | 166 | 76,221 | 210,862 | 0 | 29,332 | $0.2146352 | $0.1862414 | 4 | 2 | 0 |
| Claude Code | Role + reporter | 163 | 66,448 | 180,181 | 0 | 16,419 | $0.1501421 | $0.1098674 | 0 | 0 | 0 |

Token categories are disjoint. Failed spend is part of the total. It includes all known work on unsuccessful sessions, including wrong answers and incomplete deliveries. Limit and exit count sessions. Gaps count sessions with incomplete usage records.

## Results by language

Each language uses different projects. Language comparisons are descriptive. Use the interactive filters for individual workloads and rounds.

| Client | Language | Setup | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | English | Stock → Short role | 16 | 2 → 4 | 0 / 2 | 249,727 → 108,328 | $0.0285869 → $0.0090954 | 68.2% | 77.1% |
| Codex | Spanish | Stock → Short role | 16 | 4 → 4 | 0 / 0 | 186,203 → 79,037 | $0.0083864 → $0.0043496 | 48.1% | 57.6% |
| Codex | French | Stock → Short role | 16 | 3 → 3 | 0 / 0 | 212,614 → 94,173 | $0.0147045 → $0.0082998 | 43.6% † | 54.5% † |
| Codex | English | Stock → Role + reporter | 16 | 2 → 4 | 0 / 2 | 249,727 → 108,081 | $0.0285869 → $0.0092291 | 67.7% † | 76.9% † |
| Codex | Spanish | Stock → Role + reporter | 16 | 4 → 4 | 0 / 0 | 186,203 → 78,014 | $0.0083864 → $0.0058224 | 30.6% † | 55.2% |
| Codex | French | Stock → Role + reporter | 16 | 3 → 3 | 1 / 1 | 212,614 → 96,153 | $0.0147045 → $0.0084727 | 42.4% † | 53.3% † |
| Codex | English | Short role → Role + reporter | 16 | 4 → 4 | 0 / 0 | 108,328 → 108,081 | $0.0090954 → $0.0092291 | -1.5% | -0.7% |
| Codex | Spanish | Short role → Role + reporter | 16 | 4 → 4 | 0 / 0 | 79,037 → 78,014 | $0.0043496 → $0.0058224 | -33.9% | -5.6% |
| Codex | French | Short role → Role + reporter | 16 | 3 → 3 | 1 / 1 | 94,173 → 96,153 | $0.0082998 → $0.0084727 | -2.1% † | -2.6% † |
| Claude Code | English | Stock → Short role | 16 | 4 → 4 | 2 / 2 | 139,506 → 106,860 | $0.0191584 → $0.0153437 | 19.9% | 20.4% |
| Claude Code | Spanish | Stock → Short role | 16 | 6 → 8 | 0 / 2 | 117,910 → 120,406 | $0.0116061 → $0.0134217 | -15.6% | 2.9% |
| Claude Code | French | Stock → Short role | 16 | 4 → 2 | 4 / 2 | 99,809 → 89,149 | $0.0170161 → $0.0229435 | -34.8% | -70.3% |
| Claude Code | English | Stock → Role + reporter | 16 | 4 → 5 | 2 / 3 | 139,506 → 101,325 | $0.0191584 → $0.0122846 | 35.9% | 37.5% |
| Claude Code | Spanish | Stock → Role + reporter | 16 | 6 → 8 | 0 / 2 | 117,910 → 76,932 | $0.0116061 → $0.0057795 | 50.2% | 49.6% |
| Claude Code | French | Stock → Role + reporter | 16 | 4 → 2 | 4 / 2 | 99,809 → 84,791 | $0.0170161 → $0.0212415 | -24.8% | -61.7% |
| Claude Code | English | Short role → Role + reporter | 16 | 4 → 5 | 0 / 1 | 106,860 → 101,325 | $0.0153437 → $0.0122846 | 19.9% | 21.5% † |
| Claude Code | Spanish | Short role → Role + reporter | 16 | 8 → 8 | 0 / 0 | 120,406 → 76,932 | $0.0134217 → $0.0057795 | 56.9% | 48.1% |
| Claude Code | French | Short role → Role + reporter | 16 | 2 → 2 | 0 / 0 | 89,149 → 84,791 | $0.0229435 → $0.0212415 | 7.4% | 5.0% |
