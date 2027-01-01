# Selecting a named reference before a local model call

[Study plan](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/scope/transit.csv)

Baseline keeps the original project guide. Rule only runs APE setup. Selection uses the same setup and a local adapter that can retain just one complete operator entry. The original rule, shared context and request stay visible.

Of 12 tasks, 4 qualified for shortening. The adapter shortened 16 of the 48 Selection openings. All fallbacks count. On a separate offline screen it also shortened 1 of 24 requests that required full context. Leave this option off.

## Primary comparison from Baseline to Selection

**Keep the defaults unchanged.** The results do not establish the target across both clients and all four workloads.

| Client | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| Codex | Both | 6/24 → 8/24 | 6 | 4 | 37.09% | 39.57% | Inconclusive |
| Claude Code | Both | 6/24 → 7/24 | 2 | 1 | 21.64% | 13.86% | Inconclusive |

Savings measure the reduction in USD per success from the first setup to the second. Negative savings mean higher cost. The target requires 30% savings at both prices in each round and pooled, with no lost first passes. Stretch requires 50%. Each client must also clear the threshold on all four workloads.

## Calls and costs

The 144 sessions issued 301 calls. Usage was available for 301 calls and missing for 0. Each session had one attempt, so first and eventual passes coincide.

| Client · setup | First and eventual | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex · Baseline | 6/24 | 49 | 25 | 433,263 | $0.14059740 | $0.45439500 | $0.02343290 | $0.07573250 | 0 |
| Codex · Rule only | 5/24 | 54 | 30 | 495,091 | $0.15597880 | $0.52036000 | $0.03119576 | $0.10407200 | 0 |
| Codex · Selection | 8/24 | 42 | 18 | 348,449 | $0.11792840 | $0.36613400 | $0.01474105 | $0.04576675 | 0 |
| Claude Code · Baseline | 6/24 | 50 | 29 | 280,675 | $0.17362720 | $0.30583900 | $0.02893787 | $0.05097317 | 0 |
| Claude Code · Rule only | 7/24 | 50 | 28 | 284,031 | $0.17641110 | $0.30956700 | $0.02520159 | $0.04422386 | 0 |
| Claude Code · Selection | 7/24 | 56 | 34 | 282,113 | $0.15874010 | $0.30736700 | $0.02267716 | $0.04390957 | 0 |

Costs include failed attempts, tool results and internal corrections. Local Qwen3 4B Instruct prices are illustrative. Per million tokens, fresh input costs $1, output $4, cache writes $1.25 and cache reads $0.10. Full price uses $1 for reads. Local tools and setup over 200 uses add no provider fees. The study excludes grading, probes, hardware, electricity and human time.

A missing charge leaves the affected totals unknown. Zero successes leave unit cost undefined. A dash withholds savings for an unavailable unit cost, an unmatched opening or different restart positions.

## Did the next task reuse the prefix?

This descriptive check compares first calls in Rule only and Selection. Groups follow the Selection order. Counts are totals over comparable pairs. A failure later in the attempt still counts. Opening charges are already in the main results.

