# Keeping module summaries at the project root

[Study plan](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/scope/library.csv)

Baseline keeps the full guide at the root. Scoped leaves each module heading and path there. Overview also keeps its first paragraph. Scoped and Overview use the same APE rule.

## Primary comparison from Baseline to Overview

**Keep the defaults unchanged.** The results do not establish the target across both clients and all four workloads.

| Client | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| Codex | Both | 4/24 → 4/24 | 2 | 2 | 38.30% | 33.66% | Inconclusive |
| Claude Code | Both | 12/24 → 2/24 | 0 | 10 | -295.42% | -229.04% | Inconclusive |

Savings measure the reduction in USD per success from the first setup to the second. Negative savings mean higher cost. The target requires 30% savings at both prices in each round and pooled, with no lost first passes. Stretch requires 50%. Each client must also clear the threshold on all four workloads.

## Calls and costs

The 144 sessions issued 282 calls. Usage was available for 282 calls and missing for 0. Each session had one attempt, so first and eventual passes coincide. Guide reads count successful reads of nested guides through tools.

| Client · setup | First and eventual | Calls | Tools | Guide reads | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex · Baseline | 4/24 | 56 | 35 | 0 | 483,601 | $0.15190870 | $0.50077300 | $0.03797718 | $0.12519325 | 0 |
| Codex · Scoped | 3/24 | 40 | 17 | 2 | 258,741 | $0.07590900 | $0.27140700 | $0.02530300 | $0.09046900 | 0 |
| Codex · Overview | 4/24 | 46 | 24 | 0 | 316,411 | $0.09373210 | $0.33219700 | $0.02343302 | $0.08304925 | 0 |
| Claude Code · Baseline | 12/24 | 49 | 26 | 0 | 263,776 | $0.15185650 | $0.28302700 | $0.01265471 | $0.02358558 | 0 |
| Claude Code · Scoped | 4/24 | 52 | 32 | 3 | 178,637 | $0.10652030 | $0.19885400 | $0.02663007 | $0.04971350 | 0 |
| Claude Code · Overview | 2/24 | 39 | 17 | 3 | 140,879 | $0.10007780 | $0.15521000 | $0.05003890 | $0.07760500 | 0 |

Costs include failed attempts, tool results and internal corrections. Local Qwen3 4B Instruct prices are illustrative. Per million tokens, fresh input costs $1, output $4, cache writes $1.25 and cache reads $0.10. Full price uses $1 for reads. Local tools and setup over 200 uses add no provider fees. The study excludes grading, probes, hardware, electricity and human time.

A missing charge leaves the affected totals unknown. Zero successes leave unit cost undefined. A dash withholds savings for an unavailable unit cost, an unmatched opening or different restart positions.

## Codex

<details>
<summary>Primary · Baseline → Overview</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| extraction | 1 | 2/3 → 1/3 | 0 | 1 | 20.39% | 32.72% | Miss |
| extraction | 2 | 2/3 → 1/3 | 0 | 1 | 20.63% | 32.78% | Miss |
| extraction | Both | 4/6 → 2/6 | 0 | 2 | 20.51% | 32.75% | Miss |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 2/12 → 2/12 | 1 | 1 | 39.67% | 36.47% | Inconclusive |
| all | 2 | 2/12 → 2/12 | 1 | 1 | 36.87% | 30.61% | Inconclusive |
| all | Both | 4/24 → 4/24 | 2 | 2 | 38.30% | 33.66% | Inconclusive |

</details>

<details>
<summary>Secondary · Baseline → Scoped</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 0/6 → 1/6 | 1 | 0 | — | — | Inconclusive |
| extraction | 1 | 2/3 → 1/3 | 0 | 1 | 35.99% | 36.70% | Miss |
| extraction | 2 | 2/3 → 1/3 | 0 | 1 | 35.00% | 36.46% | Miss |
| extraction | Both | 4/6 → 2/6 | 0 | 2 | 35.49% | 36.58% | Miss |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 2/12 → 2/12 | 1 | 1 | 51.76% | 48.23% | Inconclusive |
| all | 2 | 2/12 → 1/12 | 0 | 1 | -3.54% | -13.67% | Inconclusive |
| all | Both | 4/24 → 3/24 | 1 | 2 | 33.37% | 27.74% | Inconclusive |

</details>

