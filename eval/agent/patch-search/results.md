# Test-backed suggestions in 144 coding sessions

[How to reproduce](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/patch-search.html) · [All attempts](../../../docs/reporter/patch-search.csv)

The pilot requires 30% savings per verified repair at both prices, at least one received hint and no lost working or verified repairs in each round and overall. Codex missed these checks. Claude Code missed these checks. The integration remains optional. Both clients used local Qwen3 4B Instruct.

## Can a local search find the fix?

Each cell counts correct proposals / wrong proposals / no proposal. A correct edit passed all five project tests and eight withheld tests. The three authors supplied 18 new projects. The 42 earlier projects informed development and stay separate.

| Selector · visible checks | New projects | Earlier projects |
|---|---:|---:|
| Earlier scanner · 2 | 1 / 0 / 17 | 1 / 0 / 41 |
| Acorn · 2 | 5 / 0 / 13 | 7 / 1 / 34 |
| Acorn · 5 | 5 / 0 / 13 | 10 / 0 / 32 |

## What did the agents deliver?

Read each pair as original → search enabled. The client still chose its own edits. A working repair passed all 13 cases. Verification also required normal completion, a passing report on the final save and, where requested, a failing report before proposing the first edit. Local probes never count as these reports. First and final passes coincide.

| Client | Round | Each side | Working | Verified | Lost / gained | Tokens | USD per verified | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | 18 | 10 → 10 | 7 → 5 | 3 / 1 | 564,891 → 621,773 | $0.019303 → — | — | — |
| Codex | 2 | 18 | 9 → 9 | 6 → 5 | 2 / 1 | 584,466 → 584,371 | $0.024179 → $0.027971 | -15.68% | -19.27% |
| Codex | Both | 36 | 19 → 19 | 13 → 10 | 5 / 2 | 1,149,357 → 1,206,144 | $0.021553 → — | — † | — † |
| Claude Code | 1 | 18 | 11 → 11 | 9 → 9 | 1 / 1 | 357,164 → 339,583 | $0.019420 → $0.018371 | 5.40% | 5.30% |
| Claude Code | 2 | 18 | 12 → 12 | 9 → 10 | 0 / 1 | 362,250 → 338,321 | $0.019245 → $0.016374 | 14.91% | 15.97% |
| Claude Code | Both | 36 | 23 → 23 | 18 → 19 | 1 / 2 | 719,414 → 677,904 | $0.019332 → $0.017320 | 10.41% | 10.92% |

Positive savings mean lower cost per verified repair. Rates per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full price charges $1 for all input. A dash means a price or saving is undefined. A † flags a missing comparison, a different decision on the target or a reversal in cost or repair counts across rounds and the pooled result. A tie is neutral. All known charges count, including failures.

## Where did the work go?

| Client | Setup | Attempts | Known calls | Missing charges | Fresh | Reads | Writes | Output | Known USD | USD per verified at full price |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | Original | 36 | 188 | 0 | 43,870 | 1,073,238 | 0 | 32,249 | $0.280190 | $0.095854 |
| Codex | Search | 36 | 195 | 1 | 51,608 | 1,120,887 | 0 | 33,649 | $0.298293 | — |
| Claude Code | Original | 36 | 228 | 0 | 117,383 | 558,339 | 0 | 43,692 | $0.347985 | $0.047249 |
| Claude Code | Search | 36 | 220 | 0 | 114,352 | 522,943 | 0 | 40,609 | $0.329082 | $0.042091 |

There was no provider bill. These local estimates exclude hardware, electricity and evaluation. Search time covers work inside the first full read, including candidate checks. A probe runs both suites on one snapshot. A search can end without probing if the parser found no candidates.

| Client with search | Reads considered | Probes | Seconds | Hints offered | Hints received | Final file matched a received suggestion | Working losses / gains |
|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | 32 | 186 | 108.1 | 10 | 10 | 2 | 2 / 2 |
| Claude Code | 32 | 194 | 77.5 | 10 | 10 | 0 | 0 / 0 |

Missing usage invalidates the affected round and pooled savings. The recording omits the tool history for that attempt. Search, time, token and call totals are lower bounds. Blank CSV cells mark unknown costs and tool activity. These sessions count as failures.

### Could the missing charge change the decision?

Where the original price is complete and search has at least one verified fix, the 30% target allows total spend of 0.70 × original cost per verified fix × verified fixes with search. Unknown nonnegative charges can only increase spend. A total within budget so far leaves the result unresolved.