| Client | Round | Opening | Pairs | Excluded | Fresh input, rule → selection | Cache reads, rule → selection |
|---|---|---|---:|---:|---:|---:|
| Codex | 1 | Shortened | 4 | 0 | 6,893 → 3,394 | 26,909 → 20,461 |
| Codex | 1 | Full after shortened | 4 | 0 | 13,594 → 13,594 | 20,362 → 20,362 |
| Codex | 1 | Full after full | 3 | 0 | 6,823 → 6,823 | 18,535 → 18,535 |
| Codex | 1 | Cold opening | 1 | 0 | 8,481 → 8,481 | 0 → 0 |
| Codex | 2 | Shortened | 4 | 0 | 13,440 → 3,493 | 20,362 → 20,362 |
| Codex | 2 | Full after shortened | 4 | 0 | 6,962 → 13,410 | 26,909 → 20,461 |
| Codex | 2 | Full after full | 3 | 0 | 6,895 → 6,895 | 18,535 → 18,535 |
| Codex | 2 | Cold opening | 1 | 0 | 8,494 → 8,494 | 0 → 0 |
| Codex | Both | Shortened | 8 | 0 | 20,333 → 6,887 | 47,271 → 40,823 |
| Codex | Both | Full after shortened | 8 | 0 | 20,556 → 27,004 | 47,271 → 40,823 |
| Codex | Both | Full after full | 6 | 0 | 13,718 → 13,718 | 37,070 → 37,070 |
| Codex | Both | Cold opening | 2 | 0 | 16,975 → 16,975 | 0 → 0 |
| Claude Code | 1 | Shortened | 4 | 0 | 20,717 → 10,770 | 87 → 87 |
| Claude Code | 1 | Full after shortened | 4 | 0 | 20,852 → 20,852 | 86 → 86 |
| Claude Code | 1 | Full after full | 3 | 0 | 15,553 → 15,553 | 65 → 65 |
| Claude Code | 1 | Cold opening | 1 | 0 | 5,226 → 5,226 | 0 → 0 |
| Claude Code | 2 | Shortened | 4 | 0 | 20,718 → 10,771 | 86 → 86 |
| Claude Code | 2 | Full after shortened | 4 | 0 | 20,777 → 20,777 | 87 → 87 |
| Claude Code | 2 | Full after full | 3 | 0 | 15,614 → 15,614 | 65 → 65 |
| Claude Code | 2 | Cold opening | 1 | 0 | 5,239 → 5,239 | 0 → 0 |
| Claude Code | Both | Shortened | 8 | 0 | 41,435 → 21,541 | 173 → 173 |
| Claude Code | Both | Full after shortened | 8 | 0 | 41,629 → 41,629 | 173 → 173 |
| Claude Code | Both | Full after full | 6 | 0 | 31,167 → 31,167 | 130 → 130 |
| Claude Code | Both | Cold opening | 2 | 0 | 10,465 → 10,465 | 0 → 0 |

These groups depend on the fixed task order and cache settings. The first full guide after a change can cost more than the same guide after a matching prefix. The chart cannot establish how other task orders or hosts would behave.

## Codex

<details>
<summary>Primary · Baseline → Selection</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| extraction | 1 | 1/3 → 3/3 | 2 | 0 | 75.05% | 73.27% | Stretch |
| extraction | 2 | 1/3 → 3/3 | 2 | 0 | 81.05% | 73.27% | Stretch |
| extraction | Both | 2/6 → 6/6 | 4 | 0 | 78.47% | 73.27% | Stretch |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| all | 1 | 3/12 → 4/12 | 3 | 2 | 36.49% | 38.33% | Inconclusive |
| all | 2 | 3/12 → 4/12 | 3 | 2 | 37.68% | 40.76% | Inconclusive |
| all | Both | 6/24 → 8/24 | 6 | 4 | 37.09% | 39.57% | Inconclusive |

</details>

<details>
<summary>Secondary · Baseline → Rule only</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| extraction | 1 | 1/3 → 2/3 | 1 | 0 | 48.43% | 49.31% | Target |
| extraction | 2 | 1/3 → 2/3 | 1 | 0 | 49.14% | 49.61% | Target |
| extraction | Both | 2/6 → 4/6 | 2 | 0 | 48.84% | 49.46% | Target |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 1/3 → 1/3 | 0 | 0 | -20.64% | -50.77% | Miss |
| writing | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | Both | 2/6 → 1/6 | 0 | 1 | -135.23% | -201.47% | Inconclusive |
| all | 1 | 3/12 → 3/12 | 1 | 1 | -16.09% | -21.93% | Inconclusive |
| all | 2 | 3/12 → 2/12 | 1 | 2 | -58.80% | -61.10% | Inconclusive |
| all | Both | 6/24 → 5/24 | 2 | 3 | -33.13% | -37.42% | Inconclusive |

</details>

<details>
<summary>Secondary · Rule only → Selection</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| extraction | 1 | 2/3 → 3/3 | 1 | 0 | 51.63% | 47.27% | Target |
| extraction | 2 | 2/3 → 3/3 | 1 | 0 | 62.73% | 46.95% | Target |
| extraction | Both | 4/6 → 6/6 | 2 | 0 | 57.92% | 47.11% | Target |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 1/6 → 0/6 | 0 | 1 | — | — | Inconclusive |
| all | 1 | 3/12 → 4/12 | 2 | 1 | 45.30% | 49.42% | Inconclusive |
| all | 2 | 2/12 → 4/12 | 2 | 0 | 60.76% | 63.22% | Inconclusive |
| all | Both | 5/24 → 8/24 | 4 | 1 | 52.75% | 56.02% | Inconclusive |