<details>
<summary>Secondary · Scoped → Overview</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 1/6 → 0/6 | 0 | 1 | — | — | Inconclusive |
| extraction | 1 | 1/3 → 1/3 | 0 | 0 | -24.36% | -6.28% | Miss |
| extraction | 2 | 1/3 → 1/3 | 0 | 0 | -22.11% | -5.78% | Miss |
| extraction | Both | 2/6 → 2/6 | 0 | 0 | -23.23% | -6.03% | Miss |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 2/12 → 2/12 | 1 | 1 | -25.06% | -22.71% | Inconclusive |
| all | 2 | 1/12 → 2/12 | 1 | 0 | 39.03% | 38.96% | Inconclusive |
| all | Both | 3/24 → 4/24 | 2 | 1 | 7.39% | 8.20% | Inconclusive |

</details>

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Calls | Tools | Guide reads | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Baseline | 0/3 | 16 | 15 | 0 | 145,491 | $0.03983670 | $0.15219000 | Undefined | Undefined | 0 |
| code · R1 · Scoped | 1/3 | 11 | 8 | 0 | 73,745 | $0.02251970 | $0.07899200 | $0.02251970 | $0.07899200 | 0 |
| code · R1 · Overview | 0/3 | 14 | 12 | 0 | 99,660 | $0.02898270 | $0.10676700 | Undefined | Undefined | 0 |
| code · R2 · Baseline | 0/3 | 14 | 12 | 0 | 123,350 | $0.03206060 | $0.13099400 | Undefined | Undefined | 0 |
| code · R2 · Scoped | 0/3 | 11 | 9 | 2 | 74,708 | $0.01895720 | $0.08010500 | Undefined | Undefined | 0 |
| code · R2 · Overview | 0/3 | 14 | 12 | 0 | 100,394 | $0.02458130 | $0.10738400 | Undefined | Undefined | 0 |
| code · Both · Baseline | 0/6 | 30 | 27 | 0 | 268,841 | $0.07189730 | $0.28318400 | Undefined | Undefined | 0 |
| code · Both · Scoped | 1/6 | 22 | 17 | 2 | 148,453 | $0.04147690 | $0.15909700 | $0.04147690 | $0.15909700 | 0 |
| code · Both · Overview | 0/6 | 28 | 24 | 0 | 200,054 | $0.05356400 | $0.21415100 | Undefined | Undefined | 0 |
| extraction · R1 · Baseline | 2/3 | 7 | 4 | 0 | 57,949 | $0.01492810 | $0.05851600 | $0.00746405 | $0.02925800 | 0 |
| extraction · R1 · Scoped | 1/3 | 3 | 0 | 0 | 18,275 | $0.00477800 | $0.01852100 | $0.00477800 | $0.01852100 | 0 |
| extraction · R1 · Overview | 1/3 | 3 | 0 | 0 | 19,337 | $0.00594200 | $0.01968500 | $0.00594200 | $0.01968500 | 0 |
| extraction · R2 · Baseline | 2/3 | 7 | 4 | 0 | 57,971 | $0.01497320 | $0.05857100 | $0.00748660 | $0.02928550 | 0 |
| extraction · R2 · Scoped | 1/3 | 3 | 0 | 0 | 18,297 | $0.00486600 | $0.01860900 | $0.00486600 | $0.01860900 | 0 |
| extraction · R2 · Overview | 1/3 | 3 | 0 | 0 | 19,337 | $0.00594200 | $0.01968500 | $0.00594200 | $0.01968500 | 0 |
| extraction · Both · Baseline | 4/6 | 14 | 8 | 0 | 115,920 | $0.02990130 | $0.11708700 | $0.00747532 | $0.02927175 | 0 |
| extraction · Both · Scoped | 2/6 | 6 | 0 | 0 | 36,572 | $0.00964400 | $0.03713000 | $0.00482200 | $0.01856500 | 0 |
| extraction · Both · Overview | 2/6 | 6 | 0 | 0 | 38,674 | $0.01188400 | $0.03937000 | $0.00594200 | $0.01968500 | 0 |
| classification · R1 · Baseline | 0/3 | 3 | 0 | 0 | 24,725 | $0.01137200 | $0.02511500 | Undefined | Undefined | 0 |
| classification · R1 · Scoped | 0/3 | 3 | 0 | 0 | 18,469 | $0.00516100 | $0.01890400 | Undefined | Undefined | 0 |
| classification · R1 · Overview | 1/3 | 3 | 0 | 0 | 19,370 | $0.00567200 | $0.01941500 | $0.00567200 | $0.01941500 | 0 |
| classification · R2 · Baseline | 0/3 | 3 | 0 | 0 | 24,725 | $0.01137200 | $0.02511500 | Undefined | Undefined | 0 |
| classification · R2 · Scoped | 0/3 | 3 | 0 | 0 | 18,469 | $0.00516100 | $0.01890400 | Undefined | Undefined | 0 |
| classification · R2 · Overview | 1/3 | 3 | 0 | 0 | 19,370 | $0.00567200 | $0.01941500 | $0.00567200 | $0.01941500 | 0 |
| classification · Both · Baseline | 0/6 | 6 | 0 | 0 | 49,450 | $0.02274400 | $0.05023000 | Undefined | Undefined | 0 |
| classification · Both · Scoped | 0/6 | 6 | 0 | 0 | 36,938 | $0.01032200 | $0.03780800 | Undefined | Undefined | 0 |
| classification · Both · Overview | 2/6 | 6 | 0 | 0 | 38,740 | $0.01134400 | $0.03883000 | $0.00567200 | $0.01941500 | 0 |
| writing · R1 · Baseline | 0/3 | 3 | 0 | 0 | 24,695 | $0.01139300 | $0.02513600 | Undefined | Undefined | 0 |
| writing · R1 · Scoped | 0/3 | 3 | 0 | 0 | 18,389 | $0.00494300 | $0.01868600 | Undefined | Undefined | 0 |
| writing · R1 · Overview | 0/3 | 3 | 0 | 0 | 19,471 | $0.00617800 | $0.01992100 | Undefined | Undefined | 0 |
| writing · R2 · Baseline | 0/3 | 3 | 0 | 0 | 24,695 | $0.01597310 | $0.02513600 | Undefined | Undefined | 0 |
| writing · R2 · Scoped | 0/3 | 3 | 0 | 0 | 18,389 | $0.00952310 | $0.01868600 | Undefined | Undefined | 0 |
| writing · R2 · Overview | 0/3 | 3 | 0 | 0 | 19,472 | $0.01076210 | $0.01992500 | Undefined | Undefined | 0 |
| writing · Both · Baseline | 0/6 | 6 | 0 | 0 | 49,390 | $0.02736610 | $0.05027200 | Undefined | Undefined | 0 |
| writing · Both · Scoped | 0/6 | 6 | 0 | 0 | 36,778 | $0.01446610 | $0.03737200 | Undefined | Undefined | 0 |
| writing · Both · Overview | 0/6 | 6 | 0 | 0 | 38,943 | $0.01694010 | $0.03984600 | Undefined | Undefined | 0 |
| all · R1 · Baseline | 2/12 | 29 | 19 | 0 | 252,860 | $0.07752980 | $0.26095700 | $0.03876490 | $0.13047850 | 0 |
| all · R1 · Scoped | 2/12 | 20 | 8 | 0 | 128,878 | $0.03740170 | $0.13510300 | $0.01870085 | $0.06755150 | 0 |
| all · R1 · Overview | 2/12 | 23 | 12 | 0 | 157,838 | $0.04677470 | $0.16578800 | $0.02338735 | $0.08289400 | 0 |
| all · R2 · Baseline | 2/12 | 27 | 16 | 0 | 230,741 | $0.07437890 | $0.23981600 | $0.03718945 | $0.11990800 | 0 |
| all · R2 · Scoped | 1/12 | 20 | 9 | 2 | 129,863 | $0.03850730 | $0.13630400 | $0.03850730 | $0.13630400 | 0 |
| all · R2 · Overview | 2/12 | 23 | 12 | 0 | 158,573 | $0.04695740 | $0.16640900 | $0.02347870 | $0.08320450 | 0 |
| all · Both · Baseline | 4/24 | 56 | 35 | 0 | 483,601 | $0.15190870 | $0.50077300 | $0.03797718 | $0.12519325 | 0 |
| all · Both · Scoped | 3/24 | 40 | 17 | 2 | 258,741 | $0.07590900 | $0.27140700 | $0.02530300 | $0.09046900 | 0 |
| all · Both · Overview | 4/24 | 46 | 24 | 0 | 316,411 | $0.09373210 | $0.33219700 | $0.02343302 | $0.08304925 | 0 |

