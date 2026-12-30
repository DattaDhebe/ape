# Results with current data attached

[Back to the study](README.md) · [448 attempts](../../../docs/fields/refresh.csv) · [Compare the agents](https://dattadhebe.github.io/ape/fields/#mixed-tasks)

Each pair shows agent alone → guarded lookup plus the same agent. Both ran the same 28 requests twice in each scenario. No second attempts. Eventual success equals first-pass success. A gain is a failure that became a pass. A loss is the reverse.

Dollar amounts estimate provider-equivalent costs for local Qwen3 4B Instruct. Positive savings mean lower cost. A dash means unknown usage or an undefined ratio. The two read rates are $0.10 and $1 per million tokens. The stricter decision uses both rounds and both rates. See the [decision rule](plan.json) and [scoring code](score.mjs).

## Codex · Original files

| Workload | Passes | Each | Gained / lost | Tokens | Token savings | Decision |
|---|---:|---:|---:|---:|---:|---|
| all | 17 → 32 | 56 | 16 / 1 | 306,079 → 218,295 | 28.68% | below |
| extraction | 5 → 21 | 32 | 16 / 0 | 175,545 → 87,746 | 50.02% | stretch |
| code | 0 → 0 | 8 | 0 / 0 | 43,780 → 43,774 | 0.01% | inconclusive |
| classification | 6 → 6 | 8 | 0 / 0 | 43,302 → 43,302 | 0.00% | below |
| writing | 6 → 5 | 8 | 0 / 1 | 43,452 → 43,473 | -0.05% | below |

### Cost per success and variation

| Workload | Round | Passes | Each | 10% reads | Saved | Full reads | Saved |
|---|---|---:|---:|---:|---:|---:|---:|
| all | all | 17 → 32 | 56 | $0.003193 → $0.001284 | 59.77% | $0.018290 → $0.006928 | 62.12% |
| all | 1 | 8 → 16 | 28 | $0.003386 → $0.001283 | 62.10% | $0.019427 → $0.006927 | 64.34% |
| all | 2 | 9 → 16 | 28 | $0.003021 → $0.001285 | 57.45% | $0.017279 → $0.006929 | 59.90% |
| extraction | all | 5 → 21 | 32 | $0.007137 → $0.000843 | 88.19% | $0.035654 → $0.004238 | 88.12% |
| extraction | 1 | 2 → 11 | 16 | $0.008926 → $0.000584 | 93.46% | $0.044573 → $0.004040 | 90.94% |
| extraction | 2 | 3 → 10 | 16 | $0.005944 → $0.001128 | 81.03% | $0.029709 → $0.004455 | 85.01% |
| code | all | 0 → 0 | 8 | — → — | — | — → — | — |
| code | 1 | 0 → 0 | 4 | — → — | — | — → — | — |
| code | 2 | 0 → 0 | 4 | — → — | — | — → — | — |
| classification | all | 6 → 6 | 8 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| classification | 1 | 3 → 3 | 4 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| classification | 2 | 3 → 3 | 4 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| writing | all | 6 → 5 | 8 | $0.001045 → $0.001271 | -21.61% | $0.007382 → $0.008875 | -20.23% |
| writing | 1 | 3 → 2 | 4 | $0.001037 → $0.001593 | -53.67% | $0.007374 → $0.011099 | -50.52% |
| writing | 2 | 3 → 3 | 4 | $0.001053 → $0.001055 | -0.25% | $0.007390 → $0.007393 | -0.04% |

### Where the tokens went

| Sample | Setup | New input | Cache reads | Writes | Output | Spend at 10% | Spend at full |
|---|---|---:|---:|---:|---:|---:|---:|
| all | baseline | 19,288 | 285,174 | 0 | 1,617 | $0.054273 | $0.310930 |
| all | local | 16,480 | 200,678 | 0 | 1,137 | $0.041096 | $0.221706 |
| direct | baseline | 8,089 | 79,215 | 0 | 457 | $0.017839 | $0.089132 |
| direct | local | 0 | 0 | 0 | 0 | $0.000000 | $0.000000 |
| fallback | baseline | 11,199 | 205,959 | 0 | 1,160 | $0.036435 | $0.221798 |
| fallback | local | 16,480 | 200,678 | 0 | 1,137 | $0.041096 | $0.221706 |

### Direct answers and fallbacks

Each sample uses the same tasks on both sides. A direct answer skips a model call. A fallback sends the original request with the same attachment. The second ID has new data only in the edited scenario.

| Sample | Passes | Each | Cost per success at 10% | Saved | Cost per success at full | Saved |
|---|---:|---:|---:|---:|---:|---:|
| direct | 1 → 16 | 16 | $0.017839 → $0.000000 | 100.00% | $0.089132 → $0.000000 | 100.00% |
| fallback | 16 → 16 | 40 | $0.002277 → $0.002568 | -12.79% | $0.013862 → $0.013857 | 0.04% |
| Lookup fallback | 4 → 5 | 16 | $0.004462 → $0.003539 | 20.68% | $0.022285 → $0.017798 | 20.14% |
| Second ID | 1 → 8 | 8 | $0.006545 → $0.000000 | 100.00% | $0.044568 → $0.000000 | 100.00% |

**Fallback spend change** · −$0.0000920 at full price, plus +$0.0047529 from the difference in cache discounts, gives +$0.0046609 at 10% reads. Positive amounts cost more. This separates the price effect of cache hits from other charges. The first model call can move to a different task when a lookup skips inference.

### Languages and failures

| Language | Workload | Passes | Each | Gained / lost | Tokens | Saved at 10% | Saved at full |
|---|---|---:|---:|---:|---:|---:|---:|
| en | all | 6 → 11 | 14 | 5 / 0 | 76,304 → 54,375 | 56.74% | 61.13% |
| es | all | 7 → 10 | 14 | 3 / 0 | 76,529 → 54,597 | 49.96% | 49.99% |
| fr | all | 2 → 6 | 14 | 4 / 0 | 76,519 → 54,571 | 77.04% | 76.31% |
| ja | all | 2 → 5 | 14 | 4 / 1 | 76,727 → 54,752 | 68.00% | 71.42% |
| en | extraction | 2 → 7 | 8 | 5 / 0 | 43,836 → 21,906 | 91.95% | 85.75% |
| es | extraction | 3 → 6 | 8 | 3 / 0 | 43,901 → 21,972 | 74.39% | 74.91% |
| fr | extraction | 0 → 4 | 8 | 4 / 0 | 43,819 → 21,864 | — | — |
| ja | extraction | 0 → 4 | 8 | 4 / 0 | 43,989 → 22,004 | — | — |
| en | code | 0 → 0 | 2 | 0 / 0 | 10,872 → 10,872 | — | — |
| es | code | 0 → 0 | 2 | 0 / 0 | 10,968 → 10,962 | — | — |
| fr | code | 0 → 0 | 2 | 0 / 0 | 10,970 → 10,970 | — | — |
| ja | code | 0 → 0 | 2 | 0 / 0 | 10,970 → 10,970 | — | — |
| en | classification | 2 → 2 | 2 | 0 / 0 | 10,790 → 10,790 | 0.00% | 0.00% |
| es | classification | 2 → 2 | 2 | 0 / 0 | 10,820 → 10,820 | 0.00% | 0.00% |
| fr | classification | 2 → 2 | 2 | 0 / 0 | 10,864 → 10,864 | 0.00% | 0.00% |
| ja | classification | 0 → 0 | 2 | 0 / 0 | 10,828 → 10,828 | — | — |
| en | writing | 2 → 2 | 2 | 0 / 0 | 10,806 → 10,807 | -0.27% | -0.04% |
| es | writing | 2 → 2 | 2 | 0 / 0 | 10,840 → 10,843 | -0.79% | -0.11% |
| fr | writing | 0 → 0 | 2 | 0 / 0 | 10,866 → 10,873 | — | — |
| ja | writing | 2 → 1 | 2 | 0 / 1 | 10,940 → 10,950 | -104.65% | -100.71% |

**Agent alone** · value 13, format 17, fenced 3, tests 2, rubric 2, label 2. 0 unmatched, 0 with unknown usage.

**With lookup** · format 10, tests 2, value 7, rubric 3, label 2. 0 unmatched, 0 with unknown usage.

## Codex · Edited files

| Workload | Passes | Each | Gained / lost | Tokens | Token savings | Decision |
|---|---:|---:|---:|---:|---:|---|
| all | 19 → 26 | 56 | 9 / 2 | 306,094 → 262,165 | 14.35% | below |
| extraction | 6 → 13 | 32 | 8 / 1 | 175,531 → 131,591 | 25.03% | target |
| code | 0 → 0 | 8 | 0 / 0 | 43,788 → 43,792 | -0.01% | inconclusive |
| classification | 6 → 6 | 8 | 0 / 0 | 43,302 → 43,302 | 0.00% | below |
| writing | 7 → 7 | 8 | 1 / 1 | 43,473 → 43,480 | -0.02% | below |

### Cost per success and variation

| Workload | Round | Passes | Each | 10% reads | Saved | Full reads | Saved |
|---|---|---:|---:|---:|---:|---:|---:|
| all | all | 19 → 26 | 56 | $0.002858 → $0.001830 | 35.99% | $0.016366 → $0.010239 | 37.44% |
| all | 1 | 8 → 14 | 28 | $0.003401 → $0.001695 | 50.16% | $0.019442 → $0.009503 | 51.12% |
| all | 2 | 11 → 12 | 28 | $0.002464 → $0.001987 | 19.35% | $0.014130 → $0.011097 | 21.47% |
| extraction | all | 6 → 13 | 32 | $0.005934 → $0.001851 | 68.80% | $0.029698 → $0.010260 | 65.45% |
| extraction | 1 | 2 → 7 | 16 | $0.008943 → $0.001375 | 84.62% | $0.044590 → $0.009523 | 78.64% |
| extraction | 2 | 4 → 6 | 16 | $0.004429 → $0.002407 | 45.66% | $0.022252 → $0.011121 | 50.03% |
| code | all | 0 → 0 | 8 | — → — | — | — → — | — |
| code | 1 | 0 → 0 | 4 | — → — | — | — → — | — |
| code | 2 | 0 → 0 | 4 | — → — | — | — → — | — |
| classification | all | 6 → 6 | 8 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| classification | 1 | 3 → 3 | 4 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| classification | 2 | 3 → 3 | 4 | $0.000896 → $0.000896 | 0.00% | $0.007233 → $0.007233 | 0.00% |
| writing | all | 7 → 7 | 8 | $0.000908 → $0.000912 | -0.44% | $0.006339 → $0.006343 | -0.06% |
| writing | 1 | 3 → 4 | 4 | $0.001041 → $0.000794 | 23.75% | $0.007378 → $0.005547 | 24.82% |
| writing | 2 | 4 → 3 | 4 | $0.000808 → $0.001069 | -32.34% | $0.005561 → $0.007406 | -33.19% |

### Where the tokens went

| Sample | Setup | New input | Cache reads | Writes | Output | Spend at 10% | Spend at full |
|---|---|---:|---:|---:|---:|---:|---:|
| all | baseline | 19,297 | 285,174 | 0 | 1,623 | $0.054306 | $0.310963 |
| all | local | 17,893 | 242,926 | 0 | 1,346 | $0.047570 | $0.266203 |
| direct | baseline | 6,685 | 36,967 | 0 | 249 | $0.011378 | $0.044648 |
| direct | local | 0 | 0 | 0 | 0 | $0.000000 | $0.000000 |
| fallback | baseline | 12,612 | 248,207 | 0 | 1,374 | $0.042929 | $0.266315 |
| fallback | local | 17,893 | 242,926 | 0 | 1,346 | $0.047570 | $0.266203 |

### Direct answers and fallbacks

Each sample uses the same tasks on both sides. A direct answer skips a model call. A fallback sends the original request with the same attachment. The second ID has new data only in the edited scenario.

| Sample | Passes | Each | Cost per success at 10% | Saved | Cost per success at full | Saved |
|---|---:|---:|---:|---:|---:|---:|
| direct | 1 → 8 | 8 | $0.011378 → $0.000000 | 100.00% | $0.044648 → $0.000000 | 100.00% |
| fallback | 18 → 18 | 48 | $0.002385 → $0.002643 | -10.81% | $0.014795 → $0.014789 | 0.04% |
| Lookup fallback | 5 → 5 | 24 | $0.004845 → $0.004814 | 0.64% | $0.026708 → $0.026677 | 0.12% |
| Second ID | 0 → 0 | 8 | — → — | — | — → — | — |

**Fallback spend change** · −$0.0001120 at full price, plus +$0.0047529 from the difference in cache discounts, gives +$0.0046409 at 10% reads. Positive amounts cost more. This separates the price effect of cache hits from other charges. The first model call can move to a different task when a lookup skips inference.

### Languages and failures

| Language | Workload | Passes | Each | Gained / lost | Tokens | Saved at 10% | Saved at full |
|---|---|---:|---:|---:|---:|---:|---:|
| en | all | 7 → 9 | 14 | 3 / 1 | 76,284 → 65,332 | 30.07% | 33.36% |
| es | all | 7 → 8 | 14 | 1 / 0 | 76,549 → 65,549 | 25.94% | 25.14% |
| fr | all | 3 → 5 | 14 | 3 / 1 | 76,515 → 65,545 | 49.27% | 48.67% |
| ja | all | 2 → 4 | 14 | 2 / 0 | 76,746 → 65,739 | 55.22% | 57.18% |
| en | extraction | 3 → 5 | 8 | 3 / 1 | 43,815 → 32,863 | 74.35% | 55.00% |
| es | extraction | 3 → 4 | 8 | 1 / 0 | 43,921 → 32,938 | 43.91% | 43.77% |
| fr | extraction | 0 → 2 | 8 | 2 / 0 | 43,791 → 32,791 | — | — |
| ja | extraction | 0 → 2 | 8 | 2 / 0 | 44,004 → 32,999 | — | — |
| en | code | 0 → 0 | 2 | 0 / 0 | 10,872 → 10,872 | — | — |
| es | code | 0 → 0 | 2 | 0 / 0 | 10,968 → 10,962 | — | — |
| fr | code | 0 → 0 | 2 | 0 / 0 | 10,978 → 10,988 | — | — |
| ja | code | 0 → 0 | 2 | 0 / 0 | 10,970 → 10,970 | — | — |
| en | classification | 2 → 2 | 2 | 0 / 0 | 10,790 → 10,790 | 0.00% | 0.00% |
| es | classification | 2 → 2 | 2 | 0 / 0 | 10,820 → 10,820 | 0.00% | 0.00% |
| fr | classification | 2 → 2 | 2 | 0 / 0 | 10,864 → 10,864 | 0.00% | 0.00% |
| ja | classification | 0 → 0 | 2 | 0 / 0 | 10,828 → 10,828 | — | — |
| en | writing | 2 → 2 | 2 | 0 / 0 | 10,807 → 10,807 | 0.00% | 0.00% |
| es | writing | 2 → 2 | 2 | 0 / 0 | 10,840 → 10,829 | 2.88% | 0.40% |
| fr | writing | 1 → 1 | 2 | 1 / 1 | 10,882 → 10,902 | -4.97% | -0.72% |
| ja | writing | 2 → 2 | 2 | 0 / 0 | 10,944 → 10,942 | 0.46% | 0.07% |

**Agent alone** · value 15, format 16, tests 2, fenced 1, rubric 1, label 2. 0 unmatched, 0 with unknown usage.

**With lookup** · format 12, value 11, tests 2, fenced 2, label 2, rubric 1. 0 unmatched, 0 with unknown usage.

## Claude Code · Original files

| Workload | Passes | Each | Gained / lost | Tokens | Token savings | Decision |
|---|---:|---:|---:|---:|---:|---|
| all | 33 → 46 | 56 | 15 / 2 | 94,741 → 67,438 | 28.82% | below |
| extraction | 15 → 26 | 32 | 11 / 0 | 54,649 → 27,350 | 49.95% | target |
| code | 6 → 6 | 8 | 2 / 2 | 13,629 → 13,637 | -0.06% | below |
| classification | 6 → 6 | 8 | 0 / 0 | 13,154 → 13,154 | 0.00% | below |
| writing | 6 → 8 | 8 | 2 / 0 | 13,309 → 13,297 | 0.09% | below |

### Cost per success and variation

| Workload | Round | Passes | Each | 10% reads | Saved | Full reads | Saved |
|---|---|---:|---:|---:|---:|---:|---:|
| all | all | 33 → 46 | 56 | $0.002408 → $0.001516 | 37.05% | $0.002990 → $0.001532 | 48.76% |
| all | 1 | 16 → 23 | 28 | $0.002484 → $0.001516 | 38.98% | $0.003084 → $0.001532 | 50.32% |
| all | 2 | 17 → 23 | 28 | $0.002336 → $0.001515 | 35.12% | $0.002901 → $0.001532 | 47.19% |
| extraction | all | 15 → 26 | 32 | $0.002515 → $0.001076 | 57.21% | $0.003763 → $0.001088 | 71.10% |
| extraction | 1 | 6 → 13 | 16 | $0.003147 → $0.001076 | 65.80% | $0.004707 → $0.001088 | 76.88% |
| extraction | 2 | 9 → 13 | 16 | $0.002094 → $0.001077 | 48.59% | $0.003134 → $0.001087 | 65.32% |
| code | all | 6 → 6 | 8 | $0.002439 → $0.002448 | -0.36% | $0.002466 → $0.002471 | -0.22% |
| code | 1 | 4 → 3 | 4 | $0.001832 → $0.002448 | -33.64% | $0.001852 → $0.002468 | -33.26% |
| code | 2 | 2 → 3 | 4 | $0.003654 → $0.002448 | 33.00% | $0.003694 → $0.002475 | 33.01% |
| classification | all | 6 → 6 | 8 | $0.002182 → $0.002182 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| classification | 1 | 3 → 3 | 4 | $0.002182 → $0.002182 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| classification | 2 | 3 → 3 | 4 | $0.002183 → $0.002183 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| writing | all | 6 → 8 | 8 | $0.002333 → $0.001744 | 25.25% | $0.002360 → $0.001764 | 25.25% |
| writing | 1 | 3 → 4 | 4 | $0.002330 → $0.001746 | 25.07% | $0.002356 → $0.001765 | 25.08% |
| writing | 2 | 3 → 4 | 4 | $0.002337 → $0.001742 | 25.43% | $0.002363 → $0.001762 | 25.42% |

### Where the tokens went

| Sample | Setup | New input | Cache reads | Writes | Output | Spend at 10% | Spend at full |
|---|---|---:|---:|---:|---:|---:|---:|
| all | baseline | 72,104 | 21,332 | 0 | 1,305 | $0.079457 | $0.098656 |
| all | local | 65,598 | 830 | 0 | 1,010 | $0.069721 | $0.070468 |
| direct | baseline | 11,564 | 15,444 | 0 | 279 | $0.014224 | $0.028124 |
| direct | local | 0 | 0 | 0 | 0 | $0.000000 | $0.000000 |
| fallback | baseline | 60,540 | 5,888 | 0 | 1,026 | $0.065233 | $0.070532 |
| fallback | local | 65,598 | 830 | 0 | 1,010 | $0.069721 | $0.070468 |

### Direct answers and fallbacks

Each sample uses the same tasks on both sides. A direct answer skips a model call. A fallback sends the original request with the same attachment. The second ID has new data only in the edited scenario.

| Sample | Passes | Each | Cost per success at 10% | Saved | Cost per success at full | Saved |
|---|---:|---:|---:|---:|---:|---:|
| direct | 7 → 16 | 16 | $0.002032 → $0.000000 | 100.00% | $0.004018 → $0.000000 | 100.00% |
| fallback | 26 → 30 | 40 | $0.002509 → $0.002324 | 7.37% | $0.002713 → $0.002349 | 13.41% |
| Lookup fallback | 8 → 10 | 16 | $0.002938 → $0.002798 | 4.74% | $0.003541 → $0.002828 | 20.14% |
| Second ID | 3 → 8 | 8 | $0.001613 → $0.000000 | 100.00% | $0.004691 → $0.000000 | 100.00% |

**Fallback spend change** · −$0.0000640 at full price, plus +$0.0045522 from the difference in cache discounts, gives +$0.0044882 at 10% reads. Positive amounts cost more. This separates the price effect of cache hits from other charges. The first model call can move to a different task when a lookup skips inference.

### Languages and failures

| Language | Workload | Passes | Each | Gained / lost | Tokens | Saved at 10% | Saved at full |
|---|---|---:|---:|---:|---:|---:|---:|
| en | all | 13 → 12 | 14 | 1 / 2 | 23,462 → 16,668 | 4.63% | 22.54% |
| es | all | 11 → 14 | 14 | 3 / 0 | 23,679 → 16,826 | 31.32% | 44.12% |
| fr | all | 6 → 12 | 14 | 6 / 0 | 23,667 → 16,902 | 56.05% | 64.21% |
| ja | all | 3 → 8 | 14 | 5 / 0 | 23,933 → 17,042 | 67.13% | 73.19% |
| en | extraction | 7 → 8 | 8 | 1 / 0 | 13,603 → 6,802 | 35.08% | 56.29% |
| es | extraction | 5 → 8 | 8 | 3 / 0 | 13,689 → 6,836 | 54.02% | 68.93% |
| fr | extraction | 3 → 6 | 8 | 3 / 0 | 13,533 → 6,780 | 62.63% | 74.86% |
| ja | extraction | 0 → 4 | 8 | 4 / 0 | 13,824 → 6,932 | — | — |
| en | code | 2 → 0 | 2 | 0 / 2 | 3,328 → 3,336 | — | — |
| es | code | 2 → 2 | 2 | 0 / 0 | 3,424 → 3,424 | -0.02% | 0.00% |
| fr | code | 1 → 2 | 2 | 1 / 0 | 3,452 → 3,452 | 50.01% | 50.00% |
| ja | code | 1 → 2 | 2 | 1 / 0 | 3,425 → 3,425 | 49.99% | 50.00% |
| en | classification | 2 → 2 | 2 | 0 / 0 | 3,254 → 3,254 | 0.00% | 0.00% |
| es | classification | 2 → 2 | 2 | 0 / 0 | 3,280 → 3,280 | 0.00% | 0.00% |
| fr | classification | 2 → 2 | 2 | 0 / 0 | 3,328 → 3,328 | 0.00% | 0.00% |
| ja | classification | 0 → 0 | 2 | 0 / 0 | 3,292 → 3,292 | — | — |
| en | writing | 2 → 2 | 2 | 0 / 0 | 3,277 → 3,276 | 0.09% | 0.12% |
| es | writing | 2 → 2 | 2 | 0 / 0 | 3,286 → 3,286 | -0.03% | 0.00% |
| fr | writing | 0 → 2 | 2 | 2 / 0 | 3,354 → 3,342 | — | — |
| ja | writing | 2 → 2 | 2 | 0 / 0 | 3,392 → 3,393 | -0.11% | -0.11% |

**Agent alone** · value 15, fenced 2, rubric 2, label 2, tests 2. 0 unmatched, 0 with unknown usage.

**With lookup** · format 3, value 5, label 2. 0 unmatched, 0 with unknown usage.

## Claude Code · Edited files

| Workload | Passes | Each | Gained / lost | Tokens | Token savings | Decision |
|---|---:|---:|---:|---:|---:|---|
| all | 36 → 37 | 56 | 5 / 4 | 94,752 → 81,128 | 14.38% | below |
| extraction | 16 → 18 | 32 | 4 / 2 | 54,659 → 41,034 | 24.93% | below |
| code | 7 → 6 | 8 | 0 / 1 | 13,644 → 13,644 | 0.00% | below |
| classification | 6 → 6 | 8 | 0 / 0 | 13,154 → 13,154 | 0.00% | below |
| writing | 7 → 7 | 8 | 1 / 1 | 13,295 → 13,296 | -0.01% | below |

### Cost per success and variation

| Workload | Round | Passes | Each | 10% reads | Saved | Full reads | Saved |
|---|---|---:|---:|---:|---:|---:|---:|
| all | all | 36 → 37 | 56 | $0.002208 → $0.002020 | 8.52% | $0.002741 → $0.002289 | 16.49% |
| all | 1 | 20 → 18 | 28 | $0.001983 → $0.002075 | -4.65% | $0.002463 → $0.002352 | 4.51% |
| all | 2 | 16 → 19 | 28 | $0.002488 → $0.001967 | 20.96% | $0.003088 → $0.002229 | 27.82% |
| extraction | all | 16 → 18 | 32 | $0.002359 → $0.001831 | 22.36% | $0.003529 → $0.002360 | 33.13% |
| extraction | 1 | 10 → 9 | 16 | $0.001883 → $0.001831 | 2.76% | $0.002820 → $0.002361 | 16.27% |
| extraction | 2 | 6 → 9 | 16 | $0.003151 → $0.001831 | 41.88% | $0.004711 → $0.002359 | 49.94% |
| code | all | 7 → 6 | 8 | $0.002100 → $0.002453 | -16.83% | $0.002122 → $0.002476 | -16.67% |
| code | 1 | 3 → 3 | 4 | $0.002443 → $0.002450 | -0.28% | $0.002469 → $0.002469 | 0.00% |
| code | 2 | 4 → 3 | 4 | $0.001842 → $0.002456 | -33.33% | $0.001862 → $0.002483 | -33.33% |
| classification | all | 6 → 6 | 8 | $0.002182 → $0.002182 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| classification | 1 | 3 → 3 | 4 | $0.002182 → $0.002182 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| classification | 2 | 3 → 3 | 4 | $0.002183 → $0.002183 | 0.00% | $0.002208 → $0.002208 | 0.00% |
| writing | all | 7 → 7 | 8 | $0.001992 → $0.001993 | -0.03% | $0.002015 → $0.002015 | -0.03% |
| writing | 1 | 4 → 3 | 4 | $0.001738 → $0.002326 | -33.79% | $0.001758 → $0.002352 | -33.79% |
| writing | 2 | 3 → 4 | 4 | $0.002330 → $0.001742 | 25.21% | $0.002356 → $0.001762 | 25.21% |

### Where the tokens went

| Sample | Setup | New input | Cache reads | Writes | Output | Spend at 10% | Spend at full |
|---|---|---:|---:|---:|---:|---:|---:|
| all | baseline | 72,113 | 21,332 | 0 | 1,307 | $0.079474 | $0.098673 |
| all | local | 68,868 | 11,073 | 0 | 1,187 | $0.074723 | $0.084689 |
| direct | baseline | 8,318 | 5,186 | 0 | 137 | $0.009385 | $0.014052 |
| direct | local | 0 | 0 | 0 | 0 | $0.000000 | $0.000000 |
| fallback | baseline | 63,795 | 16,146 | 0 | 1,170 | $0.070090 | $0.084621 |
| fallback | local | 68,868 | 11,073 | 0 | 1,187 | $0.074723 | $0.084689 |

### Direct answers and fallbacks

Each sample uses the same tasks on both sides. A direct answer skips a model call. A fallback sends the original request with the same attachment. The second ID has new data only in the edited scenario.

| Sample | Passes | Each | Cost per success at 10% | Saved | Cost per success at full | Saved |
|---|---:|---:|---:|---:|---:|---:|
| direct | 4 → 8 | 8 | $0.002346 → $0.000000 | 100.00% | $0.003513 → $0.000000 | 100.00% |
| fallback | 32 → 29 | 48 | $0.002190 → $0.002577 | -17.64% | $0.002644 → $0.002920 | -10.43% |
| Lookup fallback | 12 → 10 | 24 | $0.002363 → $0.003296 | -39.51% | $0.003534 → $0.004248 | -20.18% |
| Second ID | 3 → 3 | 8 | $0.001623 → $0.003138 | -93.33% | $0.004701 → $0.004701 | 0.00% |

**Fallback spend change** · +$0.0000680 at full price, plus +$0.0045657 from the difference in cache discounts, gives +$0.0046337 at 10% reads. Positive amounts cost more. This separates the price effect of cache hits from other charges. The first model call can move to a different task when a lookup skips inference.

### Languages and failures

| Language | Workload | Passes | Each | Gained / lost | Tokens | Saved at 10% | Saved at full |
|---|---|---:|---:|---:|---:|---:|---:|
| en | all | 14 → 13 | 14 | 0 / 1 | 23,468 → 20,087 | -1.61% | 7.36% |
| es | all | 11 → 12 | 14 | 1 / 0 | 23,679 → 20,256 | 14.03% | 21.51% |
| fr | all | 7 → 6 | 14 | 2 / 3 | 23,662 → 20,293 | -9.95% | -0.32% |
| ja | all | 4 → 6 | 14 | 2 / 0 | 23,943 → 20,492 | 37.52% | 42.88% |
| en | extraction | 8 → 7 | 8 | 0 / 1 | 13,599 → 10,212 | -0.05% | 13.92% |
| es | extraction | 5 → 6 | 8 | 1 / 0 | 13,689 → 10,266 | 27.54% | 37.54% |
| fr | extraction | 3 → 3 | 8 | 1 / 1 | 13,542 → 10,173 | 12.21% | 24.60% |
| ja | extraction | 0 → 2 | 8 | 2 / 0 | 13,829 → 10,383 | — | — |
| en | code | 2 → 2 | 2 | 0 / 0 | 3,338 → 3,343 | -1.08% | -0.54% |
| es | code | 2 → 2 | 2 | 0 / 0 | 3,424 → 3,424 | -0.02% | 0.00% |
| fr | code | 1 → 0 | 2 | 0 / 1 | 3,452 → 3,452 | — | — |
| ja | code | 2 → 2 | 2 | 0 / 0 | 3,430 → 3,425 | 0.53% | 0.55% |
| en | classification | 2 → 2 | 2 | 0 / 0 | 3,254 → 3,254 | 0.00% | 0.00% |
| es | classification | 2 → 2 | 2 | 0 / 0 | 3,280 → 3,280 | 0.00% | 0.00% |
| fr | classification | 2 → 2 | 2 | 0 / 0 | 3,328 → 3,328 | 0.00% | 0.00% |
| ja | classification | 0 → 0 | 2 | 0 / 0 | 3,292 → 3,292 | — | — |
| en | writing | 2 → 2 | 2 | 0 / 0 | 3,277 → 3,278 | -0.12% | -0.12% |
| es | writing | 2 → 2 | 2 | 0 / 0 | 3,286 → 3,286 | 0.00% | 0.00% |
| fr | writing | 1 → 1 | 2 | 1 / 1 | 3,340 → 3,340 | 0.00% | 0.00% |
| ja | writing | 2 → 2 | 2 | 0 / 0 | 3,392 → 3,392 | 0.00% | 0.00% |

**Agent alone** · value 13, tests 1, label 2, format 1, rubric 1, fenced 2. 0 unmatched, 0 with unknown usage.

**With lookup** · value 12, tests 2, rubric 1, label 2, format 1, fenced 1. 0 unmatched, 0 with unknown usage.