</details>

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Baseline | 1/3 | 13 | 10 | 116,213 | $0.03261950 | $0.12333500 | $0.03261950 | $0.12333500 | 0 |
| code · R1 · Rule only | 0/3 | 15 | 12 | 138,427 | $0.03835690 | $0.14632900 | Undefined | Undefined | 0 |
| code · R1 · Selection | 0/3 | 12 | 9 | 106,956 | $0.03008850 | $0.11277600 | Undefined | Undefined | 0 |
| code · R2 · Baseline | 1/3 | 14 | 11 | 125,083 | $0.02866420 | $0.13196800 | $0.02866420 | $0.13196800 | 0 |
| code · R2 · Rule only | 0/3 | 13 | 10 | 117,254 | $0.02860460 | $0.12457700 | Undefined | Undefined | 0 |
| code · R2 · Selection | 0/3 | 12 | 9 | 107,407 | $0.02927800 | $0.11384200 | Undefined | Undefined | 0 |
| code · Both · Baseline | 2/6 | 27 | 21 | 241,296 | $0.06128370 | $0.25530300 | $0.03064185 | $0.12765150 | 0 |
| code · Both · Rule only | 0/6 | 28 | 22 | 255,681 | $0.06696150 | $0.27090600 | Undefined | Undefined | 0 |
| code · Both · Selection | 0/6 | 24 | 18 | 214,363 | $0.05936650 | $0.22661800 | Undefined | Undefined | 0 |
| extraction · R1 · Baseline | 1/3 | 3 | 0 | 25,130 | $0.00879740 | $0.02540600 | $0.00879740 | $0.02540600 | 0 |
| extraction · R1 · Rule only | 2/3 | 3 | 0 | 25,407 | $0.00907380 | $0.02575800 | $0.00453690 | $0.01287900 | 0 |
| extraction · R1 · Selection | 3/3 | 3 | 0 | 20,315 | $0.00658400 | $0.02037200 | $0.00219467 | $0.00679067 | 0 |
| extraction · R2 · Baseline | 1/3 | 3 | 0 | 25,129 | $0.01165900 | $0.02540200 | $0.01165900 | $0.02540200 | 0 |
| extraction · R2 · Rule only | 2/3 | 3 | 0 | 25,368 | $0.01185900 | $0.02560200 | $0.00592950 | $0.01280100 | 0 |
| extraction · R2 · Selection | 3/3 | 3 | 0 | 20,315 | $0.00662900 | $0.02037200 | $0.00220967 | $0.00679067 | 0 |
| extraction · Both · Baseline | 2/6 | 6 | 0 | 50,259 | $0.02045640 | $0.05080800 | $0.01022820 | $0.02540400 | 0 |
| extraction · Both · Rule only | 4/6 | 6 | 0 | 50,775 | $0.02093280 | $0.05136000 | $0.00523320 | $0.01284000 | 0 |
| extraction · Both · Selection | 6/6 | 6 | 0 | 40,630 | $0.01321300 | $0.04074400 | $0.00220217 | $0.00679067 | 0 |
| classification · R1 · Baseline | 0/3 | 3 | 0 | 25,973 | $0.01470500 | $0.02844800 | Undefined | Undefined | 0 |
| classification · R1 · Rule only | 0/3 | 3 | 0 | 26,762 | $0.01710500 | $0.03084800 | Undefined | Undefined | 0 |
| classification · R1 · Selection | 1/3 | 3 | 0 | 23,746 | $0.01244800 | $0.02619100 | $0.01244800 | $0.02619100 | 0 |
| classification · R2 · Baseline | 0/3 | 3 | 0 | 26,096 | $0.01231970 | $0.02894000 | Undefined | Undefined | 0 |
| classification · R2 · Rule only | 0/3 | 3 | 0 | 26,609 | $0.01354010 | $0.03023600 | Undefined | Undefined | 0 |
| classification · R2 · Selection | 1/3 | 3 | 0 | 23,479 | $0.01133410 | $0.02512300 | $0.01133410 | $0.02512300 | 0 |
| classification · Both · Baseline | 0/6 | 6 | 0 | 52,069 | $0.02702470 | $0.05738800 | Undefined | Undefined | 0 |
| classification · Both · Rule only | 0/6 | 6 | 0 | 53,371 | $0.03064510 | $0.06108400 | Undefined | Undefined | 0 |
| classification · Both · Selection | 2/6 | 6 | 0 | 47,225 | $0.02378210 | $0.05131400 | $0.01189105 | $0.02565700 | 0 |
| writing · R1 · Baseline | 1/3 | 5 | 2 | 44,818 | $0.01361350 | $0.04544200 | $0.01361350 | $0.04544200 | 0 |
| writing · R1 · Rule only | 1/3 | 7 | 4 | 67,634 | $0.01642280 | $0.06851300 | $0.01642280 | $0.06851300 | 0 |
| writing · R1 · Selection | 0/3 | 3 | 0 | 23,113 | $0.00993010 | $0.02371900 | Undefined | Undefined | 0 |
| writing · R2 · Baseline | 1/3 | 5 | 2 | 44,821 | $0.01821910 | $0.04545400 | $0.01821910 | $0.04545400 | 0 |
| writing · R2 · Rule only | 0/3 | 7 | 4 | 67,630 | $0.02101660 | $0.06849700 | Undefined | Undefined | 0 |
| writing · R2 · Selection | 0/3 | 3 | 0 | 23,118 | $0.01163670 | $0.02373900 | Undefined | Undefined | 0 |
| writing · Both · Baseline | 2/6 | 10 | 4 | 89,639 | $0.03183260 | $0.09089600 | $0.01591630 | $0.04544800 | 0 |
| writing · Both · Rule only | 1/6 | 14 | 8 | 135,264 | $0.03743940 | $0.13701000 | $0.03743940 | $0.13701000 | 0 |
| writing · Both · Selection | 0/6 | 6 | 0 | 46,231 | $0.02156680 | $0.04745800 | Undefined | Undefined | 0 |
| all · R1 · Baseline | 3/12 | 24 | 12 | 212,134 | $0.06973540 | $0.22263100 | $0.02324513 | $0.07421033 | 0 |
| all · R1 · Rule only | 3/12 | 28 | 16 | 258,230 | $0.08095850 | $0.27144800 | $0.02698617 | $0.09048267 | 0 |
| all · R1 · Selection | 4/12 | 21 | 9 | 174,130 | $0.05905060 | $0.18305800 | $0.01476265 | $0.04576450 | 0 |
| all · R2 · Baseline | 3/12 | 25 | 13 | 221,129 | $0.07086200 | $0.23176400 | $0.02362067 | $0.07725467 | 0 |
| all · R2 · Rule only | 2/12 | 26 | 14 | 236,861 | $0.07502030 | $0.24891200 | $0.03751015 | $0.12445600 | 0 |
| all · R2 · Selection | 4/12 | 21 | 9 | 174,319 | $0.05887780 | $0.18307600 | $0.01471945 | $0.04576900 | 0 |
| all · Both · Baseline | 6/24 | 49 | 25 | 433,263 | $0.14059740 | $0.45439500 | $0.02343290 | $0.07573250 | 0 |
| all · Both · Rule only | 5/24 | 54 | 30 | 495,091 | $0.15597880 | $0.52036000 | $0.03119576 | $0.10407200 | 0 |
| all · Both · Selection | 8/24 | 42 | 18 | 348,449 | $0.11792840 | $0.36613400 | $0.01474105 | $0.04576675 | 0 |