</details>

<details>
<summary>Language and starting folder</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Calls | Tools | Guide reads | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Baseline | 0/8 | 26 | 20 | 0 | 227,055 | $0.06310830 | $0.23495700 | Undefined | Undefined | 0 |
| English · Scoped | 1/8 | 18 | 11 | 2 | 121,786 | $0.03539770 | $0.12911200 | $0.03539770 | $0.12911200 | 0 |
| English · Overview | 2/8 | 18 | 12 | 0 | 126,243 | $0.03507720 | $0.13141500 | $0.01753860 | $0.06570750 | 0 |
| Spanish · Baseline | 2/8 | 14 | 6 | 0 | 118,923 | $0.04117770 | $0.12367800 | $0.02058885 | $0.06183900 | 0 |
| Spanish · Scoped | 2/8 | 14 | 6 | 0 | 87,971 | $0.02183540 | $0.09155300 | $0.01091770 | $0.04577650 | 0 |
| Spanish · Overview | 2/8 | 14 | 6 | 0 | 94,288 | $0.02731900 | $0.09958000 | $0.01365950 | $0.04979000 | 0 |
| French · Baseline | 2/8 | 16 | 9 | 0 | 137,623 | $0.04762270 | $0.14213800 | $0.02381135 | $0.07106900 | 0 |
| French · Scoped | 0/8 | 8 | 0 | 0 | 48,984 | $0.01867590 | $0.05074200 | Undefined | Undefined | 0 |
| French · Overview | 0/8 | 14 | 6 | 0 | 95,880 | $0.03133590 | $0.10120200 | Undefined | Undefined | 0 |
| Local folder · Baseline | 2/8 | 18 | 12 | 0 | 159,917 | $0.05389970 | $0.16604600 | $0.02694985 | $0.08302300 | 0 |
| Local folder · Scoped | 3/8 | 18 | 11 | 2 | 122,520 | $0.03520440 | $0.12891600 | $0.01173480 | $0.04297200 | 0 |
| Local folder · Overview | 2/8 | 18 | 12 | 0 | 127,079 | $0.03569990 | $0.13203500 | $0.01784995 | $0.06601750 | 0 |
| Project root · Baseline | 0/8 | 22 | 14 | 0 | 185,889 | $0.05433120 | $0.19194300 | Undefined | Undefined | 0 |
| Project root · Scoped | 0/8 | 14 | 6 | 0 | 85,157 | $0.02349560 | $0.08862500 | Undefined | Undefined | 0 |
| Project root · Overview | 0/8 | 14 | 6 | 0 | 91,957 | $0.02975320 | $0.09742600 | Undefined | Undefined | 0 |
| Other folder · Baseline | 2/8 | 16 | 9 | 0 | 137,795 | $0.04367780 | $0.14278400 | $0.02183890 | $0.07139200 | 0 |
| Other folder · Scoped | 0/8 | 8 | 0 | 0 | 51,064 | $0.01720900 | $0.05386600 | Undefined | Undefined | 0 |
| Other folder · Overview | 2/8 | 14 | 6 | 0 | 97,375 | $0.02827900 | $0.10273600 | $0.01413950 | $0.05136800 | 0 |

