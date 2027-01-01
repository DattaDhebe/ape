# Does the installed hook improve results?

[Installed hook](https://dattadhebe.github.io/ape/row-hook/?trial=native&play=1) · [Codex adapter](https://dattadhebe.github.io/ape/row-hook/?trial=adapter&play=1) · [Design](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/row-hook/delivery.csv) · [Earlier experiment](../row-hook/results.md)

This deployment replication reuses the same 18 public tasks. It provides no independent holdout. The same project rule ran with and without the installed hook in 144 sessions. Another 36 Codex sessions tested the earlier adapter separately. The 180 sessions issued 372 model calls, including 0 with missing usage.

The hook selected 3 of 12 lookups (English 2/4, Spanish 0/4, French 1/4). It skipped all 72 negative controls and all six unrelated tasks. General use requires two matches per language. Coverage falls short, so the hook stays off by default. Every fallback counts.

| Setup | First passes | Failed | Calls | Tools | Tokens | Spend | Full spend | Missing charges |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex · Baseline | 10/36 | 26 | 76 | 40 | 427,746 | $0.0880872 | $0.4434360 | 0 |
| Codex · Installed | 16/36 | 20 | 76 | 40 | 426,375 | $0.0855522 | $0.4408740 | 0 |
| Codex · Adapter | 14/36 | 22 | 76 | 40 | 427,013 | $0.0866954 | $0.4423430 | 0 |
| Claude Code · Baseline | 7/36 | 29 | 74 | 38 | 176,255 | $0.1172753 | $0.1923830 | 0 |
| Claude Code · Installed | 12/36 | 24 | 70 | 34 | 165,253 | $0.1123477 | $0.1799530 | 0 |

Each session gets one attempt, so first and eventual accuracy coincide. Failed work, tool results and internal corrections all count. A missing charge fails the attempt and leaves group totals unknown. Zero successes leave cost per success undefined. A dash withholds a change for missing costs or unmatched openings.

Costs are estimates for local Qwen3 4B Instruct. Rates per million tokens are $1 for fresh input, $4 for output, $1.25 for cache writes and $0.10 for cache reads. Full price changes reads to $1. Local tools and one setup over 200 uses add no provider fees. No hosted bill was measured.

Arrows compare the baseline with the named setup. The 30% target and 50% stretch require both prices in each round and combined, with no lost passes. Overall success requires all four workloads. Language rows describe lookups only.

## Codex · Installed

| Workload | Round | Correct | Lost / gained | Cost per success | Change | Full price per success | Full price change | Decision |
|---|---|---:|---:|---:|---:|---:|---:|---|
| all | Both | 10/36 → 16/36 | 0 / 6 | $0.0088087 → $0.0053470 | 39.30% lower | $0.0443436 → $0.0275546 | 37.86% lower | Inconclusive |
| all | 1 | 5/18 → 8/18 | 0 / 3 | $0.0088037 → $0.0052665 | 40.18% lower | $0.0443362 → $0.0274730 | 38.03% lower | Inconclusive |
| all | 2 | 5/18 → 8/18 | 0 / 3 | $0.0088138 → $0.0054275 | 38.42% lower | $0.0443510 → $0.0276363 | 37.69% lower | Inconclusive |
| extraction | Both | 2/24 → 8/24 | 0 / 6 | $0.0307094 → $0.0074468 | 75.75% lower | $0.1450895 → $0.0360439 | 75.16% lower | Stretch |
| extraction | 1 | 1/12 → 4/12 | 0 / 3 | $0.0306517 → $0.0073165 | 76.13% lower | $0.1450210 → $0.0359138 | 75.24% lower | Stretch |
| extraction | 2 | 1/12 → 4/12 | 0 / 3 | $0.0307671 → $0.0075772 | 75.37% lower | $0.1451580 → $0.0361740 | 75.08% lower | Stretch |
| code | Both | 2/4 → 2/4 | 0 / 0 | $0.0106479 → $0.0103024 | 3.24% lower | $0.0551065 → $0.0547395 | 0.67% lower | Miss |
| code | 1 | 1/2 → 1/2 | 0 / 0 | $0.0106798 → $0.0101794 | 4.69% lower | $0.0551380 → $0.0546070 | 0.96% lower | Miss |
| code | 2 | 1/2 → 1/2 | 0 / 0 | $0.0106159 → $0.0104255 | 1.79% lower | $0.0550750 → $0.0548720 | 0.37% lower | Miss |
| classification | Both | 4/4 → 4/4 | 0 / 0 | $0.0006030 → $0.0006030 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| classification | 1 | 2/2 → 2/2 | 0 / 0 | $0.0006032 → $0.0006032 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| classification | 2 | 2/2 → 2/2 | 0 / 0 | $0.0006027 → $0.0006027 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| writing | Both | 2/4 → 2/4 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| writing | 1 | 1/2 → 1/2 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| writing | 2 | 1/2 → 1/2 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| English | Both | 0/8 → 4/8 | 0 / 4 | Undefined → $0.0050041 | — | Undefined → $0.0228567 | — | Descriptive |
| Spanish | Both | 0/8 → 0/8 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| French | Both | 2/8 → 4/8 | 0 / 2 | $0.0106251 → $0.0052690 | 50.41% lower | $0.0463020 → $0.0231118 | 50.08% lower | Descriptive |

## Claude Code · Installed

| Workload | Round | Correct | Lost / gained | Cost per success | Change | Full price per success | Full price change | Decision |
|---|---|---:|---:|---:|---:|---:|---:|---|
| all | Both | 7/36 → 12/36 | 0 / 5 | $0.0167536 → $0.0093623 | 44.12% lower | $0.0274833 → $0.0149961 | 45.44% lower | Inconclusive |
| all | 1 | 3/18 → 6/18 | 0 / 3 | $0.0195565 → $0.0093476 | 52.20% lower | $0.0320737 → $0.0149810 | 53.29% lower | Inconclusive |
| all | 2 | 4/18 → 6/18 | 0 / 2 | $0.0146515 → $0.0093770 | 36.00% lower | $0.0240405 → $0.0150112 | 37.56% lower | Inconclusive |
| extraction | Both | 4/24 → 8/24 | 0 / 4 | $0.0196736 → $0.0092208 | 53.13% lower | $0.0310437 → $0.0139681 | 55.01% lower | Stretch |
| extraction | 1 | 2/12 → 4/12 | 0 / 2 | $0.0196897 → $0.0091989 | 53.28% lower | $0.0310585 → $0.0139455 | 55.10% lower | Stretch |
| extraction | 2 | 2/12 → 4/12 | 0 / 2 | $0.0196575 → $0.0092428 | 52.98% lower | $0.0310290 → $0.0139907 | 54.91% lower | Stretch |
| code | Both | 1/4 → 2/4 | 0 / 1 | $0.0214426 → $0.0107213 | 50.00% lower | $0.0509140 → $0.0254570 | 50.00% lower | Inconclusive |
| code | 1 | 0/2 → 1/2 | 0 / 1 | Undefined → $0.0107213 | — | Undefined → $0.0254570 | — | Inconclusive |
| code | 2 | 1/2 → 1/2 | 0 / 0 | $0.0107213 → $0.0107213 | 0.00% | $0.0254570 → $0.0254570 | 0.00% | Miss |
| classification | Both | 0/4 → 0/4 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Inconclusive |
| classification | 1 | 0/2 → 0/2 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Inconclusive |
| classification | 2 | 0/2 → 0/2 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Inconclusive |
| writing | Both | 2/4 → 2/4 | 0 / 0 | $0.0044247 → $0.0044247 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | Miss |
| writing | 1 | 1/2 → 1/2 | 0 / 0 | $0.0044243 → $0.0044243 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | Miss |
| writing | 2 | 1/2 → 1/2 | 0 / 0 | $0.0044252 → $0.0044252 | 0.00% | $0.0044630 → $0.0044630 | 0.00% | Miss |
| English | Both | 2/8 → 4/8 | 0 / 2 | $0.0148287 → $0.0063044 | 57.48% lower | $0.0261615 → $0.0100953 | 61.41% lower | Descriptive |
| Spanish | Both | 0/8 → 0/8 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| French | Both | 2/8 → 4/8 | 0 / 2 | $0.0129996 → $0.0063778 | 50.94% lower | $0.0205920 → $0.0101740 | 50.59% lower | Descriptive |

## Codex · Adapter

This diagnostic moves the field into a separate user message before the question. It reuses the 36 Codex baseline attempts above. The installer alone leaves the field after the question.

Lost first passes in R2 code-en.

| Workload | Round | Correct | Lost / gained | Cost per success | Change | Full price per success | Full price change | Decision |
|---|---|---:|---:|---:|---:|---:|---:|---|
| all | Both | 10/36 → 14/36 | 1 / 5 | $0.0088087 → $0.0061925 | 29.70% lower | $0.0443436 → $0.0315959 | 28.75% lower | Inconclusive |
| all | 1 | 5/18 → 7/18 | 0 / 2 | $0.0088037 → $0.0061938 | 29.65% lower | $0.0443362 → $0.0316003 | 28.73% lower | Inconclusive |
| all | 2 | 5/18 → 7/18 | 1 / 3 | $0.0088138 → $0.0061913 | 29.75% lower | $0.0443510 → $0.0315916 | 28.77% lower | Miss |
| extraction | Both | 2/24 → 6/24 | 0 / 4 | $0.0307094 → $0.0099889 | 67.47% lower | $0.1450895 → $0.0481170 | 66.84% lower | Stretch |
| extraction | 1 | 1/12 → 3/12 | 0 / 2 | $0.0306517 → $0.0098537 | 67.85% lower | $0.1450210 → $0.0479810 | 66.91% lower | Stretch |
| extraction | 2 | 1/12 → 3/12 | 0 / 2 | $0.0307671 → $0.0101242 | 67.09% lower | $0.1451580 → $0.0482530 | 66.76% lower | Stretch |
| code | Both | 2/4 → 2/4 | 1 / 1 | $0.0106479 → $0.0106945 | 0.44% higher | $0.0551065 → $0.0552985 | 0.35% higher | Miss |
| code | 1 | 1/2 → 1/2 | 0 / 0 | $0.0106798 → $0.0111087 | 4.02% higher | $0.0551380 → $0.0557370 | 1.09% higher | Miss |
| code | 2 | 1/2 → 1/2 | 1 / 1 | $0.0106159 → $0.0102803 | 3.16% lower | $0.0550750 → $0.0548600 | 0.39% lower | Miss |
| classification | Both | 4/4 → 4/4 | 0 / 0 | $0.0006030 → $0.0006030 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| classification | 1 | 2/2 → 2/2 | 0 / 0 | $0.0006032 → $0.0006032 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| classification | 2 | 2/2 → 2/2 | 0 / 0 | $0.0006027 → $0.0006027 | 0.00% | $0.0053120 → $0.0053120 | 0.00% | Miss |
| writing | Both | 2/4 → 2/4 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| writing | 1 | 1/2 → 1/2 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| writing | 2 | 1/2 → 1/2 | 0 / 0 | $0.0014804 → $0.0014804 | 0.00% | $0.0108980 → $0.0108980 | 0.00% | Miss |
| English | Both | 0/8 → 2/8 | 0 / 2 | Undefined → $0.0101043 | — | Undefined → $0.0458100 | — | Descriptive |
| Spanish | Both | 0/8 → 0/8 | 0 / 0 | Undefined → Undefined | — | Undefined → Undefined | — | Descriptive |
| French | Both | 2/8 → 4/8 | 0 / 2 | $0.0106251 → $0.0053118 | 50.01% lower | $0.0463020 → $0.0231527 | 50.00% lower | Descriptive |

<details>
<summary>Calls, tools, tokens and spend by workload and round</summary>

| Setup | Workload | Round | Correct | Calls | Tools | Tokens | Spend | Full spend |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Codex · Baseline | code | 1 | 1/2 | 9 | 7 | 51,394 | $0.0106798 | $0.0551380 |
| Codex · Baseline | code | 2 | 1/2 | 9 | 7 | 51,379 | $0.0106159 | $0.0550750 |
| Codex · Baseline | code | Both | 2/4 | 18 | 14 | 102,773 | $0.0212957 | $0.1102130 |
| Codex · Baseline | extraction | 1 | 1/12 | 25 | 13 | 141,178 | $0.0306517 | $0.1450210 |
| Codex · Baseline | extraction | 2 | 1/12 | 25 | 13 | 141,231 | $0.0307671 | $0.1451580 |
| Codex · Baseline | extraction | Both | 2/24 | 50 | 26 | 282,409 | $0.0614188 | $0.2901790 |
| Codex · Baseline | classification | 1 | 2/2 | 2 | 0 | 10,603 | $0.0012064 | $0.0106240 |
| Codex · Baseline | classification | 2 | 2/2 | 2 | 0 | 10,603 | $0.0012055 | $0.0106240 |
| Codex · Baseline | classification | Both | 4/4 | 4 | 0 | 21,206 | $0.0024119 | $0.0212480 |
| Codex · Baseline | writing | 1 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Baseline | writing | 2 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Baseline | writing | Both | 2/4 | 4 | 0 | 21,358 | $0.0029608 | $0.0217960 |
| Codex · Baseline | all | 1 | 5/18 | 38 | 20 | 213,854 | $0.0440183 | $0.2216810 |
| Codex · Baseline | all | 2 | 5/18 | 38 | 20 | 213,892 | $0.0440689 | $0.2217550 |
| Codex · Baseline | all | Both | 10/36 | 76 | 40 | 427,746 | $0.0880872 | $0.4434360 |
| Codex · Installed | code | 1 | 1/2 | 9 | 7 | 51,229 | $0.0101794 | $0.0546070 |
| Codex · Installed | code | 2 | 1/2 | 9 | 7 | 51,299 | $0.0104255 | $0.0548720 |
| Codex · Installed | code | Both | 2/4 | 18 | 14 | 102,528 | $0.0206049 | $0.1094790 |
| Codex · Installed | extraction | 1 | 4/12 | 25 | 13 | 140,106 | $0.0292659 | $0.1436550 |
| Codex · Installed | extraction | 2 | 4/12 | 25 | 13 | 141,177 | $0.0303087 | $0.1446960 |
| Codex · Installed | extraction | Both | 8/24 | 50 | 26 | 281,283 | $0.0595746 | $0.2883510 |
| Codex · Installed | classification | 1 | 2/2 | 2 | 0 | 10,603 | $0.0012064 | $0.0106240 |
| Codex · Installed | classification | 2 | 2/2 | 2 | 0 | 10,603 | $0.0012055 | $0.0106240 |
| Codex · Installed | classification | Both | 4/4 | 4 | 0 | 21,206 | $0.0024119 | $0.0212480 |
| Codex · Installed | writing | 1 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Installed | writing | 2 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Installed | writing | Both | 2/4 | 4 | 0 | 21,358 | $0.0029608 | $0.0217960 |
| Codex · Installed | all | 1 | 8/18 | 38 | 20 | 212,617 | $0.0421321 | $0.2197840 |
| Codex · Installed | all | 2 | 8/18 | 38 | 20 | 213,758 | $0.0434201 | $0.2210900 |
| Codex · Installed | all | Both | 16/36 | 76 | 40 | 426,375 | $0.0855522 | $0.4408740 |
| Codex · Adapter | code | 1 | 1/2 | 9 | 7 | 51,693 | $0.0111087 | $0.0557370 |
| Codex · Adapter | code | 2 | 1/2 | 9 | 7 | 51,392 | $0.0102803 | $0.0548600 |
| Codex · Adapter | code | Both | 2/4 | 18 | 14 | 103,085 | $0.0213890 | $0.1105970 |
| Codex · Adapter | extraction | 1 | 3/12 | 25 | 13 | 140,172 | $0.0295611 | $0.1439430 |
| Codex · Adapter | extraction | 2 | 3/12 | 25 | 13 | 141,192 | $0.0303726 | $0.1447590 |
| Codex · Adapter | extraction | Both | 6/24 | 50 | 26 | 281,364 | $0.0599337 | $0.2887020 |
| Codex · Adapter | classification | 1 | 2/2 | 2 | 0 | 10,603 | $0.0012064 | $0.0106240 |
| Codex · Adapter | classification | 2 | 2/2 | 2 | 0 | 10,603 | $0.0012055 | $0.0106240 |
| Codex · Adapter | classification | Both | 4/4 | 4 | 0 | 21,206 | $0.0024119 | $0.0212480 |
| Codex · Adapter | writing | 1 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Adapter | writing | 2 | 1/2 | 2 | 0 | 10,679 | $0.0014804 | $0.0108980 |
| Codex · Adapter | writing | Both | 2/4 | 4 | 0 | 21,358 | $0.0029608 | $0.0217960 |
| Codex · Adapter | all | 1 | 7/18 | 38 | 20 | 213,147 | $0.0433566 | $0.2212020 |
| Codex · Adapter | all | 2 | 7/18 | 38 | 20 | 213,866 | $0.0433388 | $0.2211410 |
| Codex · Adapter | all | Both | 14/36 | 76 | 40 | 427,013 | $0.0866954 | $0.4423430 |
| Claude Code · Baseline | code | 1 | 0/2 | 9 | 7 | 22,046 | $0.0107213 | $0.0254570 |
| Claude Code · Baseline | code | 2 | 1/2 | 9 | 7 | 22,046 | $0.0107213 | $0.0254570 |
| Claude Code · Baseline | code | Both | 1/4 | 18 | 14 | 44,092 | $0.0214426 | $0.0509140 |
| Claude Code · Baseline | extraction | 1 | 2/12 | 24 | 12 | 57,776 | $0.0393794 | $0.0621170 |
| Claude Code · Baseline | extraction | 2 | 2/12 | 24 | 12 | 57,765 | $0.0393150 | $0.0620580 |
| Claude Code · Baseline | extraction | Both | 4/24 | 48 | 24 | 115,541 | $0.0786944 | $0.1241750 |
| Claude Code · Baseline | classification | 1 | 0/2 | 2 | 0 | 4,118 | $0.0041444 | $0.0041840 |
| Claude Code · Baseline | classification | 2 | 0/2 | 2 | 0 | 4,118 | $0.0041444 | $0.0041840 |
| Claude Code · Baseline | classification | Both | 0/4 | 4 | 0 | 8,236 | $0.0082888 | $0.0083680 |
| Claude Code · Baseline | writing | 1 | 1/2 | 2 | 0 | 4,193 | $0.0044243 | $0.0044630 |
| Claude Code · Baseline | writing | 2 | 1/2 | 2 | 0 | 4,193 | $0.0044252 | $0.0044630 |
| Claude Code · Baseline | writing | Both | 2/4 | 4 | 0 | 8,386 | $0.0088495 | $0.0089260 |
| Claude Code · Baseline | all | 1 | 3/18 | 37 | 19 | 88,133 | $0.0586694 | $0.0962210 |
| Claude Code · Baseline | all | 2 | 4/18 | 37 | 19 | 88,122 | $0.0586059 | $0.0961620 |
| Claude Code · Baseline | all | Both | 7/36 | 74 | 38 | 176,255 | $0.1172753 | $0.1923830 |
| Claude Code · Installed | code | 1 | 1/2 | 9 | 7 | 22,046 | $0.0107213 | $0.0254570 |
| Claude Code · Installed | code | 2 | 1/2 | 9 | 7 | 22,046 | $0.0107213 | $0.0254570 |
| Claude Code · Installed | code | Both | 2/4 | 18 | 14 | 44,092 | $0.0214426 | $0.0509140 |
| Claude Code · Installed | extraction | 1 | 4/12 | 22 | 10 | 52,245 | $0.0367956 | $0.0557820 |
| Claude Code · Installed | extraction | 2 | 4/12 | 22 | 10 | 52,294 | $0.0369712 | $0.0559630 |
| Claude Code · Installed | extraction | Both | 8/24 | 44 | 20 | 104,539 | $0.0737668 | $0.1117450 |
| Claude Code · Installed | classification | 1 | 0/2 | 2 | 0 | 4,118 | $0.0041444 | $0.0041840 |
| Claude Code · Installed | classification | 2 | 0/2 | 2 | 0 | 4,118 | $0.0041444 | $0.0041840 |
| Claude Code · Installed | classification | Both | 0/4 | 4 | 0 | 8,236 | $0.0082888 | $0.0083680 |
| Claude Code · Installed | writing | 1 | 1/2 | 2 | 0 | 4,193 | $0.0044243 | $0.0044630 |
| Claude Code · Installed | writing | 2 | 1/2 | 2 | 0 | 4,193 | $0.0044252 | $0.0044630 |
| Claude Code · Installed | writing | Both | 2/4 | 4 | 0 | 8,386 | $0.0088495 | $0.0089260 |
| Claude Code · Installed | all | 1 | 6/18 | 35 | 17 | 82,602 | $0.0560856 | $0.0898860 |
| Claude Code · Installed | all | 2 | 6/18 | 35 | 17 | 82,651 | $0.0562621 | $0.0900670 |
| Claude Code · Installed | all | Both | 12/36 | 70 | 34 | 165,253 | $0.1123477 | $0.1799530 |

</details>