</details>

<details>
<summary>Language and starting folder</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Baseline | 0/8 | 14 | 6 | 121,558 | $0.04306900 | $0.12758800 | Undefined | Undefined | 0 |
| English · Rule only | 2/8 | 16 | 8 | 144,680 | $0.05069630 | $0.15266900 | $0.02534815 | $0.07633450 | 0 |
| English · Selection | 2/8 | 14 | 6 | 122,666 | $0.04675880 | $0.12886400 | $0.02337940 | $0.06443200 | 0 |
| Spanish · Baseline | 4/8 | 18 | 10 | 160,158 | $0.04397790 | $0.16604400 | $0.01099448 | $0.04151100 | 0 |
| Spanish · Rule only | 3/8 | 22 | 14 | 207,365 | $0.05250890 | $0.21571400 | $0.01750297 | $0.07190467 | 0 |
| Spanish · Selection | 4/8 | 14 | 6 | 107,044 | $0.02449510 | $0.11115700 | $0.00612377 | $0.02778925 | 0 |
| French · Baseline | 2/8 | 17 | 9 | 151,547 | $0.05355050 | $0.16076300 | $0.02677525 | $0.08038150 | 0 |
| French · Rule only | 0/8 | 16 | 8 | 143,046 | $0.05277360 | $0.15197700 | Undefined | Undefined | 0 |
| French · Selection | 2/8 | 14 | 6 | 118,739 | $0.04667450 | $0.12611300 | $0.02333725 | $0.06305650 | 0 |
| Local folder · Baseline | 2/8 | 14 | 6 | 121,775 | $0.05094530 | $0.12802400 | $0.02547265 | $0.06401200 | 0 |
| Local folder · Rule only | 2/8 | 16 | 8 | 144,923 | $0.05875220 | $0.15320900 | $0.02937610 | $0.07660450 | 0 |
| Local folder · Selection | 2/8 | 14 | 6 | 117,889 | $0.04979470 | $0.12438400 | $0.02489735 | $0.06219200 | 0 |
| Project root · Baseline | 0/8 | 14 | 6 | 121,139 | $0.03258680 | $0.12707600 | Undefined | Undefined | 0 |
| Project root · Rule only | 0/8 | 14 | 6 | 123,263 | $0.03594020 | $0.13128800 | Undefined | Undefined | 0 |
| Project root · Selection | 4/8 | 14 | 6 | 111,870 | $0.02611920 | $0.11570700 | $0.00652980 | $0.02892675 | 0 |
| Other folder · Baseline | 4/8 | 21 | 13 | 190,349 | $0.05706530 | $0.19929500 | $0.01426632 | $0.04982375 | 0 |
| Other folder · Rule only | 3/8 | 24 | 16 | 226,905 | $0.06128640 | $0.23586300 | $0.02042880 | $0.07862100 | 0 |
| Other folder · Selection | 2/8 | 14 | 6 | 118,690 | $0.04201450 | $0.12604300 | $0.02100725 | $0.06302150 | 0 |

