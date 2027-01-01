# Does attaching one public field reduce cost per success?

[Explore the results](https://dattadhebe.github.io/ape/row-hook/) · [Protocol](plan.json) · [Call counters and votes](evidence.json) · [Attempt CSV](../../../docs/row-hook/attempts.csv)

Each client ran the same 18 tasks twice per setup. Arrows compare the baseline with the hook. Each session counts once, so first and eventual accuracy are identical. The overall result includes all 12 lookups, two repairs, two classifications and two writing requests per round.

| Client | Correct | Model calls | Tool attempts | Cost per success | Change | Full price change | Decision |
|---|---:|---:|---:|---:|---:|---:|---|
| Codex | 10/36 → 15/36 | 78 → 79 | 42 → 43 | $0.0089142 → $0.0060257 | 32.40% less | 32.33% less | inconclusive |
| Claude Code | 8/36 → 12/36 | 72 → 68 | 36 → 32 | Unknown → Unknown | — | — | inconclusive |

## Coverage and interpretation

The hook selected 3/12 lookups (English 2/4, Spanish 0/4, French 1/4). It attached the correct field each time and stayed inactive on all 72 negative controls and six other tasks. A general extraction recommendation requires at least two selections per language. This screen missed that requirement.

The target requires at least 30% lower spend per correct answer at both prices in each round and overall, with no lost passes. The stretch goal is 50%. An overall claim also requires all four workloads to qualify. Language and eligibility splits are descriptive only. Every lookup counts toward extraction, including those where the hook stayed silent.

Illustrative USD per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full price raises cache reads to $1. Local setup over 200 uses and local tools add no provider fees. These estimates exclude grading, probes, electricity, hardware and human time.

All calls count, including corrections and failures. An unfinished session stops after 6 calls. Reaching 512 output tokens or 16,384 context tokens also fails the session. A missing charge makes the affected spend and usage unknown. With zero correct answers the unit cost is undefined. A dash withholds changes for missing costs or unmatched opening inputs.

## Codex

### Both rounds combined

Matched counts compare the two opening inputs after removing the hook data and transport IDs. Eligible and fallback rows split extraction using the same task IDs in both setups. Fallback lookups received no attachment. Cache history can still differ between setups.

| Group | Setup | Matched | Correct | Calls | Tools | Tokens | Spend | Full spend | Cost per success | Full price per success |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| all | Baseline | 36/36 | 10/36 | 78 | 42 | 438,624 | $0.0891417 | $0.4541970 | $0.0089142 | $0.0454197 |
| all | Hook | 36/36 | 15/36 | 79 | 43 | 445,154 | $0.0903851 | $0.4610240 | $0.0060257 | $0.0307349 |
| extraction | Baseline | 24/24 | 2/24 | 52 | 28 | 293,732 | $0.0633260 | $0.3020150 | $0.0316630 | $0.1510075 |
| extraction | Hook | 24/24 | 6/24 | 52 | 28 | 293,731 | $0.0628255 | $0.3015100 | $0.0104709 | $0.0502517 |
| code | Baseline | 4/4 | 2/4 | 18 | 14 | 102,312 | $0.0203790 | $0.1090740 | $0.0101895 | $0.0545370 |
| code | Hook | 4/4 | 3/4 | 19 | 15 | 108,841 | $0.0221149 | $0.1163980 | $0.0073716 | $0.0387993 |
| classification | Baseline | 4/4 | 4/4 | 4 | 0 | 21,206 | $0.0024119 | $0.0212480 | $0.0006030 | $0.0053120 |
| classification | Hook | 4/4 | 4/4 | 4 | 0 | 21,206 | $0.0024119 | $0.0212480 | $0.0006030 | $0.0053120 |
| writing | Baseline | 4/4 | 2/4 | 4 | 0 | 21,374 | $0.0030248 | $0.0218600 | $0.0015124 | $0.0109300 |
| writing | Hook | 4/4 | 2/4 | 4 | 0 | 21,376 | $0.0030328 | $0.0218680 | $0.0015164 | $0.0109340 |
| eligible | Baseline | 6/6 | 0/6 | 6 | 0 | 31,879 | $0.0092200 | $0.0327640 | Undefined | Undefined |
| eligible | Hook | 6/6 | 4/6 | 6 | 0 | 31,837 | $0.0085360 | $0.0320800 | $0.0021340 | $0.0080200 |
| fallback | Baseline | 18/18 | 2/18 | 46 | 28 | 261,853 | $0.0541060 | $0.2692510 | $0.0270530 | $0.1346255 |
| fallback | Hook | 18/18 | 2/18 | 46 | 28 | 261,894 | $0.0542895 | $0.2694300 | $0.0271447 | $0.1347150 |

### Metered usage and failures

Failure spend is already included in total spend. Calls include dispatches with a missing charge. Tools include unsuccessful attempts.

| Setup | Fresh input | Cache reads | Cache writes | Output | Missing charges | Limits | Failed | Failure spend | Full failure spend |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 27,816 | 405,617 | 0 | 5,191 | 0 | 0 | 26 | $0.0682745 | $0.3271280 |
| Hook | 28,043 | 411,821 | 0 | 5,290 | 0 | 0 | 21 | $0.0606240 | $0.2809620 |

### Results by round

Lost and gained passes compare the same task in the same round. The language rows cover extraction only.

| Workload | Round | Correct | Lost / gained | Calls | Tools | Cost per success | Change | Full price per success | Full price change | Decision |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| all | 1 | 5/18 → 8/18 | 0 / 3 | 39 → 40 | 21 → 22 | $0.0088394 → $0.0057162 | 35.33% less | $0.0453398 → $0.0292309 | 35.53% less | inconclusive |
| all | 2 | 5/18 → 7/18 | 0 / 2 | 39 → 39 | 21 → 21 | $0.0089889 → $0.0063793 | 29.03% less | $0.0454996 → $0.0324539 | 28.67% less | inconclusive |
| all | Both | 10/36 → 15/36 | 0 / 5 | 78 → 79 | 42 → 43 | $0.0089142 → $0.0060257 | 32.40% less | $0.0454197 → $0.0307349 | 32.33% less | inconclusive |
| extraction | 1 | 1/12 → 3/12 | 0 / 2 | 26 → 26 | 14 → 14 | $0.0316367 → $0.0104555 | 66.95% less | $0.1509830 → $0.0502370 | 66.73% less | stretch |
| extraction | 2 | 1/12 → 3/12 | 0 / 2 | 26 → 26 | 14 → 14 | $0.0316893 → $0.0104863 | 66.91% less | $0.1510320 → $0.0502663 | 66.72% less | stretch |
| extraction | Both | 2/24 → 6/24 | 0 / 4 | 52 → 52 | 28 → 28 | $0.0316630 → $0.0104709 | 66.93% less | $0.1510075 → $0.0502517 | 66.72% less | stretch |
| code | 1 | 1/2 → 2/2 | 0 / 1 | 9 → 10 | 7 → 8 | $0.0098415 → $0.0058183 | 40.88% less | $0.0541620 → $0.0307870 | 43.16% less | target |
| code | 2 | 1/2 → 1/2 | 0 / 0 | 9 → 9 | 7 → 7 | $0.0105375 → $0.0104783 | 0.56% less | $0.0549120 → $0.0548240 | 0.16% less | miss |
| code | Both | 2/4 → 3/4 | 0 / 1 | 18 → 19 | 14 → 15 | $0.0101895 → $0.0073716 | 27.65% less | $0.0545370 → $0.0387993 | 28.86% less | inconclusive |
| classification | 1 | 2/2 → 2/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0006032 → $0.0006032 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | miss |
| classification | 2 | 2/2 → 2/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0006027 → $0.0006027 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | miss |
| classification | Both | 4/4 → 4/4 | 0 / 0 | 4 → 4 | 0 → 0 | $0.0006030 → $0.0006030 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | miss |
| writing | 1 | 1/2 → 1/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0015124 → $0.0015204 | 0.53% more | $0.0109300 → $0.0109380 | 0.07% more | miss |
| writing | 2 | 1/2 → 1/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0015124 → $0.0015124 | 0.00% | $0.0109300 → $0.0109300 | 0.00% | miss |
| writing | Both | 2/4 → 2/4 | 0 / 0 | 4 → 4 | 0 → 0 | $0.0015124 → $0.0015164 | 0.26% more | $0.0109300 → $0.0109340 | 0.04% more | miss |
| English | 1 | 0/4 → 1/4 | 0 / 1 | 8 → 8 | 4 → 4 | Undefined → $0.0130425 | — | Undefined → $0.0464010 | — | Descriptive |
| English | 2 | 0/4 → 1/4 | 0 / 1 | 8 → 8 | 4 → 4 | Undefined → $0.0083857 | — | Undefined → $0.0464530 | — | Descriptive |
| English | Both | 0/8 → 2/8 | 0 / 2 | 16 → 16 | 8 → 8 | Undefined → $0.0107141 | — | Undefined → $0.0464270 | — | Descriptive |
| Spanish | 1 | 0/4 → 0/4 | 0 / 0 | 10 → 10 | 6 → 6 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| Spanish | 2 | 0/4 → 0/4 | 0 / 0 | 10 → 10 | 6 → 6 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| Spanish | Both | 0/8 → 0/8 | 0 / 0 | 20 → 20 | 12 → 12 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| French | 1 | 1/4 → 2/4 | 0 / 1 | 8 → 8 | 4 → 4 | $0.0083718 → $0.0040938 | 51.10% less | $0.0464130 → $0.0231130 | 50.20% less | Descriptive |
| French | 2 | 1/4 → 2/4 | 0 / 1 | 8 → 8 | 4 → 4 | $0.0130723 → $0.0064702 | 50.50% less | $0.0464020 → $0.0231350 | 50.14% less | Descriptive |
| French | Both | 2/8 → 4/8 | 0 / 2 | 16 → 16 | 8 → 8 | $0.0107221 → $0.0052819 | 50.74% less | $0.0464075 → $0.0231240 | 50.17% less | Descriptive |

## Claude Code

### Both rounds combined

Matched counts compare the two opening inputs after removing the hook data and transport IDs. Eligible and fallback rows split extraction using the same task IDs in both setups. Fallback lookups received no attachment. Cache history can still differ between setups.

| Group | Setup | Matched | Correct | Calls | Tools | Tokens | Spend | Full spend | Cost per success | Full price per success |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| all | Baseline | 36/36 | 8/36 | 72 | 36 | Unknown | Unknown | Unknown | Unknown | Unknown |
| all | Hook | 36/36 | 12/36 | 68 | 32 | Unknown | Unknown | Unknown | Unknown | Unknown |
| extraction | Baseline | 24/24 | 6/24 | 50 | 26 | 119,920 | $0.0792631 | $0.1287280 | $0.0132105 | $0.0214547 |
| extraction | Hook | 24/24 | 10/24 | 46 | 22 | 108,978 | $0.0745755 | $0.1165380 | $0.0074576 | $0.0116538 |
| code | Baseline | 4/4 | 0/4 | 14 | 10 | Unknown | Unknown | Unknown | Unknown | Unknown |
| code | Hook | 4/4 | 0/4 | 14 | 10 | Unknown | Unknown | Unknown | Unknown | Unknown |
| classification | Baseline | 4/4 | 0/4 | 4 | 0 | 8,236 | $0.0082888 | $0.0083680 | Undefined | Undefined |
| classification | Hook | 4/4 | 0/4 | 4 | 0 | 8,236 | $0.0082888 | $0.0083680 | Undefined | Undefined |
| writing | Baseline | 4/4 | 2/4 | 4 | 0 | 8,386 | $0.0088495 | $0.0089260 | $0.0044247 | $0.0044630 |
| writing | Hook | 4/4 | 2/4 | 4 | 0 | 8,386 | $0.0088495 | $0.0089260 | $0.0044247 | $0.0044630 |
| eligible | Baseline | 6/6 | 2/6 | 10 | 4 | 23,224 | $0.0169522 | $0.0245320 | $0.0084761 | $0.0122660 |
| eligible | Hook | 6/6 | 6/6 | 6 | 0 | 12,282 | $0.0122646 | $0.0123420 | $0.0020441 | $0.0020570 |
| fallback | Baseline | 18/18 | 4/18 | 40 | 22 | 96,696 | $0.0623109 | $0.1041960 | $0.0155777 | $0.0260490 |
| fallback | Hook | 18/18 | 4/18 | 40 | 22 | 96,696 | $0.0623109 | $0.1041960 | $0.0155777 | $0.0260490 |

### Metered usage and failures

Failure spend is already included in total spend. Calls include dispatches with a missing charge. Tools include unsuccessful attempts.

| Setup | Fresh input | Cache reads | Cache writes | Output | Missing charges | Limits | Failed | Failure spend | Full failure spend |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | Unknown | Unknown | Unknown | Unknown | 2 | 0 | 28 | Unknown | Unknown |
| Hook | Unknown | Unknown | Unknown | Unknown | 2 | 0 | 24 | Unknown | Unknown |

### Incomplete metering

Each missing charge failed its attempt. We retained all earlier calls and never replayed a started task. Any extra cold start can change cache reuse for later tasks.

Interruptions and restarts occurred at the same tasks in both setups. Fully metered workloads retain their separate comparisons under these cache conditions.

- Round 1, Hook, code-es. Resumed cold at en-4.
- Round 1, Baseline, code-es. Resumed cold at en-4.
- Round 2, Baseline, code-es. Resumed cold at en-3.
- Round 2, Hook, code-es. Resumed cold at en-3.

Baseline across both rounds recorded 70 charges and missed 2. Recorded calls alone used 164,150 tokens and cost an estimated $0.1117166 ($0.1772960 at full price). The total and cost per success remain unknown.

Hook across both rounds recorded 66 charges and missed 2. Recorded calls alone used 153,208 tokens and cost an estimated $0.1070290 ($0.1651060 at full price). The total and cost per success remain unknown.

### Results by round

Lost and gained passes compare the same task in the same round. The language rows cover extraction only.

| Workload | Round | Correct | Lost / gained | Calls | Tools | Cost per success | Change | Full price per success | Full price change | Decision |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| all | 1 | 4/18 → 6/18 | 0 / 2 | 36 → 34 | 18 → 16 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| all | 2 | 4/18 → 6/18 | 0 / 2 | 36 → 34 | 18 → 16 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| all | Both | 8/36 → 12/36 | 0 / 4 | 72 → 68 | 36 → 32 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| extraction | 1 | 3/12 → 5/12 | 0 / 2 | 25 → 23 | 13 → 11 | $0.0132024 → $0.0074527 | 43.55% less | $0.0214437 → $0.0116472 | 45.68% less | target |
| extraction | 2 | 3/12 → 5/12 | 0 / 2 | 25 → 23 | 13 → 11 | $0.0132187 → $0.0074624 | 43.55% less | $0.0214657 → $0.0116604 | 45.68% less | target |
| extraction | Both | 6/24 → 10/24 | 0 / 4 | 50 → 46 | 26 → 22 | $0.0132105 → $0.0074576 | 43.55% less | $0.0214547 → $0.0116538 | 45.68% less | target |
| code | 1 | 0/2 → 0/2 | 0 / 0 | 7 → 7 | 5 → 5 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| code | 2 | 0/2 → 0/2 | 0 / 0 | 7 → 7 | 5 → 5 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| code | Both | 0/4 → 0/4 | 0 / 0 | 14 → 14 | 10 → 10 | Unknown → Unknown | — | Unknown → Unknown | — | inconclusive |
| classification | 1 | 0/2 → 0/2 | 0 / 0 | 2 → 2 | 0 → 0 | Undefined → Undefined | — | Undefined → Undefined | — | inconclusive |
| classification | 2 | 0/2 → 0/2 | 0 / 0 | 2 → 2 | 0 → 0 | Undefined → Undefined | — | Undefined → Undefined | — | inconclusive |
| classification | Both | 0/4 → 0/4 | 0 / 0 | 4 → 4 | 0 → 0 | Undefined → Undefined | — | Undefined → Undefined | — | inconclusive |
| writing | 1 | 1/2 → 1/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0044243 → $0.0044243 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | miss |
| writing | 2 | 1/2 → 1/2 | 0 / 0 | 2 → 2 | 0 → 0 | $0.0044252 → $0.0044252 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | miss |
| writing | Both | 2/4 → 2/4 | 0 / 0 | 4 → 4 | 0 → 0 | $0.0044247 → $0.0044247 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | miss |
| English | 1 | 2/4 → 3/4 | 0 / 1 | 11 → 9 | 7 → 5 | $0.0075807 → $0.0043292 | 42.89% less | $0.0142385 → $0.0075173 | 47.20% less | Descriptive |
| English | 2 | 2/4 → 3/4 | 0 / 1 | 11 → 9 | 7 → 5 | $0.0075948 → $0.0043386 | 42.87% less | $0.0142665 → $0.0075360 | 47.18% less | Descriptive |
| English | Both | 4/8 → 6/8 | 0 / 2 | 22 → 18 | 14 → 10 | $0.0075878 → $0.0043339 | 42.88% less | $0.0142525 → $0.0075267 | 47.19% less | Descriptive |
| Spanish | 1 | 0/4 → 0/4 | 0 / 0 | 6 → 6 | 2 → 2 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| Spanish | 2 | 0/4 → 0/4 | 0 / 0 | 6 → 6 | 2 → 2 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| Spanish | Both | 0/8 → 0/8 | 0 / 0 | 12 → 12 | 4 → 4 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| French | 1 | 1/4 → 2/4 | 0 / 1 | 8 → 8 | 4 → 4 | $0.0131236 → $0.0064768 | 50.65% less | $0.0207160 → $0.0102730 | 50.41% less | Descriptive |
| French | 2 | 1/4 → 2/4 | 0 / 1 | 8 → 8 | 4 → 4 | $0.0131426 → $0.0064863 | 50.65% less | $0.0207260 → $0.0102780 | 50.41% less | Descriptive |
| French | Both | 2/8 → 4/8 | 0 / 2 | 16 → 16 | 8 → 8 | $0.0131331 → $0.0064815 | 50.65% less | $0.0207210 → $0.0102755 | 50.41% less | Descriptive |
