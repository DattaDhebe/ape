# Does a conditional summary help?

[Explore all 512 replies](https://dattadhebe.github.io/ape/scope/contract.html) · [Method](README.md) · [CSV](../../../docs/scope/contract.csv) · [Public measurements and ballots](evidence.json)

**1/8 client and workload pairs qualified.** 512/512 openings matched after removing only the added rule from a comparison copy. 512/512 attempts had final usage. No retries. First and eventual pass counts are identical.

## Four setups

Each row contains 16 distinct requests repeated four times. The repeat uses an unchanged project. Current APE requests a brief summary. Conditional defers to the requested format. Every setup keeps the client role and existing project rules.

| Client | Setup | Pass | Tokens | Est. spend | Per pass | Full per pass | Passes by round |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Original | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 | 6 · 6 · 6 · 6 |
| Codex | Repeat | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 | 6 · 6 · 6 · 6 |
| Codex | Current APE | 32/64 | 355,495 | $0.0720700 | $0.0022522 | $0.0113157 | 8 · 8 · 8 · 8 |
| Codex | Conditional | 33/64 | 355,895 | $0.0721940 | $0.0021877 | $0.0109864 | 8 · 8 · 9 · 8 |
| Claude Code | Original | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 | 8 · 8 · 8 · 8 |
| Claude Code | Repeat | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 | 8 · 8 · 8 · 8 |
| Claude Code | Current APE | 32/64 | 112,276 | $0.1158934 | $0.0036217 | $0.0036575 | 8 · 8 · 8 · 8 |
| Claude Code | Conditional | 26/64 | 112,534 | $0.1157734 | $0.0044528 | $0.0044969 | 6 · 7 · 6 · 7 |

Estimated USD per million tokens use $1 for input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full pricing uses $1 for reads. Setup over 200 uses cost $0 in provider fees. There was no hosted bill. Spend includes failed attempts. Zero passes leave cost per success undefined. A missing charge makes totals unknown.

## Decision by workload

Both originals must clear the target in every round and pooled at both prices with no lost pass. The conditional guide must also keep every current pass and avoid increasing pooled unit cost versus current APE at either price. The final decision requires all eight rows.

| Client | Task | Original | Repeat | Current APE | Conditional | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Repairs | 4/16 | 4/16 | 5/16 | 8/16 | Target |
| Codex | Extraction | 4/16 | 4/16 | 4/16 | 4/16 | Below target |
| Codex | Classification | 12/16 | 12/16 | 12/16 | 12/16 | Below target |
| Codex | Writing | 4/16 | 4/16 | 11/16 | 9/16 | Lost a current pass |
| Claude Code | Repairs | 4/16 | 4/16 | 8/16 | 6/16 | Lost a baseline pass |
| Claude Code | Extraction | 12/16 | 12/16 | 12/16 | 8/16 | Lost a baseline pass |
| Claude Code | Classification | 12/16 | 12/16 | 12/16 | 12/16 | Below target |
| Claude Code | Writing | 4/16 | 4/16 | 0/16 | 0/16 | Lost a baseline pass |

## Paired changes

Positive savings mean lower cost per success. The two percent columns use discounted and full-price cache reads. A dash means the ratio is unavailable. Gains and losses pair the same request and round. Pair decisions include the separate round checks. A comparison with current APE is diagnostic and has its own adoption rule above.

| Client | Task | From → to | Gained | Lost | Savings | Full | Pair decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repairs | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Codex | Extraction | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Codex | Classification | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Codex | Writing | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Codex | All tasks | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Claude Code | Repairs | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Claude Code | Extraction | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Claude Code | Classification | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Claude Code | Writing | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Claude Code | All tasks | Original → Repeat | 0 | 0 | 0.00% | 0.00% | miss |
| Codex | Repairs | Original → Current APE | 4 | 3 | 18.73% | 18.73% | miss |
| Codex | Extraction | Original → Current APE | 0 | 0 | 0.40% | -1.27% | miss |
| Codex | Classification | Original → Current APE | 0 | 0 | -1.40% | -1.55% | miss |
| Codex | Writing | Original → Current APE | 7 | 0 | 63.03% | 63.05% | target |
| Codex | All tasks | Original → Current APE | 11 | 3 | 24.14% | 23.87% | miss |
| Claude Code | Repairs | Original → Current APE | 4 | 0 | 47.37% | 47.40% | target |
| Claude Code | Extraction | Original → Current APE | 0 | 0 | -5.09% | -5.03% | miss |
| Claude Code | Classification | Original → Current APE | 0 | 0 | -5.16% | -5.10% | miss |
| Claude Code | Writing | Original → Current APE | 0 | 4 | — | — | inconclusive |
| Claude Code | All tasks | Original → Current APE | 4 | 4 | -5.28% | -5.22% | miss |
| Codex | Repairs | Original → Conditional | 4 | 0 | 49.11% | 49.14% | target |
| Codex | Extraction | Original → Conditional | 0 | 0 | 0.03% | -1.43% | miss |
| Codex | Classification | Original → Conditional | 0 | 0 | -1.50% | -1.66% | miss |
| Codex | Writing | Original → Conditional | 5 | 0 | 54.79% | 54.80% | target |
| Codex | All tasks | Original → Conditional | 9 | 0 | 26.31% | 26.09% | inconclusive |
| Claude Code | Repairs | Original → Conditional | 4 | 2 | 30.24% | 30.27% | miss |
| Claude Code | Extraction | Original → Conditional | 0 | 4 | -58.17% | -58.08% | miss |
| Claude Code | Classification | Original → Conditional | 0 | 0 | -5.53% | -5.47% | miss |
| Claude Code | Writing | Original → Conditional | 0 | 4 | — | — | inconclusive |
| Claude Code | All tasks | Original → Conditional | 4 | 10 | -29.44% | -29.37% | miss |
| Codex | Repairs | Repeat → Conditional | 4 | 0 | 49.11% | 49.14% | target |
| Codex | Extraction | Repeat → Conditional | 0 | 0 | 0.03% | -1.43% | miss |
| Codex | Classification | Repeat → Conditional | 0 | 0 | -1.50% | -1.66% | miss |
| Codex | Writing | Repeat → Conditional | 5 | 0 | 54.79% | 54.80% | target |
| Codex | All tasks | Repeat → Conditional | 9 | 0 | 26.31% | 26.09% | inconclusive |
| Claude Code | Repairs | Repeat → Conditional | 4 | 2 | 30.24% | 30.27% | miss |
| Claude Code | Extraction | Repeat → Conditional | 0 | 4 | -58.17% | -58.08% | miss |
| Claude Code | Classification | Repeat → Conditional | 0 | 0 | -5.53% | -5.47% | miss |
| Claude Code | Writing | Repeat → Conditional | 0 | 4 | — | — | inconclusive |
| Claude Code | All tasks | Repeat → Conditional | 4 | 10 | -29.44% | -29.37% | miss |
| Codex | Repairs | Current APE → Conditional | 3 | 0 | 37.38% | 37.42% | inconclusive |
| Codex | Extraction | Current APE → Conditional | 0 | 0 | -0.38% | -0.15% | miss |
| Codex | Classification | Current APE → Conditional | 0 | 0 | -0.10% | -0.11% | miss |
| Codex | Writing | Current APE → Conditional | 0 | 2 | -22.30% | -22.35% | miss |
| Codex | All tasks | Current APE → Conditional | 3 | 2 | 2.86% | 2.91% | miss |
| Claude Code | Repairs | Current APE → Conditional | 0 | 2 | -32.56% | -32.57% | miss |
| Claude Code | Extraction | Current APE → Conditional | 0 | 4 | -50.52% | -50.51% | miss |
| Claude Code | Classification | Current APE → Conditional | 0 | 0 | -0.35% | -0.35% | miss |
| Claude Code | Writing | Current APE → Conditional | 0 | 0 | — | — | inconclusive |
| Claude Code | All tasks | Current APE → Conditional | 0 | 6 | -22.95% | -22.95% | miss |

## Delivery and accuracy

The two working-code columns count repairs that passed all ten tests. Only plain functions also satisfy the delivery requirement. Wrapped counts expected exact values inside one recognized wrapper. Repair output includes failed attempts with usage. An exit is a failed delivery. No missing charge counts as zero.

| Client | Setup | Delivered | Limit | Exit | Unknown usage | Plain replies | Working plain | Working fenced | Repair output tokens | Wrapped |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Original | 64 | 0 | 0 | 0 | 16 | 4 | 0 | 824 | 0 |
| Codex | Repeat | 64 | 0 | 0 | 0 | 16 | 4 | 0 | 824 | 0 |
| Codex | Current APE | 64 | 0 | 0 | 0 | 13 | 5 | 3 | 850 | 0 |
| Codex | Conditional | 64 | 0 | 0 | 0 | 16 | 8 | 0 | 856 | 0 |
| Claude Code | Original | 64 | 0 | 0 | 0 | 16 | 4 | 0 | 796 | 0 |
| Claude Code | Repeat | 64 | 0 | 0 | 0 | 16 | 4 | 0 | 796 | 0 |
| Claude Code | Current APE | 64 | 0 | 0 | 0 | 16 | 8 | 0 | 856 | 0 |
| Claude Code | Conditional | 64 | 0 | 0 | 0 | 16 | 6 | 0 | 786 | 0 |

128 delivered writing attempts produced 14 unique responses. Three independent AI reviewers assessed each response without client, setup or round labels. They disagreed on at least one criterion for 0 responses. Each of the four criteria required two votes. Identical responses to the same question share one ballot set.

## Usage by workload

These are known subtotals. Read and write tokens are separate from fresh input. The first price discounts reads. Unknown charges are excluded here and block total comparisons above.

| Client | Task | Setup | Calls metered | Fresh | Read | Write | Output | Est. spend | Full spend |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repairs | Original | 16/16 | 8,599 | 79,305 | 0 | 824 | $0.0198255 | $0.0912000 |
| Codex | Repairs | Repeat | 16/16 | 8,599 | 79,305 | 0 | 824 | $0.0198255 | $0.0912000 |
| Codex | Repairs | Current APE | 16/16 | 8,683 | 80,565 | 0 | 850 | $0.0201395 | $0.0926480 |
| Codex | Repairs | Conditional | 16/16 | 8,689 | 80,655 | 0 | 856 | $0.0201785 | $0.0927680 |
| Codex | Extraction | Original | 16/16 | 2,496 | 84,592 | 0 | 828 | $0.0142672 | $0.0904000 |
| Codex | Extraction | Repeat | 16/16 | 2,496 | 84,592 | 0 | 828 | $0.0142672 | $0.0904000 |
| Codex | Extraction | Current APE | 16/16 | 2,496 | 85,936 | 0 | 780 | $0.0142096 | $0.0915520 |
| Codex | Extraction | Conditional | 16/16 | 2,496 | 86,032 | 0 | 791 | $0.0142632 | $0.0916920 |
| Codex | Classification | Original | 16/16 | 12,734 | 74,018 | 0 | 56 | $0.0203598 | $0.0869760 |
| Codex | Classification | Repeat | 16/16 | 12,734 | 74,018 | 0 | 56 | $0.0203598 | $0.0869760 |
| Codex | Classification | Current APE | 16/16 | 12,902 | 75,194 | 0 | 56 | $0.0206454 | $0.0883200 |
| Codex | Classification | Conditional | 16/16 | 12,914 | 75,278 | 0 | 56 | $0.0206658 | $0.0884160 |
| Codex | Writing | Original | 16/16 | 6,867 | 79,305 | 0 | 500 | $0.0167975 | $0.0881720 |
| Codex | Writing | Repeat | 16/16 | 6,867 | 79,305 | 0 | 500 | $0.0167975 | $0.0881720 |
| Codex | Writing | Current APE | 16/16 | 6,951 | 80,565 | 0 | 517 | $0.0170755 | $0.0895840 |
| Codex | Writing | Conditional | 16/16 | 6,957 | 80,655 | 0 | 516 | $0.0170865 | $0.0896760 |
| Codex | All tasks | Original | 64/64 | 30,696 | 317,220 | 0 | 2,208 | $0.0712500 | $0.3567480 |
| Codex | All tasks | Repeat | 64/64 | 30,696 | 317,220 | 0 | 2,208 | $0.0712500 | $0.3567480 |
| Codex | All tasks | Current APE | 64/64 | 31,032 | 322,260 | 0 | 2,203 | $0.0720700 | $0.3621040 |
| Codex | All tasks | Conditional | 64/64 | 31,056 | 322,620 | 0 | 2,219 | $0.0721940 | $0.3625520 |
| Claude Code | Repairs | Original | 16/16 | 26,939 | 321 | 0 | 796 | $0.0301551 | $0.0304440 |
| Claude Code | Repairs | Repeat | 16/16 | 26,939 | 321 | 0 | 796 | $0.0301551 | $0.0304440 |
| Claude Code | Repairs | Current APE | 16/16 | 28,283 | 321 | 0 | 856 | $0.0317391 | $0.0320280 |
| Claude Code | Repairs | Conditional | 16/16 | 28,379 | 321 | 0 | 786 | $0.0315551 | $0.0318440 |
| Claude Code | Extraction | Original | 16/16 | 26,092 | 340 | 0 | 76 | $0.0264300 | $0.0267360 |
| Claude Code | Extraction | Repeat | 16/16 | 26,092 | 340 | 0 | 76 | $0.0264300 | $0.0267360 |
| Claude Code | Extraction | Current APE | 16/16 | 27,436 | 340 | 0 | 76 | $0.0277740 | $0.0280800 |
| Claude Code | Extraction | Conditional | 16/16 | 27,532 | 340 | 0 | 76 | $0.0278700 | $0.0281760 |
| Claude Code | Classification | Original | 16/16 | 25,809 | 295 | 0 | 56 | $0.0260625 | $0.0263280 |
| Claude Code | Classification | Repeat | 16/16 | 25,809 | 295 | 0 | 56 | $0.0260625 | $0.0263280 |
| Claude Code | Classification | Current APE | 16/16 | 27,153 | 295 | 0 | 56 | $0.0274065 | $0.0276720 |
| Claude Code | Classification | Conditional | 16/16 | 27,249 | 295 | 0 | 56 | $0.0275025 | $0.0277680 |
| Claude Code | Writing | Original | 16/16 | 25,198 | 318 | 0 | 552 | $0.0274378 | $0.0277240 |
| Claude Code | Writing | Repeat | 16/16 | 25,198 | 318 | 0 | 552 | $0.0274378 | $0.0277240 |
| Claude Code | Writing | Current APE | 16/16 | 26,542 | 318 | 0 | 600 | $0.0289738 | $0.0292600 |
| Claude Code | Writing | Conditional | 16/16 | 26,638 | 318 | 0 | 544 | $0.0288458 | $0.0291320 |
| Claude Code | All tasks | Original | 64/64 | 104,038 | 1,274 | 0 | 1,480 | $0.1100854 | $0.1112320 |
| Claude Code | All tasks | Repeat | 64/64 | 104,038 | 1,274 | 0 | 1,480 | $0.1100854 | $0.1112320 |
| Claude Code | All tasks | Current APE | 64/64 | 109,414 | 1,274 | 0 | 1,588 | $0.1158934 | $0.1170400 |
| Claude Code | All tasks | Conditional | 64/64 | 109,798 | 1,274 | 0 | 1,462 | $0.1157734 | $0.1169200 |

## Rounds and pooled results

| Client | Task | Round | Setup | Pass | Tokens | Est. spend | Per pass | Full per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repairs | 1 | Original | 1/4 | 22,186 | $0.0085411 | $0.0085411 | $0.0228160 |
| Codex | Repairs | 1 | Repeat | 1/4 | 22,186 | $0.0085411 | $0.0085411 | $0.0228160 |
| Codex | Repairs | 1 | Current APE | 1/4 | 22,524 | $0.0086583 | $0.0086583 | $0.0231600 |
| Codex | Repairs | 1 | Conditional | 2/4 | 22,545 | $0.0086541 | $0.0043270 | $0.0115860 |
| Codex | Repairs | 2 | Original | 1/4 | 22,186 | $0.0037828 | $0.0037828 | $0.0228160 |
| Codex | Repairs | 2 | Repeat | 1/4 | 22,186 | $0.0037828 | $0.0037828 | $0.0228160 |
| Codex | Repairs | 2 | Current APE | 2/4 | 22,526 | $0.0038324 | $0.0019162 | $0.0115840 |
| Codex | Repairs | 2 | Conditional | 2/4 | 22,545 | $0.0038148 | $0.0019074 | $0.0115860 |
| Codex | Repairs | 3 | Original | 1/4 | 22,170 | $0.0037188 | $0.0037188 | $0.0227520 |
| Codex | Repairs | 3 | Repeat | 1/4 | 22,170 | $0.0037188 | $0.0037188 | $0.0227520 |
| Codex | Repairs | 3 | Current APE | 1/4 | 22,524 | $0.0038244 | $0.0038244 | $0.0231600 |
| Codex | Repairs | 3 | Conditional | 2/4 | 22,565 | $0.0038948 | $0.0019474 | $0.0116260 |
| Codex | Repairs | 4 | Original | 1/4 | 22,186 | $0.0037828 | $0.0037828 | $0.0228160 |
| Codex | Repairs | 4 | Repeat | 1/4 | 22,186 | $0.0037828 | $0.0037828 | $0.0228160 |
| Codex | Repairs | 4 | Current APE | 1/4 | 22,524 | $0.0038244 | $0.0038244 | $0.0231600 |
| Codex | Repairs | 4 | Conditional | 2/4 | 22,545 | $0.0038148 | $0.0019074 | $0.0115860 |
| Codex | Repairs | All | Original | 4/16 | 88,728 | $0.0198255 | $0.0049564 | $0.0228000 |
| Codex | Repairs | All | Repeat | 4/16 | 88,728 | $0.0198255 | $0.0049564 | $0.0228000 |
| Codex | Repairs | All | Current APE | 5/16 | 90,098 | $0.0201395 | $0.0040279 | $0.0185296 |
| Codex | Repairs | All | Conditional | 8/16 | 90,200 | $0.0201785 | $0.0025223 | $0.0115960 |
| Codex | Extraction | 1 | Original | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 1 | Repeat | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 1 | Current APE | 1/4 | 22,304 | $0.0035564 | $0.0035564 | $0.0228920 |
| Codex | Extraction | 1 | Conditional | 1/4 | 22,332 | $0.0035748 | $0.0035748 | $0.0229320 |
| Codex | Extraction | 2 | Original | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 2 | Repeat | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 2 | Current APE | 1/4 | 22,300 | $0.0035404 | $0.0035404 | $0.0228760 |
| Codex | Extraction | 2 | Conditional | 1/4 | 22,332 | $0.0035748 | $0.0035748 | $0.0229320 |
| Codex | Extraction | 3 | Original | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 3 | Repeat | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 3 | Current APE | 1/4 | 22,304 | $0.0035564 | $0.0035564 | $0.0228920 |
| Codex | Extraction | 3 | Conditional | 1/4 | 22,323 | $0.0035388 | $0.0035388 | $0.0228960 |
| Codex | Extraction | 4 | Original | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 4 | Repeat | 1/4 | 21,979 | $0.0035668 | $0.0035668 | $0.0226000 |
| Codex | Extraction | 4 | Current APE | 1/4 | 22,304 | $0.0035564 | $0.0035564 | $0.0228920 |
| Codex | Extraction | 4 | Conditional | 1/4 | 22,332 | $0.0035748 | $0.0035748 | $0.0229320 |
| Codex | Extraction | All | Original | 4/16 | 87,916 | $0.0142672 | $0.0035668 | $0.0226000 |
| Codex | Extraction | All | Repeat | 4/16 | 87,916 | $0.0142672 | $0.0035668 | $0.0226000 |
| Codex | Extraction | All | Current APE | 4/16 | 89,212 | $0.0142096 | $0.0035524 | $0.0228880 |
| Codex | Extraction | All | Conditional | 4/16 | 89,319 | $0.0142632 | $0.0035658 | $0.0229230 |
| Codex | Classification | 1 | Original | 3/4 | 21,702 | $0.0027108 | $0.0009036 | $0.0072480 |
| Codex | Classification | 1 | Repeat | 3/4 | 21,702 | $0.0027108 | $0.0009036 | $0.0072480 |
| Codex | Classification | 1 | Current APE | 3/4 | 22,038 | $0.0027444 | $0.0009148 | $0.0073600 |
| Codex | Classification | 1 | Conditional | 3/4 | 22,062 | $0.0027468 | $0.0009156 | $0.0073680 |
| Codex | Classification | 2 | Original | 3/4 | 21,702 | $0.0074691 | $0.0024897 | $0.0072480 |
| Codex | Classification | 2 | Repeat | 3/4 | 21,702 | $0.0074691 | $0.0024897 | $0.0072480 |
| Codex | Classification | 2 | Current APE | 3/4 | 22,038 | $0.0075783 | $0.0025261 | $0.0073600 |
| Codex | Classification | 2 | Conditional | 3/4 | 22,062 | $0.0075861 | $0.0025287 | $0.0073680 |
| Codex | Classification | 3 | Original | 3/4 | 21,702 | $0.0027108 | $0.0009036 | $0.0072480 |
| Codex | Classification | 3 | Repeat | 3/4 | 21,702 | $0.0027108 | $0.0009036 | $0.0072480 |
| Codex | Classification | 3 | Current APE | 3/4 | 22,038 | $0.0027444 | $0.0009148 | $0.0073600 |
| Codex | Classification | 3 | Conditional | 3/4 | 22,062 | $0.0027468 | $0.0009156 | $0.0073680 |
| Codex | Classification | 4 | Original | 3/4 | 21,702 | $0.0074691 | $0.0024897 | $0.0072480 |
| Codex | Classification | 4 | Repeat | 3/4 | 21,702 | $0.0074691 | $0.0024897 | $0.0072480 |
| Codex | Classification | 4 | Current APE | 3/4 | 22,038 | $0.0075783 | $0.0025261 | $0.0073600 |
| Codex | Classification | 4 | Conditional | 3/4 | 22,062 | $0.0075861 | $0.0025287 | $0.0073680 |
| Codex | Classification | All | Original | 12/16 | 86,808 | $0.0203598 | $0.0016967 | $0.0072480 |
| Codex | Classification | All | Repeat | 12/16 | 86,808 | $0.0203598 | $0.0016967 | $0.0072480 |
| Codex | Classification | All | Current APE | 12/16 | 88,152 | $0.0206454 | $0.0017205 | $0.0073600 |
| Codex | Classification | All | Conditional | 12/16 | 88,248 | $0.0206658 | $0.0017222 | $0.0073680 |
| Codex | Writing | 1 | Original | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 1 | Repeat | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 1 | Current APE | 3/4 | 22,009 | $0.0030634 | $0.0010211 | $0.0074663 |
| Codex | Writing | 1 | Conditional | 2/4 | 22,031 | $0.0030578 | $0.0015289 | $0.0112075 |
| Codex | Writing | 2 | Original | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 2 | Repeat | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 2 | Current APE | 2/4 | 22,006 | $0.0030514 | $0.0015257 | $0.0111935 |
| Codex | Writing | 2 | Conditional | 2/4 | 22,031 | $0.0030578 | $0.0015289 | $0.0112075 |
| Codex | Writing | 3 | Original | 1/4 | 21,668 | $0.0077681 | $0.0077681 | $0.0220430 |
| Codex | Writing | 3 | Repeat | 1/4 | 21,668 | $0.0077681 | $0.0077681 | $0.0220430 |
| Codex | Writing | 3 | Current APE | 3/4 | 22,009 | $0.0078973 | $0.0026324 | $0.0074663 |
| Codex | Writing | 3 | Conditional | 3/4 | 22,035 | $0.0079131 | $0.0026377 | $0.0074770 |
| Codex | Writing | 4 | Original | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 4 | Repeat | 1/4 | 21,668 | $0.0030098 | $0.0030098 | $0.0220430 |
| Codex | Writing | 4 | Current APE | 3/4 | 22,009 | $0.0030634 | $0.0010211 | $0.0074663 |
| Codex | Writing | 4 | Conditional | 2/4 | 22,031 | $0.0030578 | $0.0015289 | $0.0112075 |
| Codex | Writing | All | Original | 4/16 | 86,672 | $0.0167975 | $0.0041994 | $0.0220430 |
| Codex | Writing | All | Repeat | 4/16 | 86,672 | $0.0167975 | $0.0041994 | $0.0220430 |
| Codex | Writing | All | Current APE | 11/16 | 88,033 | $0.0170755 | $0.0015523 | $0.0081440 |
| Codex | Writing | All | Conditional | 9/16 | 88,128 | $0.0170865 | $0.0018985 | $0.0099640 |
| Codex | All tasks | 1 | Original | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 1 | Repeat | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 1 | Current APE | 8/16 | 88,875 | $0.0180225 | $0.0022528 | $0.0113164 |
| Codex | All tasks | 1 | Conditional | 8/16 | 88,970 | $0.0180335 | $0.0022542 | $0.0113279 |
| Codex | All tasks | 2 | Original | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 2 | Repeat | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 2 | Current APE | 8/16 | 88,870 | $0.0180025 | $0.0022503 | $0.0113139 |
| Codex | All tasks | 2 | Conditional | 8/16 | 88,970 | $0.0180335 | $0.0022542 | $0.0113279 |
| Codex | All tasks | 3 | Original | 6/16 | 87,519 | $0.0177645 | $0.0029607 | $0.0148565 |
| Codex | All tasks | 3 | Repeat | 6/16 | 87,519 | $0.0177645 | $0.0029607 | $0.0148565 |
| Codex | All tasks | 3 | Current APE | 8/16 | 88,875 | $0.0180225 | $0.0022528 | $0.0113164 |
| Codex | All tasks | 3 | Conditional | 9/16 | 88,985 | $0.0180935 | $0.0020104 | $0.0100759 |
| Codex | All tasks | 4 | Original | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 4 | Repeat | 6/16 | 87,535 | $0.0178285 | $0.0029714 | $0.0148672 |
| Codex | All tasks | 4 | Current APE | 8/16 | 88,875 | $0.0180225 | $0.0022528 | $0.0113164 |
| Codex | All tasks | 4 | Conditional | 8/16 | 88,970 | $0.0180335 | $0.0022542 | $0.0113279 |
| Codex | All tasks | All | Original | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 |
| Codex | All tasks | All | Repeat | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 |
| Codex | All tasks | All | Current APE | 32/64 | 355,495 | $0.0720700 | $0.0022522 | $0.0113157 |
| Codex | All tasks | All | Conditional | 33/64 | 355,895 | $0.0721940 | $0.0021877 | $0.0109864 |
| Claude Code | Repairs | 1 | Original | 1/4 | 7,014 | $0.0075534 | $0.0075534 | $0.0076110 |
| Claude Code | Repairs | 1 | Repeat | 1/4 | 7,014 | $0.0075534 | $0.0075534 | $0.0076110 |
| Claude Code | Repairs | 1 | Current APE | 2/4 | 7,365 | $0.0079494 | $0.0039747 | $0.0040035 |
| Claude Code | Repairs | 1 | Conditional | 1/4 | 7,354 | $0.0078334 | $0.0078334 | $0.0078910 |
| Claude Code | Repairs | 2 | Original | 1/4 | 7,014 | $0.0075336 | $0.0075336 | $0.0076110 |
| Claude Code | Repairs | 2 | Repeat | 1/4 | 7,014 | $0.0075336 | $0.0075336 | $0.0076110 |
| Claude Code | Repairs | 2 | Current APE | 2/4 | 7,365 | $0.0079296 | $0.0039648 | $0.0040035 |
| Claude Code | Repairs | 2 | Conditional | 2/4 | 7,389 | $0.0079536 | $0.0039768 | $0.0040155 |
| Claude Code | Repairs | 3 | Original | 1/4 | 7,014 | $0.0075345 | $0.0075345 | $0.0076110 |
| Claude Code | Repairs | 3 | Repeat | 1/4 | 7,014 | $0.0075345 | $0.0075345 | $0.0076110 |
| Claude Code | Repairs | 3 | Current APE | 2/4 | 7,365 | $0.0079305 | $0.0039653 | $0.0040035 |
| Claude Code | Repairs | 3 | Conditional | 1/4 | 7,354 | $0.0078145 | $0.0078145 | $0.0078910 |
| Claude Code | Repairs | 4 | Original | 1/4 | 7,014 | $0.0075336 | $0.0075336 | $0.0076110 |
| Claude Code | Repairs | 4 | Repeat | 1/4 | 7,014 | $0.0075336 | $0.0075336 | $0.0076110 |
| Claude Code | Repairs | 4 | Current APE | 2/4 | 7,365 | $0.0079296 | $0.0039648 | $0.0040035 |
| Claude Code | Repairs | 4 | Conditional | 2/4 | 7,389 | $0.0079536 | $0.0039768 | $0.0040155 |
| Claude Code | Repairs | All | Original | 4/16 | 28,056 | $0.0301551 | $0.0075388 | $0.0076110 |
| Claude Code | Repairs | All | Repeat | 4/16 | 28,056 | $0.0301551 | $0.0075388 | $0.0076110 |
| Claude Code | Repairs | All | Current APE | 8/16 | 29,460 | $0.0317391 | $0.0039674 | $0.0040035 |
| Claude Code | Repairs | All | Conditional | 6/16 | 29,486 | $0.0315551 | $0.0052592 | $0.0053073 |
| Claude Code | Extraction | 1 | Original | 3/4 | 6,627 | $0.0066066 | $0.0022022 | $0.0022280 |
| Claude Code | Extraction | 1 | Repeat | 3/4 | 6,627 | $0.0066066 | $0.0022022 | $0.0022280 |
| Claude Code | Extraction | 1 | Current APE | 3/4 | 6,963 | $0.0069426 | $0.0023142 | $0.0023400 |
| Claude Code | Extraction | 1 | Conditional | 2/4 | 6,987 | $0.0069666 | $0.0034833 | $0.0035220 |
| Claude Code | Extraction | 2 | Original | 3/4 | 6,627 | $0.0066084 | $0.0022028 | $0.0022280 |
| Claude Code | Extraction | 2 | Repeat | 3/4 | 6,627 | $0.0066084 | $0.0022028 | $0.0022280 |
| Claude Code | Extraction | 2 | Current APE | 3/4 | 6,963 | $0.0069444 | $0.0023148 | $0.0023400 |
| Claude Code | Extraction | 2 | Conditional | 2/4 | 6,987 | $0.0069684 | $0.0034842 | $0.0035220 |
| Claude Code | Extraction | 3 | Original | 3/4 | 6,627 | $0.0066066 | $0.0022022 | $0.0022280 |
| Claude Code | Extraction | 3 | Repeat | 3/4 | 6,627 | $0.0066066 | $0.0022022 | $0.0022280 |
| Claude Code | Extraction | 3 | Current APE | 3/4 | 6,963 | $0.0069426 | $0.0023142 | $0.0023400 |
| Claude Code | Extraction | 3 | Conditional | 2/4 | 6,987 | $0.0069666 | $0.0034833 | $0.0035220 |
| Claude Code | Extraction | 4 | Original | 3/4 | 6,627 | $0.0066084 | $0.0022028 | $0.0022280 |
| Claude Code | Extraction | 4 | Repeat | 3/4 | 6,627 | $0.0066084 | $0.0022028 | $0.0022280 |
| Claude Code | Extraction | 4 | Current APE | 3/4 | 6,963 | $0.0069444 | $0.0023148 | $0.0023400 |
| Claude Code | Extraction | 4 | Conditional | 2/4 | 6,987 | $0.0069684 | $0.0034842 | $0.0035220 |
| Claude Code | Extraction | All | Original | 12/16 | 26,508 | $0.0264300 | $0.0022025 | $0.0022280 |
| Claude Code | Extraction | All | Repeat | 12/16 | 26,508 | $0.0264300 | $0.0022025 | $0.0022280 |
| Claude Code | Extraction | All | Current APE | 12/16 | 27,852 | $0.0277740 | $0.0023145 | $0.0023400 |
| Claude Code | Extraction | All | Conditional | 8/16 | 27,948 | $0.0278700 | $0.0034837 | $0.0035220 |
| Claude Code | Classification | 1 | Original | 3/4 | 6,540 | $0.0065064 | $0.0021688 | $0.0021940 |
| Claude Code | Classification | 1 | Repeat | 3/4 | 6,540 | $0.0065064 | $0.0021688 | $0.0021940 |
| Claude Code | Classification | 1 | Current APE | 3/4 | 6,876 | $0.0068424 | $0.0022808 | $0.0023060 |
| Claude Code | Classification | 1 | Conditional | 3/4 | 6,900 | $0.0068664 | $0.0022888 | $0.0023140 |
| Claude Code | Classification | 2 | Original | 3/4 | 6,540 | $0.0065244 | $0.0021748 | $0.0021940 |
| Claude Code | Classification | 2 | Repeat | 3/4 | 6,540 | $0.0065244 | $0.0021748 | $0.0021940 |
| Claude Code | Classification | 2 | Current APE | 3/4 | 6,876 | $0.0068604 | $0.0022868 | $0.0023060 |
| Claude Code | Classification | 2 | Conditional | 3/4 | 6,900 | $0.0068844 | $0.0022948 | $0.0023140 |
| Claude Code | Classification | 3 | Original | 3/4 | 6,540 | $0.0065064 | $0.0021688 | $0.0021940 |
| Claude Code | Classification | 3 | Repeat | 3/4 | 6,540 | $0.0065064 | $0.0021688 | $0.0021940 |
| Claude Code | Classification | 3 | Current APE | 3/4 | 6,876 | $0.0068424 | $0.0022808 | $0.0023060 |
| Claude Code | Classification | 3 | Conditional | 3/4 | 6,900 | $0.0068664 | $0.0022888 | $0.0023140 |
| Claude Code | Classification | 4 | Original | 3/4 | 6,540 | $0.0065253 | $0.0021751 | $0.0021940 |
| Claude Code | Classification | 4 | Repeat | 3/4 | 6,540 | $0.0065253 | $0.0021751 | $0.0021940 |
| Claude Code | Classification | 4 | Current APE | 3/4 | 6,876 | $0.0068613 | $0.0022871 | $0.0023060 |
| Claude Code | Classification | 4 | Conditional | 3/4 | 6,900 | $0.0068853 | $0.0022951 | $0.0023140 |
| Claude Code | Classification | All | Original | 12/16 | 26,160 | $0.0260625 | $0.0021719 | $0.0021940 |
| Claude Code | Classification | All | Repeat | 12/16 | 26,160 | $0.0260625 | $0.0021719 | $0.0021940 |
| Claude Code | Classification | All | Current APE | 12/16 | 27,504 | $0.0274065 | $0.0022839 | $0.0023060 |
| Claude Code | Classification | All | Conditional | 12/16 | 27,600 | $0.0275025 | $0.0022919 | $0.0023140 |
| Claude Code | Writing | 1 | Original | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 1 | Repeat | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 1 | Current APE | 0/4 | 6,865 | $0.0072385 | Undefined | Undefined |
| Claude Code | Writing | 1 | Conditional | 0/4 | 6,875 | $0.0072065 | Undefined | Undefined |
| Claude Code | Writing | 2 | Original | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 2 | Repeat | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 2 | Current APE | 0/4 | 6,865 | $0.0072385 | Undefined | Undefined |
| Claude Code | Writing | 2 | Conditional | 0/4 | 6,875 | $0.0072065 | Undefined | Undefined |
| Claude Code | Writing | 3 | Original | 1/4 | 6,517 | $0.0068743 | $0.0068743 | $0.0069310 |
| Claude Code | Writing | 3 | Repeat | 1/4 | 6,517 | $0.0068743 | $0.0068743 | $0.0069310 |
| Claude Code | Writing | 3 | Current APE | 0/4 | 6,865 | $0.0072583 | Undefined | Undefined |
| Claude Code | Writing | 3 | Conditional | 0/4 | 6,875 | $0.0072263 | Undefined | Undefined |
| Claude Code | Writing | 4 | Original | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 4 | Repeat | 1/4 | 6,517 | $0.0068545 | $0.0068545 | $0.0069310 |
| Claude Code | Writing | 4 | Current APE | 0/4 | 6,865 | $0.0072385 | Undefined | Undefined |
| Claude Code | Writing | 4 | Conditional | 0/4 | 6,875 | $0.0072065 | Undefined | Undefined |
| Claude Code | Writing | All | Original | 4/16 | 26,068 | $0.0274378 | $0.0068594 | $0.0069310 |
| Claude Code | Writing | All | Repeat | 4/16 | 26,068 | $0.0274378 | $0.0068594 | $0.0069310 |
| Claude Code | Writing | All | Current APE | 0/16 | 27,460 | $0.0289738 | Undefined | Undefined |
| Claude Code | Writing | All | Conditional | 0/16 | 27,500 | $0.0288458 | Undefined | Undefined |
| Claude Code | All tasks | 1 | Original | 8/16 | 26,698 | $0.0275209 | $0.0034401 | $0.0034760 |
| Claude Code | All tasks | 1 | Repeat | 8/16 | 26,698 | $0.0275209 | $0.0034401 | $0.0034760 |
| Claude Code | All tasks | 1 | Current APE | 8/16 | 28,069 | $0.0289729 | $0.0036216 | $0.0036575 |
| Claude Code | All tasks | 1 | Conditional | 6/16 | 28,116 | $0.0288729 | $0.0048122 | $0.0048600 |
| Claude Code | All tasks | 2 | Original | 8/16 | 26,698 | $0.0275209 | $0.0034401 | $0.0034760 |
| Claude Code | All tasks | 2 | Repeat | 8/16 | 26,698 | $0.0275209 | $0.0034401 | $0.0034760 |
| Claude Code | All tasks | 2 | Current APE | 8/16 | 28,069 | $0.0289729 | $0.0036216 | $0.0036575 |
| Claude Code | All tasks | 2 | Conditional | 7/16 | 28,151 | $0.0290129 | $0.0041447 | $0.0041857 |
| Claude Code | All tasks | 3 | Original | 8/16 | 26,698 | $0.0275218 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | 3 | Repeat | 8/16 | 26,698 | $0.0275218 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | 3 | Current APE | 8/16 | 28,069 | $0.0289738 | $0.0036217 | $0.0036575 |
| Claude Code | All tasks | 3 | Conditional | 6/16 | 28,116 | $0.0288738 | $0.0048123 | $0.0048600 |
| Claude Code | All tasks | 4 | Original | 8/16 | 26,698 | $0.0275218 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | 4 | Repeat | 8/16 | 26,698 | $0.0275218 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | 4 | Current APE | 8/16 | 28,069 | $0.0289738 | $0.0036217 | $0.0036575 |
| Claude Code | All tasks | 4 | Conditional | 7/16 | 28,151 | $0.0290138 | $0.0041448 | $0.0041857 |
| Claude Code | All tasks | All | Original | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | All | Repeat | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 |
| Claude Code | All tasks | All | Current APE | 32/64 | 112,276 | $0.1158934 | $0.0036217 | $0.0036575 |
| Claude Code | All tasks | All | Conditional | 26/64 | 112,534 | $0.1157734 | $0.0044528 | $0.0044969 |

## Language breakdown

Each row repeats a single question four times. The trials show variability on that question. They cannot characterize an entire language.

| Client | Task | Language | Setup | Pass | Tokens | Est. spend | Per pass | Full per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repairs | English | Original | 0/4 | 22,068 | $0.0084531 | Undefined | Undefined |
| Codex | Repairs | Spanish | Original | 4/4 | 22,280 | $0.0041708 | $0.0010427 | $0.0058010 |
| Codex | Repairs | French | Original | 0/4 | 22,148 | $0.0035828 | Undefined | Undefined |
| Codex | Repairs | Japanese | Original | 0/4 | 22,232 | $0.0036188 | Undefined | Undefined |
| Codex | Repairs | English | Repeat | 0/4 | 22,068 | $0.0084531 | Undefined | Undefined |
| Codex | Repairs | Spanish | Repeat | 4/4 | 22,280 | $0.0041708 | $0.0010427 | $0.0058010 |
| Codex | Repairs | French | Repeat | 0/4 | 22,148 | $0.0035828 | Undefined | Undefined |
| Codex | Repairs | Japanese | Repeat | 0/4 | 22,232 | $0.0036188 | Undefined | Undefined |
| Codex | Repairs | English | Current APE | 0/4 | 22,404 | $0.0085623 | Undefined | Undefined |
| Codex | Repairs | Spanish | Current APE | 1/4 | 22,582 | $0.0040684 | $0.0040684 | $0.0234040 |
| Codex | Repairs | French | Current APE | 0/4 | 22,484 | $0.0036164 | Undefined | Undefined |
| Codex | Repairs | Japanese | Current APE | 4/4 | 22,628 | $0.0038924 | $0.0009731 | $0.0058070 |
| Codex | Repairs | English | Conditional | 0/4 | 22,428 | $0.0085701 | Undefined | Undefined |
| Codex | Repairs | Spanish | Conditional | 4/4 | 22,612 | $0.0040948 | $0.0010237 | $0.0058630 |
| Codex | Repairs | French | Conditional | 0/4 | 22,508 | $0.0036188 | Undefined | Undefined |
| Codex | Repairs | Japanese | Conditional | 4/4 | 22,652 | $0.0038948 | $0.0009737 | $0.0058130 |
| Codex | Extraction | English | Original | 0/4 | 21,712 | $0.0027508 | Undefined | Undefined |
| Codex | Extraction | Spanish | Original | 0/4 | 21,820 | $0.0028468 | Undefined | Undefined |
| Codex | Extraction | French | Original | 4/4 | 21,744 | $0.0027588 | $0.0006897 | $0.0054480 |
| Codex | Extraction | Japanese | Original | 0/4 | 22,640 | $0.0059108 | Undefined | Undefined |
| Codex | Extraction | English | Repeat | 0/4 | 21,712 | $0.0027508 | Undefined | Undefined |
| Codex | Extraction | Spanish | Repeat | 0/4 | 21,820 | $0.0028468 | Undefined | Undefined |
| Codex | Extraction | French | Repeat | 4/4 | 21,744 | $0.0027588 | $0.0006897 | $0.0054480 |
| Codex | Extraction | Japanese | Repeat | 0/4 | 22,640 | $0.0059108 | Undefined | Undefined |
| Codex | Extraction | English | Current APE | 0/4 | 22,048 | $0.0027844 | Undefined | Undefined |
| Codex | Extraction | Spanish | Current APE | 0/4 | 22,156 | $0.0028804 | Undefined | Undefined |
| Codex | Extraction | French | Current APE | 4/4 | 22,080 | $0.0027924 | $0.0006981 | $0.0055320 |
| Codex | Extraction | Japanese | Current APE | 0/4 | 22,928 | $0.0057524 | Undefined | Undefined |
| Codex | Extraction | English | Conditional | 0/4 | 22,072 | $0.0027868 | Undefined | Undefined |
| Codex | Extraction | Spanish | Conditional | 0/4 | 22,180 | $0.0028828 | Undefined | Undefined |
| Codex | Extraction | French | Conditional | 4/4 | 22,104 | $0.0027948 | $0.0006987 | $0.0055380 |
| Codex | Extraction | Japanese | Conditional | 0/4 | 22,963 | $0.0057988 | Undefined | Undefined |
| Codex | Classification | English | Original | 4/4 | 21,584 | $0.0025988 | $0.0006497 | $0.0054080 |
| Codex | Classification | Spanish | Original | 4/4 | 21,684 | $0.0074571 | $0.0018643 | $0.0054330 |
| Codex | Classification | French | Original | 4/4 | 21,772 | $0.0027868 | $0.0006967 | $0.0054550 |
| Codex | Classification | Japanese | Original | 0/4 | 21,768 | $0.0075171 | Undefined | Undefined |
| Codex | Classification | English | Repeat | 4/4 | 21,584 | $0.0025988 | $0.0006497 | $0.0054080 |
| Codex | Classification | Spanish | Repeat | 4/4 | 21,684 | $0.0074571 | $0.0018643 | $0.0054330 |
| Codex | Classification | French | Repeat | 4/4 | 21,772 | $0.0027868 | $0.0006967 | $0.0054550 |
| Codex | Classification | Japanese | Repeat | 0/4 | 21,768 | $0.0075171 | Undefined | Undefined |
| Codex | Classification | English | Current APE | 4/4 | 21,920 | $0.0026324 | $0.0006581 | $0.0054920 |
| Codex | Classification | Spanish | Current APE | 4/4 | 22,020 | $0.0075663 | $0.0018916 | $0.0055170 |
| Codex | Classification | French | Current APE | 4/4 | 22,108 | $0.0028204 | $0.0007051 | $0.0055390 |
| Codex | Classification | Japanese | Current APE | 0/4 | 22,104 | $0.0076263 | Undefined | Undefined |
| Codex | Classification | English | Conditional | 4/4 | 21,944 | $0.0026348 | $0.0006587 | $0.0054980 |
| Codex | Classification | Spanish | Conditional | 4/4 | 22,044 | $0.0075741 | $0.0018935 | $0.0055230 |
| Codex | Classification | French | Conditional | 4/4 | 22,132 | $0.0028228 | $0.0007057 | $0.0055450 |
| Codex | Classification | Japanese | Conditional | 0/4 | 22,128 | $0.0076341 | Undefined | Undefined |
| Codex | Writing | English | Original | 4/4 | 21,576 | $0.0077571 | $0.0019393 | $0.0055080 |
| Codex | Writing | Spanish | Original | 0/4 | 21,676 | $0.0028708 | Undefined | Undefined |
| Codex | Writing | French | Original | 0/4 | 21,744 | $0.0031068 | Undefined | Undefined |
| Codex | Writing | Japanese | Original | 0/4 | 21,676 | $0.0030628 | Undefined | Undefined |
| Codex | Writing | English | Repeat | 4/4 | 21,576 | $0.0077571 | $0.0019393 | $0.0055080 |
| Codex | Writing | Spanish | Repeat | 0/4 | 21,676 | $0.0028708 | Undefined | Undefined |
| Codex | Writing | French | Repeat | 0/4 | 21,744 | $0.0031068 | Undefined | Undefined |
| Codex | Writing | Japanese | Repeat | 0/4 | 21,676 | $0.0030628 | Undefined | Undefined |
| Codex | Writing | English | Current APE | 4/4 | 21,911 | $0.0078623 | $0.0019656 | $0.0055910 |
| Codex | Writing | Spanish | Current APE | 3/4 | 22,018 | $0.0029284 | $0.0009761 | $0.0074213 |
| Codex | Writing | French | Current APE | 4/4 | 22,092 | $0.0031884 | $0.0007971 | $0.0056310 |
| Codex | Writing | Japanese | Current APE | 0/4 | 22,012 | $0.0030964 | Undefined | Undefined |
| Codex | Writing | English | Conditional | 4/4 | 21,935 | $0.0078701 | $0.0019675 | $0.0055970 |
| Codex | Writing | Spanish | Conditional | 1/4 | 22,038 | $0.0029148 | $0.0029148 | $0.0222720 |
| Codex | Writing | French | Conditional | 4/4 | 22,119 | $0.0032028 | $0.0008007 | $0.0056400 |
| Codex | Writing | Japanese | Conditional | 0/4 | 22,036 | $0.0030988 | Undefined | Undefined |
| Claude Code | Repairs | English | Original | 0/4 | 6,908 | $0.0075113 | Undefined | Undefined |
| Claude Code | Repairs | Spanish | Original | 4/4 | 7,092 | $0.0078546 | $0.0019636 | $0.0019830 |
| Claude Code | Repairs | French | Original | 0/4 | 6,988 | $0.0073768 | Undefined | Undefined |
| Claude Code | Repairs | Japanese | Original | 0/4 | 7,068 | $0.0074124 | Undefined | Undefined |
| Claude Code | Repairs | English | Repeat | 0/4 | 6,908 | $0.0075113 | Undefined | Undefined |
| Claude Code | Repairs | Spanish | Repeat | 4/4 | 7,092 | $0.0078546 | $0.0019636 | $0.0019830 |
| Claude Code | Repairs | French | Repeat | 0/4 | 6,988 | $0.0073768 | Undefined | Undefined |
| Claude Code | Repairs | Japanese | Repeat | 0/4 | 7,068 | $0.0074124 | Undefined | Undefined |
| Claude Code | Repairs | English | Current APE | 0/4 | 7,244 | $0.0078473 | Undefined | Undefined |
| Claude Code | Repairs | Spanish | Current APE | 4/4 | 7,428 | $0.0081906 | $0.0020476 | $0.0020670 |
| Claude Code | Repairs | French | Current APE | 0/4 | 7,324 | $0.0077128 | Undefined | Undefined |
| Claude Code | Repairs | Japanese | Current APE | 4/4 | 7,464 | $0.0079884 | $0.0019971 | $0.0020160 |
| Claude Code | Repairs | English | Conditional | 0/4 | 7,268 | $0.0078713 | Undefined | Undefined |
| Claude Code | Repairs | Spanish | Conditional | 2/4 | 7,382 | $0.0079346 | $0.0039673 | $0.0040060 |
| Claude Code | Repairs | French | Conditional | 0/4 | 7,348 | $0.0077368 | Undefined | Undefined |
| Claude Code | Repairs | Japanese | Conditional | 4/4 | 7,488 | $0.0080124 | $0.0020031 | $0.0020220 |
| Claude Code | Extraction | English | Original | 4/4 | 6,552 | $0.0065448 | $0.0016362 | $0.0016560 |
| Claude Code | Extraction | Spanish | Original | 0/4 | 6,656 | $0.0066404 | Undefined | Undefined |
| Claude Code | Extraction | French | Original | 4/4 | 6,580 | $0.0065524 | $0.0016381 | $0.0016570 |
| Claude Code | Extraction | Japanese | Original | 4/4 | 6,720 | $0.0066924 | $0.0016731 | $0.0016920 |
| Claude Code | Extraction | English | Repeat | 4/4 | 6,552 | $0.0065448 | $0.0016362 | $0.0016560 |
| Claude Code | Extraction | Spanish | Repeat | 0/4 | 6,656 | $0.0066404 | Undefined | Undefined |
| Claude Code | Extraction | French | Repeat | 4/4 | 6,580 | $0.0065524 | $0.0016381 | $0.0016570 |
| Claude Code | Extraction | Japanese | Repeat | 4/4 | 6,720 | $0.0066924 | $0.0016731 | $0.0016920 |
| Claude Code | Extraction | English | Current APE | 4/4 | 6,888 | $0.0068808 | $0.0017202 | $0.0017400 |
| Claude Code | Extraction | Spanish | Current APE | 0/4 | 6,992 | $0.0069764 | Undefined | Undefined |
| Claude Code | Extraction | French | Current APE | 4/4 | 6,916 | $0.0068884 | $0.0017221 | $0.0017410 |
| Claude Code | Extraction | Japanese | Current APE | 4/4 | 7,056 | $0.0070284 | $0.0017571 | $0.0017760 |
| Claude Code | Extraction | English | Conditional | 4/4 | 6,912 | $0.0069048 | $0.0017262 | $0.0017460 |
| Claude Code | Extraction | Spanish | Conditional | 0/4 | 7,016 | $0.0070004 | Undefined | Undefined |
| Claude Code | Extraction | French | Conditional | 4/4 | 6,940 | $0.0069124 | $0.0017281 | $0.0017470 |
| Claude Code | Extraction | Japanese | Conditional | 0/4 | 7,080 | $0.0070524 | Undefined | Undefined |
| Claude Code | Classification | English | Original | 4/4 | 6,424 | $0.0063964 | $0.0015991 | $0.0016180 |
| Claude Code | Classification | Spanish | Original | 4/4 | 6,516 | $0.0065073 | $0.0016268 | $0.0016410 |
| Claude Code | Classification | French | Original | 4/4 | 6,612 | $0.0065844 | $0.0016461 | $0.0016650 |
| Claude Code | Classification | Japanese | Original | 0/4 | 6,608 | $0.0065744 | Undefined | Undefined |
| Claude Code | Classification | English | Repeat | 4/4 | 6,424 | $0.0063964 | $0.0015991 | $0.0016180 |
| Claude Code | Classification | Spanish | Repeat | 4/4 | 6,516 | $0.0065073 | $0.0016268 | $0.0016410 |
| Claude Code | Classification | French | Repeat | 4/4 | 6,612 | $0.0065844 | $0.0016461 | $0.0016650 |
| Claude Code | Classification | Japanese | Repeat | 0/4 | 6,608 | $0.0065744 | Undefined | Undefined |
| Claude Code | Classification | English | Current APE | 4/4 | 6,760 | $0.0067324 | $0.0016831 | $0.0017020 |
| Claude Code | Classification | Spanish | Current APE | 4/4 | 6,852 | $0.0068433 | $0.0017108 | $0.0017250 |
| Claude Code | Classification | French | Current APE | 4/4 | 6,948 | $0.0069204 | $0.0017301 | $0.0017490 |
| Claude Code | Classification | Japanese | Current APE | 0/4 | 6,944 | $0.0069104 | Undefined | Undefined |
| Claude Code | Classification | English | Conditional | 4/4 | 6,784 | $0.0067564 | $0.0016891 | $0.0017080 |
| Claude Code | Classification | Spanish | Conditional | 4/4 | 6,876 | $0.0068673 | $0.0017168 | $0.0017310 |
| Claude Code | Classification | French | Conditional | 4/4 | 6,972 | $0.0069444 | $0.0017361 | $0.0017550 |
| Claude Code | Classification | Japanese | Conditional | 0/4 | 6,968 | $0.0069344 | Undefined | Undefined |
| Claude Code | Writing | English | Original | 0/4 | 6,420 | $0.0068286 | Undefined | Undefined |
| Claude Code | Writing | Spanish | Original | 4/4 | 6,512 | $0.0066764 | $0.0016691 | $0.0016880 |
| Claude Code | Writing | French | Original | 0/4 | 6,628 | $0.0070804 | Undefined | Undefined |
| Claude Code | Writing | Japanese | Original | 0/4 | 6,508 | $0.0068524 | Undefined | Undefined |
| Claude Code | Writing | English | Repeat | 0/4 | 6,420 | $0.0068286 | Undefined | Undefined |
| Claude Code | Writing | Spanish | Repeat | 4/4 | 6,512 | $0.0066764 | $0.0016691 | $0.0016880 |
| Claude Code | Writing | French | Repeat | 0/4 | 6,628 | $0.0070804 | Undefined | Undefined |
| Claude Code | Writing | Japanese | Repeat | 0/4 | 6,508 | $0.0068524 | Undefined | Undefined |
| Claude Code | Writing | English | Current APE | 0/4 | 6,756 | $0.0071646 | Undefined | Undefined |
| Claude Code | Writing | Spanish | Current APE | 0/4 | 6,840 | $0.0069804 | Undefined | Undefined |
| Claude Code | Writing | French | Current APE | 0/4 | 7,020 | $0.0076404 | Undefined | Undefined |
| Claude Code | Writing | Japanese | Current APE | 0/4 | 6,844 | $0.0071884 | Undefined | Undefined |
| Claude Code | Writing | English | Conditional | 0/4 | 6,780 | $0.0071886 | Undefined | Undefined |
| Claude Code | Writing | Spanish | Conditional | 0/4 | 6,868 | $0.0070204 | Undefined | Undefined |
| Claude Code | Writing | French | Conditional | 0/4 | 6,984 | $0.0074244 | Undefined | Undefined |
| Claude Code | Writing | Japanese | Conditional | 0/4 | 6,868 | $0.0072124 | Undefined | Undefined |