| Client | Round | Read price | Allowed total | Known search spend | Budget check |
|---|---|---:|---:|---:|---|
| Codex | 1 | 10% | $0.067559 | $0.158438 | Already over |
| Codex | 1 | Full | $0.305344 | $0.675566 | Already over |
| Codex | Both | 10% | $0.150871 | $0.298293 | Already over |
| Codex | Both | Full | $0.670979 | $1.307091 | Already over |

An exact match means identical bytes. The agent may have reached the same edit independently. The two setups can also produce different answers on tasks without a hint.

## Checks requested by the user

| Client | Saved | Failure seen before first edit when required | Pass seen after final save | Incomplete sessions |
|---|---:|---:|---:|---:|
| Codex | 33 → 28 | 5 → 4 of 18 | 15 → 10 | 2 → 6 |
| Claude Code | 36 → 36 | 8 → 8 of 18 | 22 → 24 | 8 → 6 |

## Five projects where a suggestion was possible

Group membership comes from the independent screen before inference. Attempts retain the actual cache history, even when the agent never opened the target.

| Client | Round | Each side | Working | Verified | Lost / gained | Tokens | USD per verified | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | 5 | 4 → 4 | 4 → 3 | 1 / 0 | 155,722 → 171,002 | $0.008950 → $0.014009 | — | — |
| Codex | 2 | 5 | 4 → 5 | 4 → 3 | 1 / 0 | 156,378 → 150,237 | $0.008034 → $0.010256 | -27.65% | -27.95% |
| Codex | Both | 10 | 8 → 9 | 8 → 6 | 2 / 0 | 312,100 → 321,239 | $0.008492 → $0.012133 | — † | — † |
| Claude Code | 1 | 5 | 5 → 5 | 4 → 4 | 1 / 1 | 93,449 → 75,868 | $0.010977 → $0.008616 | 21.51% | 20.52% |
| Claude Code | 2 | 5 | 5 → 5 | 3 → 4 | 0 / 1 | 99,465 → 75,536 | $0.014475 → $0.008492 | 41.33% | 43.55% |
| Claude Code | Both | 10 | 10 → 10 | 7 → 8 | 1 / 2 | 192,914 → 151,404 | $0.012476 → $0.008554 | 31.44% † | 32.34% † |

## Thirteen projects without a qualifying suggestion

Group membership comes from the independent screen before inference. Attempts retain the actual cache history, even when the agent never opened the target.

| Client | Round | Each side | Working | Verified | Lost / gained | Tokens | USD per verified | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | 1 | 13 | 6 → 6 | 3 → 2 | 2 / 1 | 409,169 → 450,771 | $0.033106 → — | — | — |
| Codex | 2 | 13 | 5 → 4 | 2 → 2 | 1 / 1 | 428,088 → 434,134 | $0.056467 → $0.054543 | 3.41% | -0.60% |
| Codex | Both | 26 | 11 → 10 | 5 → 4 | 3 / 2 | 837,257 → 884,905 | $0.042450 → — | — † | — † |
| Claude Code | 1 | 13 | 6 → 6 | 5 → 5 | 0 / 0 | 263,715 → 263,715 | $0.026175 → $0.026175 | 0.00% | 0.00% |
| Claude Code | 2 | 13 | 7 → 7 | 6 → 6 | 0 / 0 | 262,785 → 262,785 | $0.021629 → $0.021629 | 0.00% | 0.00% |
| Claude Code | Both | 26 | 13 → 13 | 11 → 11 | 0 / 0 | 526,500 → 526,500 | $0.023696 → $0.023696 | 0.00% | 0.00% |

## By language

Each language has six different projects. These are descriptive subsets. The dashboard also separates the two rounds.

| Client | Language | Working | Verified | Lost / gained | Tokens | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | en | 6 → 7 | 3 → 0 | 3 / 0 | 335,906 → 337,980 | — † | — † |
| Codex | es | 7 → 7 | 4 → 5 | 1 / 2 | 432,726 → 443,956 | — † | — † |
| Codex | fr | 6 → 5 | 6 → 5 | 1 / 0 | 380,725 → 424,208 | — † | — † |
| Claude Code | en | 10 → 10 | 7 → 6 | 1 / 0 | 223,456 → 200,309 | -3.88% † | -3.79% † |
| Claude Code | es | 5 → 5 | 4 → 5 | 0 / 1 | 241,977 → 234,644 | 20.67% † | 22.09% † |
| Claude Code | fr | 8 → 8 | 7 → 8 | 0 / 1 | 253,981 → 242,951 | 16.31% † | 16.48% † |