</details>

## Claude Code

<details>
<summary>Primary · Baseline → Overview</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 2/3 → 0/3 | 0 | 2 | — | — | Inconclusive |
| code | 2 | 2/3 → 0/3 | 0 | 2 | — | — | Inconclusive |
| code | Both | 4/6 → 0/6 | 0 | 4 | — | — | Inconclusive |
| extraction | 1 | 3/3 → 1/3 | 0 | 2 | -109.55% | -109.91% | Miss |
| extraction | 2 | 3/3 → 1/3 | 0 | 2 | -109.56% | -109.91% | Miss |
| extraction | Both | 6/6 → 2/6 | 0 | 4 | -109.55% | -109.91% | Miss |
| classification | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| classification | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| classification | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 6/12 → 1/12 | 0 | 5 | -304.12% | -219.60% | Inconclusive |
| all | 2 | 6/12 → 1/12 | 0 | 5 | -286.83% | -238.79% | Inconclusive |
| all | Both | 12/24 → 2/24 | 0 | 10 | -295.42% | -229.04% | Inconclusive |

</details>

<details>
<summary>Secondary · Baseline → Scoped</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 2/3 → 2/3 | 1 | 1 | 20.99% | 32.91% | Miss |
| code | 2 | 2/3 → 0/3 | 0 | 2 | — | — | Inconclusive |
| code | Both | 4/6 → 2/6 | 1 | 3 | -67.74% | -49.33% | Inconclusive |
| extraction | 1 | 3/3 → 1/3 | 0 | 2 | -85.28% | -85.74% | Miss |
| extraction | 2 | 3/3 → 1/3 | 0 | 2 | -84.39% | -84.85% | Miss |
| extraction | Both | 6/6 → 2/6 | 0 | 4 | -84.83% | -85.29% | Miss |
| classification | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| classification | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| classification | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 6/12 → 3/12 | 1 | 4 | -36.32% | -30.35% | Inconclusive |
| all | 2 | 6/12 → 1/12 | 0 | 5 | -332.63% | -353.10% | Inconclusive |
| all | Both | 12/24 → 4/24 | 1 | 9 | -110.44% | -110.78% | Inconclusive |

