# Interrupted agent comparisons

## Hindi

The [original plan](plan.json) allows a restart only between complete sets of three matched blocks. Collection stopped at session 129 during client result processing. The runner could not confirm Claude Code's final result against the provider records. Seven metered calls were already on disk for that attempt. The last two each generated the maximum 2,048 tokens. The cause of the discrepancy is unresolved.

The first 96 Spanish sessions and the first 24 Hindi Codex sessions belong to completed three-block groups. The following nine Hindi Claude Code attempts do not. We retained their records privately. All nine starts and their recorded charges appear below. There is no verified final result for the interrupted attempt, so its recorded spend is a lower bound. No delivery can be credited to that attempt. We cannot calculate a paired savings figure for this incomplete group.

| Guide | Started | Finished | Calls | New input | Cache reads | Cache writes | Output | Discounted USD | Full input USD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Translated | 8 | 8 | 22 | 27,660 | 50,435 | 0 | 3,346 | $0.0460875 | $0.091479 |
| English | 1 | 0 | 7 | 3,726 | 21,127 | 0 | 4,567 | ≥$0.0241067 | ≥$0.043121 |
| Total | 9 | 8 | 29 | 31,386 | 71,562 | 0 | 7,913 | ≥$0.0701942 | ≥$0.134600 |

These 110,861 tokens and illustrative costs are additional evaluation work. The [prices](plan.json) use a local model with no provider bill.

### Recovery decision before the Hindi replication

1. Run the independent Japanese study under the [frozen revision](https://github.com/DattaDhebe/ape/tree/e725e560bcb93e16af734a2d2b95e193fc112fc5) with its original language-specific checks. No cache or partial block crosses language boundaries.
2. Use a fresh private copy of that revision for **one** Hindi replication. Carry forward only the completed first Codex group. Run the full three-block Claude Code comparison from the start, then follow the original schedule. No interrupted block can supply a replacement observation. Keep the same instructions, model digest, tools, budgets, price schedules and grading.
3. Keep the original interruption visible independently of the replication. Treat Hindi Claude Code as **inconclusive** for both thresholds regardless of the replication result. If the error repeats, stop this replication and publish the available evidence without filling missing rows.

### Hindi replication outcome

The replication stopped at the same point. The input total reported by the client disagreed with the provider records. The translated block also had one failed model stream with invalid tool arguments and no verified final usage. That attempt failed and the remaining tasks started in a cold process. The seven metered calls in the English block remain separate from this missing charge.

| Guide | Started | Terminal records | Metered calls | New input | Cache reads | Cache writes | Output | Discounted USD | Full input USD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Translated | 8 | 8 | 23 | 27,824 | 53,072 | 0 | 2,841 | ≥$0.0444952 | ≥$0.092260 |
| English | 1 | 0 | 7 | 4,141 | 19,644 | 0 | 2,965 | ≥$0.0179654 | ≥$0.035645 |
| Total | 9 | 8 | 30 | 31,965 | 72,716 | 0 | 5,806 | ≥$0.0624606 | ≥$0.127905 |

These are 110,487 additional recorded tokens. Neither Claude Code group is complete. Only the original first round for Codex (24 sessions) can be compared for Hindi. It has no second round because that part of the schedule was never reached.

## Japanese

A separate comparison stopped on the fourth task of the first block of round two. Claude Code's final input count disagreed with the provider totals. The original first round has two complete matched groups. We preserved the incomplete second round separately with all four starts and charges. No confirmed delivery is available for the fourth attempt.

| Guide | Started | Finished | Calls | New input | Cache reads | Cache writes | Output | Discounted USD | Full input USD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Project only | 4 | 3 | 12 | 11,483 | 25,715 | 0 | 4,458 | ≥$0.0318865 | ≥$0.055030 |

This adds 41,656 recorded tokens. We apply the same recovery rule here. Allow one independent second round from the last complete group using the original frozen files and settings. Disqualify Japanese Claude Code from cost targets even if that round completes. If the error repeats, publish only the complete matched groups and account for the partial ones separately.

### Japanese replication outcome

The replication stopped during the English block with another client input discrepancy. The first round is the only complete comparison for both clients. The Codex second round was never reached.

| Guide | Started | Finished | Calls | New input | Cache reads | Cache writes | Output | Discounted USD | Full input USD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Project only | 8 | 8 | 23 | 19,964 | 42,571 | 0 | 5,622 | $0.0467091 | $0.085023 |
| English | 4 | 3 | 11 | 10,663 | 17,860 | 0 | 2,910 | ≥$0.0240890 | ≥$0.040163 |
| Total | 12 | 11 | 34 | 30,627 | 60,431 | 0 | 8,532 | ≥$0.0707981 | ≥$0.125186 |

## Total unmatched work

The Japanese replication adds 99,590 recorded tokens. Across all four interrupted groups, **34 attempts started, 30 have terminal records, 105 calls have recorded charges and one additional model stream lacks verified usage**. The known minimum is 362,594 tokens, or $0.2353394 at discounted rates and $0.442721 at full input prices. These are estimates with no provider bill. The client discrepancies prevent a fully reconciled total. A failed or partial group contributes no paired win, loss or estimated saving.

The [matched analysis](README.md) includes the other 168 starts. It excludes these 34 unmatched starts from its denominators and paired costs. The 288-session plan did not finish. No complete block was counted twice when material was carried into a separate checkout.