</details>

## Claude Code

<details>
<summary>Primary · Baseline → Selection</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | 2 | 1/3 → 1/3 | 0 | 0 | 9.20% | 8.77% | Miss |
| code | Both | 2/6 → 1/6 | 0 | 1 | -107.83% | -103.73% | Inconclusive |
| extraction | 1 | 2/3 → 2/3 | 0 | 0 | 30.99% | 30.87% | Target |
| extraction | 2 | 2/3 → 2/3 | 0 | 0 | 30.98% | 30.87% | Target |
| extraction | Both | 4/6 → 4/6 | 0 | 0 | 30.99% | 30.87% | Target |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| all | 1 | 3/12 → 3/12 | 1 | 1 | 3.28% | -8.25% | Inconclusive |
| all | 2 | 3/12 → 4/12 | 1 | 0 | 35.25% | 29.90% | Inconclusive |
| all | Both | 6/24 → 7/24 | 2 | 1 | 21.64% | 13.86% | Inconclusive |

</details>

<details>
<summary>Secondary · Baseline → Rule only</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| code | 2 | 1/3 → 1/3 | 0 | 0 | 9.20% | 8.77% | Miss |
| code | Both | 2/6 → 1/6 | 0 | 1 | -107.83% | -103.73% | Inconclusive |
| extraction | 1 | 2/3 → 2/3 | 0 | 0 | -1.65% | -1.64% | Miss |
| extraction | 2 | 2/3 → 2/3 | 0 | 0 | -1.65% | -1.64% | Miss |
| extraction | Both | 4/6 → 4/6 | 0 | 0 | -1.65% | -1.64% | Miss |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| writing | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| writing | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| all | 1 | 3/12 → 3/12 | 1 | 1 | -7.10% | -9.00% | Inconclusive |
| all | 2 | 3/12 → 4/12 | 1 | 0 | 27.76% | 29.39% | Inconclusive |
| all | Both | 6/24 → 7/24 | 2 | 1 | 12.91% | 13.24% | Inconclusive |

