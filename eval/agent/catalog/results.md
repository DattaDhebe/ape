# Does a smaller project catalog reduce cost per success?

[Explore the results](https://dattadhebe.github.io/ape/catalog/) · [Method](README.md) · [Per-call counters and votes](evidence.json) · [Attempt CSV](../../../docs/catalog/attempts.csv)

Each setup ran the same eight requests twice. Accuracy on the first attempt equals eventual accuracy. All calls in each attempt count, including corrections and failed attempts. Prices are illustrative USD estimates. The primary rate discounts cache reads by 90%. The full price treats reads as fresh input.

The original project has a catalog and a coding rule. The second setup adds the APE guide. The third also stores the field names once. Compare within one client. A missing charge makes the token total and spend unknown. Zero passes make unit cost undefined. We withhold relative savings if any of the three opening inputs failed to match outside the guide.

## Codex

| Workload | Setup | Correct | Calls | Total tokens | Estimated spend | Cost per success | Full price per success |
|---|---|---:|---:|---:|---:|---:|---:|
| all | Original | 6/16 | 42 | 414,713 | $0.0792908 | $0.0132151 | $0.0714598 |
| all | APE guide | 5/16 | 46 | 459,813 | $0.0928425 | $0.0185685 | $0.0960774 |
| all | APE + packed | 2/16 | 45 | 369,024 | $0.0781134 | $0.0390567 | $0.1939485 |
| code | Original | 2/4 | 24 | 241,730 | $0.0502439 | $0.0251220 | $0.1270105 |
| code | APE guide | 0/4 | 22 | 226,232 | $0.0549542 | Undefined | Undefined |
| code | APE + packed | 0/4 | 23 | 193,681 | $0.0482194 | Undefined | Undefined |
| extraction | Original | 2/4 | 4 | 38,062 | $0.0040996 | $0.0020498 | $0.0190940 |
| extraction | APE guide | 0/4 | 10 | 97,524 | $0.0129078 | Undefined | Undefined |
| extraction | APE + packed | 0/4 | 4 | 31,570 | $0.0041992 | Undefined | Undefined |
| classification | Original | 2/4 | 4 | 38,252 | $0.0047036 | $0.0023518 | $0.0193960 |
| classification | APE guide | 2/4 | 4 | 38,576 | $0.0046892 | $0.0023446 | $0.0195400 |
| classification | APE + packed | 0/4 | 8 | 63,840 | $0.0087300 | Undefined | Undefined |
| writing | Original | 0/4 | 10 | 96,669 | $0.0202437 | Undefined | Undefined |
| writing | APE guide | 3/4 | 10 | 97,481 | $0.0202913 | $0.0067638 | $0.0328287 |
| writing | APE + packed | 2/4 | 10 | 79,933 | $0.0169648 | $0.0084824 | $0.0404720 |

### Where Codex spent tokens

The first and later calls add up to total estimated spend at discounted prices, subject to rounding. Failed tasks overlap both columns. A missing charge makes costs and total usage unknown.

| Setup | Missing charges | Fresh input | Cache reads | Cache writes | Output | First calls | Later calls | Failed tasks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original | 0 | 21,733 | 388,298 | 0 | 4,682 | $0.0350386 | $0.0442522 | $0.0596362 |
| APE guide | 0 | 22,350 | 430,605 | 0 | 6,858 | $0.0358082 | $0.0570343 | $0.0717339 |
| APE + packed | 0 | 18,529 | 344,204 | 0 | 6,291 | $0.0298572 | $0.0482562 | $0.0702104 |

### Codex by round

Changes compare the packed setup with each baseline. Lost and gained counts refer to individual tasks. Pooled decisions require both rounds and both prices. The combined decision also requires every workload to qualify.

| Workload | Round | Baseline | Passes before → after | Lost / gained | Cost per success before → after | Change | Full price change | Decision |
|---|---|---|---:|---:|---:|---:|---:|---|
| all | 1 | Original | 3 → 1 of 8 | 3 / 1 | $0.0123449 → $0.0373800 | 202.80% more | 178.52% more | inconclusive |
| all | 1 | APE guide | 2 → 1 of 8 | 1 / 0 | $0.0247095 → $0.0373800 | 51.28% more | 54.25% more | inconclusive |
| all | 2 | Original | 3 → 1 of 8 | 3 / 1 | $0.0140854 → $0.0407334 | 189.19% more | 165.04% more | inconclusive |
| all | 2 | APE guide | 3 → 1 of 8 | 2 / 0 | $0.0144745 → $0.0407334 | 181.41% more | 153.45% more | inconclusive |
| all | Both | Original | 6 → 2 of 16 | 6 / 2 | $0.0132151 → $0.0390567 | 195.55% more | 171.41% more | inconclusive |
| all | Both | APE guide | 5 → 2 of 16 | 3 / 0 | $0.0185685 → $0.0390567 | 110.34% more | 101.87% more | inconclusive |
| code | 1 | Original | 1 → 0 of 2 | 1 / 0 | $0.0267583 → Undefined | Undefined | Undefined | inconclusive |
| code | 1 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| code | 2 | Original | 1 → 0 of 2 | 1 / 0 | $0.0234856 → Undefined | Undefined | Undefined | inconclusive |
| code | 2 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| code | Both | Original | 2 → 0 of 4 | 2 / 0 | $0.0251220 → Undefined | Undefined | Undefined | inconclusive |
| code | Both | APE guide | 0 → 0 of 4 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| extraction | 1 | Original | 1 → 0 of 2 | 1 / 0 | $0.0020498 → Undefined | Undefined | Undefined | inconclusive |
| extraction | 1 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| extraction | 2 | Original | 1 → 0 of 2 | 1 / 0 | $0.0020498 → Undefined | Undefined | Undefined | inconclusive |
| extraction | 2 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| extraction | Both | Original | 2 → 0 of 4 | 2 / 0 | $0.0020498 → Undefined | Undefined | Undefined | inconclusive |
| extraction | Both | APE guide | 0 → 0 of 4 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| classification | 1 | Original | 1 → 0 of 2 | 1 / 0 | $0.0023518 → Undefined | Undefined | Undefined | inconclusive |
| classification | 1 | APE guide | 1 → 0 of 2 | 1 / 0 | $0.0023446 → Undefined | Undefined | Undefined | inconclusive |
| classification | 2 | Original | 1 → 0 of 2 | 1 / 0 | $0.0023518 → Undefined | Undefined | Undefined | inconclusive |
| classification | 2 | APE guide | 1 → 0 of 2 | 1 / 0 | $0.0023446 → Undefined | Undefined | Undefined | inconclusive |
| classification | Both | Original | 2 → 0 of 4 | 2 / 0 | $0.0023518 → Undefined | Undefined | Undefined | inconclusive |
| classification | Both | APE guide | 2 → 0 of 4 | 2 / 0 | $0.0023446 → Undefined | Undefined | Undefined | inconclusive |
| writing | 1 | Original | 0 → 1 of 2 | 0 / 1 | Undefined → $0.0049593 | Undefined | Undefined | inconclusive |
| writing | 1 | APE guide | 1 → 1 of 2 | 0 / 0 | $0.0058728 → $0.0049593 | 15.55% less | 17.88% less | miss |
| writing | 2 | Original | 0 → 1 of 2 | 0 / 1 | Undefined → $0.0120055 | Undefined | Undefined | inconclusive |
| writing | 2 | APE guide | 2 → 1 of 2 | 1 / 0 | $0.0072093 → $0.0120055 | 66.53% more | 64.52% more | miss |
| writing | Both | Original | 0 → 2 of 4 | 0 / 2 | Undefined → $0.0084824 | Undefined | Undefined | inconclusive |
| writing | Both | APE guide | 3 → 2 of 4 | 1 / 0 | $0.0067638 → $0.0084824 | 25.41% more | 23.28% more | miss |

### Codex task outcomes

Each cell gives both rounds in order. A failed grade follows a complete reply. A missing charge counts as an unmetered failure. Review IDs link the writing votes in the public evidence to the relevant tasks.

| Workload | Language | Original | APE guide | APE + packed |
|---|---|---|---|---|
| code | en | failed grade / failed grade | limit / failed grade | failed grade / limit |
| code | es | pass / pass | failed grade / failed grade | failed grade / failed grade |
| extraction | en | failed grade / failed grade | failed grade / failed grade | failed grade / failed grade |
| extraction | es | pass / pass | failed grade / failed grade | failed grade / failed grade |
| classification | en | failed grade / failed grade | failed grade / failed grade | failed grade / failed grade |
| classification | es | pass / pass | pass / pass | failed grade / failed grade |
| writing | en | failed grade W14 / failed grade W14 | failed grade W10 / pass W01 | failed grade W09 / failed grade W06 |
| writing | es | failed grade W11 / failed grade W13 | pass W16 / pass W16 | pass W03 / pass W03 |

### Codex repairs

A working save passes all public and hidden tests. Delivery also requires a completed reply and evidence that the client received a passing check after its last change.

| Setup | Edited | First save works | Final save works | Verified delivery |
|---|---:|---:|---:|---:|
| Original | 3/4 | 3/4 | 3/4 | 2/4 |
| APE guide | 1/4 | 0/4 | 0/4 | 0/4 |
| APE + packed | 0/4 | 0/4 | 0/4 | 0/4 |

## Claude Code

| Workload | Setup | Correct | Calls | Total tokens | Estimated spend | Cost per success | Full price per success |
|---|---|---:|---:|---:|---:|---:|---:|
| all | Original | 6/16 | 32 | 188,508 | $0.1136301 | $0.0189383 | $0.0330535 |
| all | APE guide | 6/16 | 37 | 230,594 | $0.1303802 | $0.0217300 | $0.0414673 |
| all | APE + packed | 3/16 | 40 | 180,650 | $0.0988190 | $0.0329397 | $0.0659247 |
| code | Original | 2/4 | 20 | 120,660 | $0.0448158 | $0.0224079 | $0.0646485 |
| code | APE guide | 2/4 | 25 | 161,480 | $0.0595259 | $0.0297629 | $0.0888700 |
| code | APE + packed | 1/4 | 28 | 132,763 | $0.0496927 | $0.0496927 | $0.1484380 |
| extraction | Original | 2/4 | 4 | 22,466 | $0.0224726 | $0.0112363 | $0.0112750 |
| extraction | APE guide | 2/4 | 4 | 22,790 | $0.0227606 | $0.0113803 | $0.0114190 |
| extraction | APE + packed | 0/4 | 4 | 15,854 | $0.0160766 | Undefined | Undefined |
| classification | Original | 2/4 | 4 | 22,666 | $0.0231304 | $0.0115652 | $0.0116030 |
| classification | APE guide | 2/4 | 4 | 23,056 | $0.0236824 | $0.0118412 | $0.0118790 |
| classification | APE + packed | 2/4 | 4 | 15,996 | $0.0165024 | $0.0082512 | $0.0082890 |
| writing | Original | 0/4 | 4 | 22,716 | $0.0232113 | Undefined | Undefined |
| writing | APE guide | 0/4 | 4 | 23,268 | $0.0244113 | Undefined | Undefined |
| writing | APE + packed | 0/4 | 4 | 16,037 | $0.0165473 | Undefined | Undefined |

### Where Claude Code spent tokens

The first and later calls add up to total estimated spend at discounted prices, subject to rounding. Failed tasks overlap both columns. A missing charge makes costs and total usage unknown.

| Setup | Missing charges | Fresh input | Cache reads | Cache writes | Output | First calls | Later calls | Failed tasks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original | 0 | 91,136 | 94,101 | 0 | 3,271 | $0.0923598 | $0.0212703 | $0.0690551 |
| APE guide | 0 | 92,942 | 131,582 | 0 | 6,070 | $0.0948478 | $0.0355324 | $0.0860335 |
| APE + packed | 0 | 64,992 | 109,950 | 0 | 5,708 | $0.0661238 | $0.0326952 | $0.0826505 |

### Claude Code by round

Changes compare the packed setup with each baseline. Lost and gained counts refer to individual tasks. Pooled decisions require both rounds and both prices. The combined decision also requires every workload to qualify.

| Workload | Round | Baseline | Passes before → after | Lost / gained | Cost per success before → after | Change | Full price change | Decision |
|---|---|---|---:|---:|---:|---:|---:|---|
| all | 1 | Original | 3 → 1 of 8 | 2 / 0 | $0.0189904 → $0.0529445 | 178.80% more | 208.10% more | inconclusive |
| all | 1 | APE guide | 4 → 1 of 8 | 3 / 0 | $0.0142350 → $0.0529445 | 271.93% more | 330.66% more | inconclusive |
| all | 2 | Original | 3 → 2 of 8 | 1 / 0 | $0.0188863 → $0.0229372 | 21.45% more | 44.57% more | inconclusive |
| all | 2 | APE guide | 2 → 2 of 8 | 1 / 1 | $0.0367201 → $0.0229372 | 37.53% less | 39.48% less | inconclusive |
| all | Both | Original | 6 → 3 of 16 | 3 / 0 | $0.0189383 → $0.0329397 | 73.93% more | 99.45% more | inconclusive |
| all | Both | APE guide | 6 → 3 of 16 | 4 / 1 | $0.0217300 → $0.0329397 | 51.59% more | 58.98% more | inconclusive |
| code | 1 | Original | 1 → 0 of 2 | 1 / 0 | $0.0225985 → Undefined | Undefined | Undefined | inconclusive |
| code | 1 | APE guide | 2 → 0 of 2 | 2 / 0 | $0.0107616 → Undefined | Undefined | Undefined | inconclusive |
| code | 2 | Original | 1 → 1 of 2 | 0 / 0 | $0.0222173 → $0.0212950 | 4.15% less | 11.02% more | miss |
| code | 2 | APE guide | 0 → 1 of 2 | 0 / 1 | Undefined → $0.0212950 | Undefined | Undefined | inconclusive |
| code | Both | Original | 2 → 1 of 4 | 1 / 0 | $0.0224079 → $0.0496927 | 121.76% more | 129.61% more | inconclusive |
| code | Both | APE guide | 2 → 1 of 4 | 2 / 1 | $0.0297629 → $0.0496927 | 66.96% more | 67.03% more | inconclusive |
| extraction | 1 | Original | 1 → 0 of 2 | 1 / 0 | $0.0112114 → Undefined | Undefined | Undefined | inconclusive |
| extraction | 1 | APE guide | 1 → 0 of 2 | 1 / 0 | $0.0113794 → Undefined | Undefined | Undefined | inconclusive |
| extraction | 2 | Original | 1 → 0 of 2 | 1 / 0 | $0.0112612 → Undefined | Undefined | Undefined | inconclusive |
| extraction | 2 | APE guide | 1 → 0 of 2 | 1 / 0 | $0.0113812 → Undefined | Undefined | Undefined | inconclusive |
| extraction | Both | Original | 2 → 0 of 4 | 2 / 0 | $0.0112363 → Undefined | Undefined | Undefined | inconclusive |
| extraction | Both | APE guide | 2 → 0 of 4 | 2 / 0 | $0.0113803 → Undefined | Undefined | Undefined | inconclusive |
| classification | 1 | Original | 1 → 1 of 2 | 0 / 0 | $0.0115652 → $0.0082512 | 28.65% less | 28.56% less | miss |
| classification | 1 | APE guide | 1 → 1 of 2 | 0 / 0 | $0.0118412 → $0.0082512 | 30.32% less | 30.22% less | target |
| classification | 2 | Original | 1 → 1 of 2 | 0 / 0 | $0.0115652 → $0.0082512 | 28.65% less | 28.56% less | miss |
| classification | 2 | APE guide | 1 → 1 of 2 | 0 / 0 | $0.0118412 → $0.0082512 | 30.32% less | 30.22% less | target |
| classification | Both | Original | 2 → 2 of 4 | 0 / 0 | $0.0115652 → $0.0082512 | 28.65% less | 28.56% less | miss |
| classification | Both | APE guide | 2 → 2 of 4 | 0 / 0 | $0.0118412 → $0.0082512 | 30.32% less | 30.22% less | target |
| writing | 1 | Original | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| writing | 1 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| writing | 2 | Original | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| writing | 2 | APE guide | 0 → 0 of 2 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| writing | Both | Original | 0 → 0 of 4 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |
| writing | Both | APE guide | 0 → 0 of 4 | 0 / 0 | Undefined → Undefined | Undefined | Undefined | inconclusive |

### Claude Code task outcomes

Each cell gives both rounds in order. A failed grade follows a complete reply. A missing charge counts as an unmetered failure. Review IDs link the writing votes in the public evidence to the relevant tasks.

| Workload | Language | Original | APE guide | APE + packed |
|---|---|---|---|---|
| code | en | pass / limit | pass / limit | failed grade / limit |
| code | es | failed grade / pass | pass / failed grade | limit / pass |
| extraction | en | failed grade / failed grade | failed grade / failed grade | failed grade / failed grade |
| extraction | es | pass / pass | pass / pass | failed grade / failed grade |
| classification | en | failed grade / failed grade | failed grade / failed grade | invalid / invalid |
| classification | es | pass / pass | pass / pass | pass / pass |
| writing | en | failed grade W04 / failed grade W04 | failed grade W08 / failed grade W08 | failed grade W15 / failed grade W07 |
| writing | es | failed grade W02 / failed grade W02 | failed grade W12 / failed grade W12 | failed grade W05 / failed grade W05 |

### Claude Code repairs

A working save passes all public and hidden tests. Delivery also requires a completed reply and evidence that the client received a passing check after its last change.

| Setup | Edited | First save works | Final save works | Verified delivery |
|---|---:|---:|---:|---:|
| Original | 3/4 | 3/4 | 3/4 | 2/4 |
| APE guide | 3/4 | 2/4 | 2/4 | 2/4 |
| APE + packed | 3/4 | 1/4 | 1/4 | 1/4 |