</details>

<details>
<summary>Secondary · Scoped → Overview</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 2/3 → 0/3 | 0 | 2 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| extraction | 1 | 1/3 → 1/3 | 0 | 0 | -13.10% | -13.01% | Miss |
| extraction | 2 | 1/3 → 1/3 | 0 | 0 | -13.65% | -13.56% | Miss |
| extraction | Both | 2/6 → 2/6 | 0 | 0 | -13.37% | -13.29% | Miss |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 3/12 → 1/12 | 0 | 2 | -196.46% | -145.18% | Inconclusive |
| all | 2 | 1/12 → 1/12 | 0 | 0 | 10.59% | 25.23% | Inconclusive |
| all | Both | 4/24 → 2/24 | 0 | 2 | -87.90% | -56.10% | Inconclusive |

</details>

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Calls | Tools | Guide reads | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Baseline | 2/3 | 16 | 14 | 0 | 90,471 | $0.03038400 | $0.09866700 | $0.01519200 | $0.04933350 | 0 |
| code · R1 · Scoped | 2/3 | 16 | 14 | 1 | 58,399 | $0.02400700 | $0.06619900 | $0.01200350 | $0.03309950 | 0 |
| code · R1 · Overview | 0/3 | 10 | 8 | 1 | 39,425 | $0.02041070 | $0.04607600 | Undefined | Undefined | 0 |
| code · R2 · Baseline | 2/3 | 15 | 12 | 0 | 84,179 | $0.03139880 | $0.09395600 | $0.01569940 | $0.04697800 | 0 |
| code · R2 · Scoped | 0/3 | 18 | 18 | 2 | 67,658 | $0.02780960 | $0.07762100 | Undefined | Undefined | 0 |
| code · R2 · Overview | 0/3 | 11 | 9 | 2 | 42,720 | $0.01883340 | $0.04797000 | Undefined | Undefined | 0 |
| code · Both · Baseline | 4/6 | 31 | 26 | 0 | 174,650 | $0.06178280 | $0.19262300 | $0.01544570 | $0.04815575 | 0 |
| code · Both · Scoped | 2/6 | 34 | 32 | 3 | 126,057 | $0.05181660 | $0.14382000 | $0.02590830 | $0.07191000 | 0 |
| code · Both · Overview | 0/6 | 21 | 17 | 3 | 82,145 | $0.03924410 | $0.09404600 | Undefined | Undefined | 0 |
| extraction · R1 · Baseline | 3/3 | 3 | 0 | 0 | 14,714 | $0.01469660 | $0.01475600 | $0.00489887 | $0.00491867 | 0 |
| extraction · R1 · Scoped | 1/3 | 3 | 0 | 0 | 8,698 | $0.00907660 | $0.00913600 | $0.00907660 | $0.00913600 | 0 |
| extraction · R1 · Overview | 1/3 | 3 | 0 | 0 | 9,764 | $0.01026560 | $0.01032500 | $0.01026560 | $0.01032500 | 0 |
| extraction · R2 · Baseline | 3/3 | 3 | 0 | 0 | 14,714 | $0.01469750 | $0.01475600 | $0.00489917 | $0.00491867 | 0 |
| extraction · R2 · Scoped | 1/3 | 3 | 0 | 0 | 8,687 | $0.00903350 | $0.00909200 | $0.00903350 | $0.00909200 | 0 |
| extraction · R2 · Overview | 1/3 | 3 | 0 | 0 | 9,764 | $0.01026650 | $0.01032500 | $0.01026650 | $0.01032500 | 0 |
| extraction · Both · Baseline | 6/6 | 6 | 0 | 0 | 29,428 | $0.02939410 | $0.02951200 | $0.00489902 | $0.00491867 | 0 |
| extraction · Both · Scoped | 2/6 | 6 | 0 | 0 | 17,385 | $0.01811010 | $0.01822800 | $0.00905505 | $0.00911400 | 0 |
| extraction · Both · Overview | 2/6 | 6 | 0 | 0 | 19,528 | $0.02053210 | $0.02065000 | $0.01026605 | $0.01032500 | 0 |
| classification · R1 · Baseline | 1/3 | 3 | 0 | 0 | 14,864 | $0.01485050 | $0.01490900 | $0.01485050 | $0.01490900 | 0 |
| classification · R1 · Scoped | 0/3 | 3 | 0 | 0 | 8,790 | $0.00905550 | $0.00911400 | Undefined | Undefined | 0 |
| classification · R1 · Overview | 0/3 | 3 | 0 | 0 | 9,756 | $0.00983550 | $0.00989400 | Undefined | Undefined | 0 |
| classification · R2 · Baseline | 1/3 | 3 | 0 | 0 | 14,864 | $0.01485140 | $0.01490900 | $0.01485140 | $0.01490900 | 0 |
| classification · R2 · Scoped | 0/3 | 3 | 0 | 0 | 8,790 | $0.00905640 | $0.00911400 | Undefined | Undefined | 0 |
| classification · R2 · Overview | 0/3 | 3 | 0 | 0 | 9,756 | $0.00983640 | $0.00989400 | Undefined | Undefined | 0 |
| classification · Both · Baseline | 2/6 | 6 | 0 | 0 | 29,728 | $0.02970190 | $0.02981800 | $0.01485095 | $0.01490900 | 0 |
| classification · Both · Scoped | 0/6 | 6 | 0 | 0 | 17,580 | $0.01811190 | $0.01822800 | Undefined | Undefined | 0 |
| classification · Both · Overview | 0/6 | 6 | 0 | 0 | 19,512 | $0.01967190 | $0.01978800 | Undefined | Undefined | 0 |
| writing · R1 · Baseline | 0/3 | 3 | 0 | 0 | 14,987 | $0.01548740 | $0.01554500 | Undefined | Undefined | 0 |
| writing · R1 · Scoped | 0/3 | 3 | 0 | 0 | 8,816 | $0.00926540 | $0.00932300 | Undefined | Undefined | 0 |
| writing · R1 · Overview | 0/3 | 3 | 0 | 0 | 9,842 | $0.01028540 | $0.01034300 | Undefined | Undefined | 0 |
| writing · R2 · Baseline | 0/3 | 3 | 0 | 0 | 14,983 | $0.01549030 | $0.01552900 | Undefined | Undefined | 0 |
| writing · R2 · Scoped | 0/3 | 3 | 0 | 0 | 8,799 | $0.00921630 | $0.00925500 | Undefined | Undefined | 0 |
| writing · R2 · Overview | 0/3 | 3 | 0 | 0 | 9,852 | $0.01034430 | $0.01038300 | Undefined | Undefined | 0 |
| writing · Both · Baseline | 0/6 | 6 | 0 | 0 | 29,970 | $0.03097770 | $0.03107400 | Undefined | Undefined | 0 |
| writing · Both · Scoped | 0/6 | 6 | 0 | 0 | 17,615 | $0.01848170 | $0.01857800 | Undefined | Undefined | 0 |
| writing · Both · Overview | 0/6 | 6 | 0 | 0 | 19,694 | $0.02062970 | $0.02072600 | Undefined | Undefined | 0 |
| all · R1 · Baseline | 6/12 | 25 | 14 | 0 | 135,036 | $0.07541850 | $0.14387700 | $0.01256975 | $0.02397950 | 0 |
| all · R1 · Scoped | 3/12 | 25 | 14 | 1 | 84,703 | $0.05140450 | $0.09377200 | $0.01713483 | $0.03125733 | 0 |
| all · R1 · Overview | 1/12 | 19 | 8 | 1 | 68,787 | $0.05079720 | $0.07663800 | $0.05079720 | $0.07663800 | 0 |
| all · R2 · Baseline | 6/12 | 24 | 12 | 0 | 128,740 | $0.07643800 | $0.13915000 | $0.01273967 | $0.02319167 | 0 |
| all · R2 · Scoped | 1/12 | 27 | 18 | 2 | 93,934 | $0.05511580 | $0.10508200 | $0.05511580 | $0.10508200 | 0 |
| all · R2 · Overview | 1/12 | 20 | 9 | 2 | 72,092 | $0.04928060 | $0.07857200 | $0.04928060 | $0.07857200 | 0 |
| all · Both · Baseline | 12/24 | 49 | 26 | 0 | 263,776 | $0.15185650 | $0.28302700 | $0.01265471 | $0.02358558 | 0 |
| all · Both · Scoped | 4/24 | 52 | 32 | 3 | 178,637 | $0.10652030 | $0.19885400 | $0.02663007 | $0.04971350 | 0 |
| all · Both · Overview | 2/24 | 39 | 17 | 3 | 140,879 | $0.10007780 | $0.15521000 | $0.05003890 | $0.07760500 | 0 |