</details>

<details>
<summary>Secondary · Rule only → Selection</summary>

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | 2 | 1/3 → 1/3 | 0 | 0 | 0.00% | 0.00% | Miss |
| code | Both | 1/6 → 1/6 | 0 | 0 | 0.00% | 0.00% | Inconclusive |
| extraction | 1 | 2/3 → 2/3 | 0 | 0 | 32.10% | 31.98% | Target |
| extraction | 2 | 2/3 → 2/3 | 0 | 0 | 32.10% | 31.98% | Target |
| extraction | Both | 4/6 → 4/6 | 0 | 0 | 32.10% | 31.98% | Target |
| classification | 1 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 1/3 | 1 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 2/6 | 2 | 0 | — | — | Inconclusive |
| writing | 1 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | 2 | 1/3 → 0/3 | 0 | 1 | — | — | Inconclusive |
| writing | Both | 2/6 → 0/6 | 0 | 2 | — | — | Inconclusive |
| all | 1 | 3/12 → 3/12 | 1 | 1 | 9.69% | 0.69% | Inconclusive |
| all | 2 | 4/12 → 4/12 | 1 | 1 | 10.37% | 0.73% | Inconclusive |
| all | Both | 7/24 → 7/24 | 2 | 2 | 10.02% | 0.71% | Inconclusive |