</details>

<details>
<summary>Language and starting folder</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Calls | Tools | Guide reads | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Baseline | 4/8 | 16 | 8 | 0 | 83,939 | $0.05047310 | $0.08863400 | $0.01261827 | $0.02215850 | 0 |
| English · Scoped | 0/8 | 18 | 12 | 2 | 65,109 | $0.03957540 | $0.07301400 | Undefined | Undefined | 0 |
| English · Overview | 0/8 | 18 | 12 | 3 | 69,782 | $0.04092260 | $0.07667600 | Undefined | Undefined | 0 |
| Spanish · Baseline | 3/8 | 16 | 8 | 0 | 86,557 | $0.05124370 | $0.09462100 | $0.01708123 | $0.03154033 | 0 |
| Spanish · Scoped | 3/8 | 17 | 10 | 0 | 55,449 | $0.03459240 | $0.06220800 | $0.01153080 | $0.02073600 | 0 |
| Spanish · Overview | 2/8 | 13 | 5 | 0 | 44,862 | $0.03295620 | $0.04998600 | $0.01647810 | $0.02499300 | 0 |
| French · Baseline | 5/8 | 17 | 10 | 0 | 93,280 | $0.05013970 | $0.09977200 | $0.01002794 | $0.01995440 | 0 |
| French · Scoped | 1/8 | 17 | 10 | 1 | 58,079 | $0.03235250 | $0.06363200 | $0.03235250 | $0.06363200 | 0 |
| French · Overview | 0/8 | 8 | 0 | 0 | 26,235 | $0.02619900 | $0.02854800 | Undefined | Undefined | 0 |
| Local folder · Baseline | 4/8 | 16 | 8 | 0 | 84,017 | $0.05054330 | $0.08870600 | $0.01263582 | $0.02217650 | 0 |
| Local folder · Scoped | 2/8 | 18 | 12 | 2 | 65,907 | $0.03941760 | $0.07285800 | $0.01970880 | $0.03642900 | 0 |
| Local folder · Overview | 2/8 | 18 | 12 | 3 | 70,478 | $0.04076480 | $0.07652000 | $0.02038240 | $0.03826000 | 0 |
| Project root · Baseline | 5/8 | 16 | 8 | 0 | 86,507 | $0.05124350 | $0.09460100 | $0.01024870 | $0.01892020 | 0 |
| Project root · Scoped | 1/8 | 17 | 10 | 0 | 52,628 | $0.03228620 | $0.05988200 | $0.03228620 | $0.05988200 | 0 |
| Project root · Overview | 0/8 | 13 | 5 | 0 | 42,504 | $0.03134400 | $0.04835400 | Undefined | Undefined | 0 |
| Other folder · Baseline | 3/8 | 17 | 10 | 0 | 93,252 | $0.05006970 | $0.09972000 | $0.01668990 | $0.03324000 | 0 |
| Other folder · Scoped | 1/8 | 17 | 10 | 1 | 60,102 | $0.03481650 | $0.06611400 | $0.03481650 | $0.06611400 | 0 |
| Other folder · Overview | 0/8 | 8 | 0 | 0 | 27,897 | $0.02796900 | $0.03033600 | Undefined | Undefined | 0 |

</details>