</details>

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Baseline | 1/3 | 15 | 13 | 86,489 | $0.03488300 | $0.09512900 | $0.03488300 | $0.09512900 | 0 |
| code · R1 · Rule only | 0/3 | 16 | 14 | 96,238 | $0.04137730 | $0.10868200 | Undefined | Undefined | 0 |
| code · R1 · Selection | 0/3 | 16 | 14 | 96,238 | $0.04137730 | $0.10868200 | Undefined | Undefined | 0 |
| code · R2 · Baseline | 1/3 | 17 | 16 | 100,095 | $0.03912450 | $0.11076000 | $0.03912450 | $0.11076000 | 0 |
| code · R2 · Rule only | 1/3 | 16 | 14 | 92,596 | $0.03552610 | $0.10104700 | $0.03552610 | $0.10104700 | 0 |
| code · R2 · Selection | 1/3 | 16 | 14 | 92,596 | $0.03552610 | $0.10104700 | $0.03552610 | $0.10104700 | 0 |
| code · Both · Baseline | 2/6 | 32 | 29 | 186,584 | $0.07400750 | $0.20588900 | $0.03700375 | $0.10294450 | 0 |
| code · Both · Rule only | 1/6 | 32 | 28 | 188,834 | $0.07690340 | $0.20972900 | $0.07690340 | $0.20972900 | 0 |
| code · Both · Selection | 1/6 | 32 | 28 | 188,834 | $0.07690340 | $0.20972900 | $0.07690340 | $0.20972900 | 0 |
| extraction · R1 · Baseline | 2/3 | 3 | 0 | 15,305 | $0.01530350 | $0.01536200 | $0.00765175 | $0.00768100 | 0 |
| extraction · R1 · Rule only | 2/3 | 3 | 0 | 15,557 | $0.01555550 | $0.01561400 | $0.00777775 | $0.00780700 | 0 |
| extraction · R1 · Selection | 2/3 | 3 | 0 | 10,563 | $0.01056150 | $0.01062000 | $0.00528075 | $0.00531000 | 0 |
| extraction · R2 · Baseline | 2/3 | 3 | 0 | 15,305 | $0.01530440 | $0.01536200 | $0.00765220 | $0.00768100 | 0 |
| extraction · R2 · Rule only | 2/3 | 3 | 0 | 15,557 | $0.01555640 | $0.01561400 | $0.00777820 | $0.00780700 | 0 |
| extraction · R2 · Selection | 2/3 | 3 | 0 | 10,563 | $0.01056240 | $0.01062000 | $0.00528120 | $0.00531000 | 0 |
| extraction · Both · Baseline | 4/6 | 6 | 0 | 30,610 | $0.03060790 | $0.03072400 | $0.00765198 | $0.00768100 | 0 |
| extraction · Both · Rule only | 4/6 | 6 | 0 | 31,114 | $0.03111190 | $0.03122800 | $0.00777798 | $0.00780700 | 0 |
| extraction · Both · Selection | 4/6 | 6 | 0 | 21,126 | $0.02112390 | $0.02124000 | $0.00528098 | $0.00531000 | 0 |
| classification · R1 · Baseline | 0/3 | 3 | 0 | 16,270 | $0.01884340 | $0.01890100 | Undefined | Undefined | 0 |
| classification · R1 · Rule only | 0/3 | 3 | 0 | 16,204 | $0.01782340 | $0.01788100 | Undefined | Undefined | 0 |
| classification · R1 · Selection | 1/3 | 3 | 0 | 13,618 | $0.01488640 | $0.01494400 | $0.01488640 | $0.01494400 | 0 |
| classification · R2 · Baseline | 0/3 | 3 | 0 | 16,041 | $0.01792650 | $0.01798500 | Undefined | Undefined | 0 |
| classification · R2 · Rule only | 0/3 | 3 | 0 | 16,174 | $0.01770250 | $0.01776100 | Undefined | Undefined | 0 |
| classification · R2 · Selection | 1/3 | 3 | 0 | 13,588 | $0.01476550 | $0.01482400 | $0.01476550 | $0.01482400 | 0 |
| classification · Both · Baseline | 0/6 | 6 | 0 | 32,311 | $0.03676990 | $0.03688600 | Undefined | Undefined | 0 |
| classification · Both · Rule only | 0/6 | 6 | 0 | 32,378 | $0.03552590 | $0.03564200 | Undefined | Undefined | 0 |
| classification · Both · Selection | 2/6 | 6 | 0 | 27,206 | $0.02965190 | $0.02976800 | $0.01482595 | $0.01488400 | 0 |
| writing · R1 · Baseline | 0/3 | 3 | 0 | 15,582 | $0.01609950 | $0.01615800 | Undefined | Undefined | 0 |
| writing · R1 · Rule only | 1/3 | 3 | 0 | 15,851 | $0.01641950 | $0.01647800 | $0.01641950 | $0.01647800 | 0 |
| writing · R1 · Selection | 0/3 | 6 | 3 | 22,472 | $0.01551500 | $0.02330900 | Undefined | Undefined | 0 |
| writing · R2 · Baseline | 0/3 | 3 | 0 | 15,588 | $0.01614240 | $0.01618200 | Undefined | Undefined | 0 |
| writing · R2 · Rule only | 1/3 | 3 | 0 | 15,854 | $0.01645040 | $0.01649000 | $0.01645040 | $0.01649000 | 0 |
| writing · R2 · Selection | 0/3 | 6 | 3 | 22,475 | $0.01554590 | $0.02332100 | Undefined | Undefined | 0 |
| writing · Both · Baseline | 0/6 | 6 | 0 | 31,170 | $0.03224190 | $0.03234000 | Undefined | Undefined | 0 |
| writing · Both · Rule only | 2/6 | 6 | 0 | 31,705 | $0.03286990 | $0.03296800 | $0.01643495 | $0.01648400 | 0 |
| writing · Both · Selection | 0/6 | 12 | 6 | 44,947 | $0.03106090 | $0.04663000 | Undefined | Undefined | 0 |
| all · R1 · Baseline | 3/12 | 24 | 13 | 133,646 | $0.08512940 | $0.14555000 | $0.02837647 | $0.04851667 | 0 |
| all · R1 · Rule only | 3/12 | 25 | 14 | 143,850 | $0.09117570 | $0.15865500 | $0.03039190 | $0.05288500 | 0 |
| all · R1 · Selection | 3/12 | 28 | 17 | 142,891 | $0.08234020 | $0.15755500 | $0.02744673 | $0.05251833 | 0 |
| all · R2 · Baseline | 3/12 | 26 | 16 | 147,029 | $0.08849780 | $0.16028900 | $0.02949927 | $0.05342967 | 0 |
| all · R2 · Rule only | 4/12 | 25 | 14 | 140,181 | $0.08523540 | $0.15091200 | $0.02130885 | $0.03772800 | 0 |
| all · R2 · Selection | 4/12 | 28 | 17 | 139,222 | $0.07639990 | $0.14981200 | $0.01909998 | $0.03745300 | 0 |
| all · Both · Baseline | 6/24 | 50 | 29 | 280,675 | $0.17362720 | $0.30583900 | $0.02893787 | $0.05097317 | 0 |
| all · Both · Rule only | 7/24 | 50 | 28 | 284,031 | $0.17641110 | $0.30956700 | $0.02520159 | $0.04422386 | 0 |
| all · Both · Selection | 7/24 | 56 | 34 | 282,113 | $0.15874010 | $0.30736700 | $0.02267716 | $0.04390957 | 0 |

</details>

<details>
<summary>Language and starting folder</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Baseline | 3/8 | 17 | 10 | 94,812 | $0.05672400 | $0.10230000 | $0.01890800 | $0.03410000 | 0 |
| English · Rule only | 3/8 | 16 | 8 | 90,589 | $0.05884450 | $0.09959200 | $0.01961483 | $0.03319733 | 0 |
| English · Selection | 3/8 | 16 | 8 | 90,589 | $0.05884450 | $0.09959200 | $0.01961483 | $0.03319733 | 0 |
| Spanish · Baseline | 0/8 | 16 | 9 | 89,006 | $0.05637890 | $0.09674300 | Undefined | Undefined | 0 |
| Spanish · Rule only | 2/8 | 18 | 12 | 104,034 | $0.06198120 | $0.11416500 | $0.03099060 | $0.05708250 | 0 |
| Spanish · Selection | 2/8 | 24 | 18 | 107,084 | $0.04927820 | $0.11693300 | $0.02463910 | $0.05846650 | 0 |
| French · Baseline | 3/8 | 17 | 10 | 96,857 | $0.06052430 | $0.10679600 | $0.02017477 | $0.03559867 | 0 |
| French · Rule only | 2/8 | 16 | 8 | 89,408 | $0.05558540 | $0.09581000 | $0.02779270 | $0.04790500 | 0 |
| French · Selection | 2/8 | 16 | 8 | 84,440 | $0.05061740 | $0.09084200 | $0.02530870 | $0.04542100 | 0 |
| Local folder · Baseline | 1/8 | 17 | 10 | 94,946 | $0.05692670 | $0.10248200 | $0.05692670 | $0.10248200 | 0 |
| Local folder · Rule only | 1/8 | 16 | 8 | 90,810 | $0.05939520 | $0.10012200 | $0.05939520 | $0.10012200 | 0 |
| Local folder · Selection | 1/8 | 16 | 8 | 85,790 | $0.05437520 | $0.09510200 | $0.05437520 | $0.09510200 | 0 |
| Project root · Baseline | 2/8 | 16 | 9 | 88,892 | $0.05608220 | $0.09644900 | $0.02804110 | $0.04822450 | 0 |
| Project root · Rule only | 2/8 | 18 | 12 | 103,940 | $0.06176450 | $0.11395100 | $0.03088225 | $0.05697550 | 0 |
| Project root · Selection | 4/8 | 18 | 12 | 93,800 | $0.05092250 | $0.10310900 | $0.01273063 | $0.02577725 | 0 |
| Other folder · Baseline | 3/8 | 17 | 10 | 96,837 | $0.06061830 | $0.10690800 | $0.02020610 | $0.03563600 | 0 |
| Other folder · Rule only | 4/8 | 16 | 8 | 89,281 | $0.05525140 | $0.09549400 | $0.01381285 | $0.02387350 | 0 |
| Other folder · Selection | 2/8 | 22 | 14 | 102,523 | $0.05344240 | $0.10915600 | $0.02672120 | $0.05457800 | 0 |

</details>
