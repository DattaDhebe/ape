# Reusing approved replies on a deliberately repetitive workload

[How to reproduce this study](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/repeat/) · [Anonymous measurements](evidence.json)

Each setup received the same 12 distinct requests and 8 duplicates in each of two rounds. Reuse simulated keeping every eligible answer before grading. This includes incorrect replies. The original generation counts in the mix and in first occurrences. The duplicate subset alone omits that cost.

All rates are estimates in USD. Ollama issued no bill. Discounted prices per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full prices charge $1 for all input. Setup over 200 uses and tool fees add $0. Hardware, power, approval and grading time are excluded.

Passes are correct deliveries on the first attempt. Eventual passes are identical because there were no retries. Cost per pass includes failed attempts. A dash means unknown cost or an undefined ratio. Savings use unrounded costs per pass. Negative savings mean an increase. Gains and losses count paired requests where only the second or first setup passed.

## Codex

### Calls and accuracy for both rounds

| Setup | First passes | Duplicate passes | All passes | Calls | Unknown | Replays | Wrong replays | Spend, discounted | Per pass | Spend, full | Per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| original | 10/24 | 8/16 | 18/40 | 40 | 0 | 0 | 0 | $0.1029190 | $0.0057177 | $0.2282620 | $0.0126812 |
| installed | 8/24 | 7/16 | 15/40 | 40 | 0 | 0 | 0 | $0.1058973 | $0.0070598 | $0.2312430 | $0.0154162 |
| stable | 8/24 | 7/16 | 15/40 | 40 | 0 | 0 | 0 | $0.0482577 | $0.0032172 | $0.2316210 | $0.0154414 |
| reuse | 8/24 | 7/16 | 15/40 | 24 | 0 | 16 | 9 | $0.0327963 | $0.0021864 | $0.1389540 | $0.0092636 |

### Which change mattered?

Original used the existing project rule. Installed added APE. Stable also held the path of each fresh client home fixed. Reuse added saved replies to Stable.

| Comparison | Requests | Passes | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- | --- |
| original → reuse | all | 18/40 → 15/40 | 0 | 3 | 61.8% | 27.0% |
| original → reuse | first | 10/24 → 8/24 | 0 | 2 | 37.1% | -26.1% |
| installed → reuse | all | 15/40 → 15/40 | 0 | 0 | 69.0% | 39.9% |
| installed → reuse | first | 8/24 → 8/24 | 0 | 0 | 50.1% | -0.5% |
| installed → stable | all | 15/40 → 15/40 | 0 | 0 | 54.4% | -0.2% |
| installed → stable | first | 8/24 → 8/24 | 0 | 0 | 51.0% | -0.1% |
| stable → reuse | all | 15/40 → 15/40 | 0 | 0 | 32.0% | 40.0% |
| stable → reuse | first | 8/24 → 8/24 | 0 | 0 | -1.8% | -0.4% |

### Original to Reuse by workload

Each column checks both prices, each round and the combined result. Both columns must clear the threshold with no lost matched pass for each workload. Opposite savings directions across rounds, zero passes or missing costs make a comparison inconclusive.

| Workload | All requests | First occurrences |
| --- | --- | --- |
| all | lost pass, below 30% | lost pass, below 30% |
| code | ≥30% | below 30%, opposite signs |
| extraction | lost pass, below 30%, opposite signs | lost pass, below 30% |
| classification | ≥30% | below 30% |
| writing | zero passes | zero passes |

| Workload | Round | Subset | Passes | Gained | Lost | Replayed | Wrong replays | Discounted per pass | Savings | Full per pass | Savings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | both | all | 18/40 → 15/40 | 0 | 3 | 16 | 9 | $0.0057177 → $0.0021864 | 61.8% | $0.0126812 → $0.0092636 | 27.0% |
| all | both | first | 10/24 → 8/24 | 0 | 2 | 0 | 0 | $0.0065131 → $0.0040995 | 37.1% | $0.0137698 → $0.0173692 | -26.1% |
| all | both | duplicates | 8/16 → 7/16 | 0 | 1 | 16 | 9 | $0.0047235 → $0.0000000 | 100.0% | $0.0113205 → $0.0000000 | 100.0% |
| all | 1 | all | 9/20 → 7/20 | 0 | 2 | 8 | 5 | $0.0057169 → $0.0023487 | 58.9% | $0.0126804 → $0.0099321 | 21.7% |
| all | 1 | first | 5/12 → 4/12 | 0 | 1 | 0 | 0 | $0.0066791 → $0.0041103 | 38.5% | $0.0139358 → $0.0173813 | -24.7% |
| all | 1 | duplicates | 4/8 → 3/8 | 0 | 1 | 8 | 5 | $0.0045143 → $0.0000000 | 100.0% | $0.0111112 → $0.0000000 | 100.0% |
| all | 2 | all | 9/20 → 8/20 | 0 | 1 | 8 | 4 | $0.0057185 → $0.0020444 | 64.2% | $0.0126820 → $0.0086786 | 31.6% |
| all | 2 | first | 5/12 → 4/12 | 0 | 1 | 0 | 0 | $0.0063471 → $0.0040888 | 35.6% | $0.0136038 → $0.0173573 | -27.6% |
| all | 2 | duplicates | 4/8 → 4/8 | 0 | 0 | 8 | 4 | $0.0049327 → $0.0000000 | 100.0% | $0.0115298 → $0.0000000 | 100.0% |
| code | both | all | 4/10 → 4/10 | 0 | 0 | 4 | 2 | $0.0084089 → $0.0036967 | 56.0% | $0.0158305 → $0.0097283 | 38.5% |
| code | both | first | 2/6 → 2/6 | 0 | 0 | 0 | 0 | $0.0110762 → $0.0073933 | 33.3% | $0.0193225 → $0.0194565 | -0.7% |
| code | both | duplicates | 2/4 → 2/4 | 0 | 0 | 4 | 2 | $0.0057415 → $0.0000000 | 100.0% | $0.0123385 → $0.0000000 | 100.0% |
| code | 1 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0093230 → $0.0049282 | 47.1% | $0.0159200 → $0.0097540 | 38.7% |
| code | 1 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0135540 → $0.0098564 | 27.3% | $0.0201510 → $0.0195080 | 3.2% |
| code | 1 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0050920 → $0.0000000 | 100.0% | $0.0116890 → $0.0000000 | 100.0% |
| code | 2 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0074947 → $0.0024652 | 67.1% | $0.0157410 → $0.0097025 | 38.4% |
| code | 2 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0085985 → $0.0049303 | 42.7% | $0.0184940 → $0.0194050 | -4.9% |
| code | 2 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0063910 → $0.0000000 | 100.0% | $0.0129880 → $0.0000000 | 100.0% |
| extraction | both | all | 10/10 → 7/10 | 0 | 3 | 4 | 1 | $0.0022353 → $0.0007076 | 68.3% | $0.0055338 → $0.0048436 | 12.5% |
| extraction | both | first | 6/6 → 4/6 | 0 | 2 | 0 | 0 | $0.0022340 → $0.0012382 | 44.6% | $0.0055325 → $0.0084762 | -53.2% |
| extraction | both | duplicates | 4/4 → 3/4 | 0 | 1 | 4 | 1 | $0.0022373 → $0.0000000 | 100.0% | $0.0055357 → $0.0000000 | 100.0% |
| extraction | 1 | all | 5/5 → 3/5 | 0 | 2 | 2 | 1 | $0.0022377 → $0.0008262 | 63.1% | $0.0055362 → $0.0056520 | -2.1% |
| extraction | 1 | first | 3/3 → 2/3 | 0 | 1 | 0 | 0 | $0.0022338 → $0.0012393 | 44.5% | $0.0055323 → $0.0084780 | -53.2% |
| extraction | 1 | duplicates | 2/2 → 1/2 | 0 | 1 | 2 | 1 | $0.0022435 → $0.0000000 | 100.0% | $0.0055420 → $0.0000000 | 100.0% |
| extraction | 2 | all | 5/5 → 4/5 | 0 | 1 | 2 | 0 | $0.0022329 → $0.0006186 | 72.3% | $0.0055314 → $0.0042372 | 23.4% |
| extraction | 2 | first | 3/3 → 2/3 | 0 | 1 | 0 | 0 | $0.0022342 → $0.0012372 | 44.6% | $0.0055327 → $0.0084745 | -53.2% |
| extraction | 2 | duplicates | 2/2 → 2/2 | 0 | 0 | 2 | 0 | $0.0022310 → $0.0000000 | 100.0% | $0.0055295 → $0.0000000 | 100.0% |
| classification | both | all | 4/10 → 4/10 | 0 | 0 | 4 | 2 | $0.0055033 → $0.0009787 | 82.2% | $0.0137495 → $0.0082168 | 40.2% |
| classification | both | first | 2/6 → 2/6 | 0 | 0 | 0 | 0 | $0.0066315 → $0.0019574 | 70.5% | $0.0165270 → $0.0164335 | 0.6% |
| classification | both | duplicates | 2/4 → 2/4 | 0 | 0 | 4 | 2 | $0.0043750 → $0.0000000 | 100.0% | $0.0109720 → $0.0000000 | 100.0% |
| classification | 1 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0054113 → $0.0009788 | 81.9% | $0.0136575 → $0.0082175 | 39.8% |
| classification | 1 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0066405 → $0.0019576 | 70.5% | $0.0165360 → $0.0164350 | 0.6% |
| classification | 1 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0041820 → $0.0000000 | 100.0% | $0.0107790 → $0.0000000 | 100.0% |
| classification | 2 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0055953 → $0.0009786 | 82.5% | $0.0138415 → $0.0082160 | 40.6% |
| classification | 2 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0066225 → $0.0019573 | 70.4% | $0.0165180 → $0.0164320 | 0.5% |
| classification | 2 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0045680 → $0.0000000 | 100.0% | $0.0111650 → $0.0000000 | 100.0% |
| writing | both | all | 0/10 → 0/10 | 0 | 0 | 4 | 4 | — → — | — | — → — | — |
| writing | both | first | 0/6 → 0/6 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | both | duplicates | 0/4 → 0/4 | 0 | 0 | 4 | 4 | — → — | — | — → — | — |
| writing | 1 | all | 0/5 → 0/5 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 1 | first | 0/3 → 0/3 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | 1 | duplicates | 0/2 → 0/2 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 2 | all | 0/5 → 0/5 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 2 | first | 0/3 → 0/3 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | 2 | duplicates | 0/2 → 0/2 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |

### Metered tokens by round

| Setup | Round | Passes | Calls | Unknown | Fresh | Reads | Writes | Output | Discounted spend | Full spend |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| original | 1 | 9/20 | 20 | 0 | 38133 | 69635 | 0 | 1589 | $0.0514525 | $0.1141240 |
| original | 2 | 9/20 | 20 | 0 | 38215 | 69635 | 0 | 1572 | $0.0514665 | $0.1141380 |
| installed | 1 | 7/20 | 20 | 0 | 39811 | 69635 | 0 | 1373 | $0.0522665 | $0.1149380 |
| installed | 2 | 8/20 | 20 | 0 | 39887 | 69638 | 0 | 1695 | $0.0536308 | $0.1163050 |
| stable | 1 | 7/20 | 20 | 0 | 7610 | 101878 | 0 | 1442 | $0.0235658 | $0.1152560 |
| stable | 2 | 8/20 | 20 | 0 | 7686 | 101859 | 0 | 1705 | $0.0246919 | $0.1163650 |
| reuse | 1 | 7/20 | 12 | 0 | 6739 | 58982 | 0 | 951 | $0.0164412 | $0.0695250 |
| reuse | 2 | 8/20 | 12 | 0 | 6738 | 58971 | 0 | 930 | $0.0163551 | $0.0694290 |

## Claude Code

### Calls and accuracy for both rounds

| Setup | First passes | Duplicate passes | All passes | Calls | Unknown | Replays | Wrong replays | Spend, discounted | Per pass | Spend, full | Per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| original | 11/24 | 7/16 | 18/40 | 40 | 0 | 0 | 0 | $0.0504820 | $0.0028046 | $0.0739540 | $0.0041086 |
| installed | 11/24 | 9/16 | 20/40 | 40 | 0 | 0 | 0 | $0.0522484 | $0.0026124 | $0.0769300 | $0.0038465 |
| stable | 12/24 | 9/16 | 21/40 | 40 | 0 | 0 | 0 | $0.0538644 | $0.0025650 | $0.0785460 | $0.0037403 |
| reuse | 12/24 | 9/16 | 21/40 | 24 | 0 | 16 | 7 | $0.0470048 | $0.0022383 | $0.0474260 | $0.0022584 |

### Which change mattered?

Original used the existing project rule. Installed added APE. Stable also held the path of each fresh client home fixed. Reuse added saved replies to Stable.

| Comparison | Requests | Passes | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- | --- |
| original → reuse | all | 18/40 → 21/40 | 3 | 0 | 20.2% | 45.0% |
| original → reuse | first | 11/24 → 12/24 | 1 | 0 | 2.2% | 2.2% |
| installed → reuse | all | 20/40 → 21/40 | 1 | 0 | 14.3% | 41.3% |
| installed → reuse | first | 11/24 → 12/24 | 1 | 0 | 6.1% | 6.1% |
| installed → stable | all | 20/40 → 21/40 | 1 | 0 | 1.8% | 2.8% |
| installed → stable | first | 11/24 → 12/24 | 1 | 0 | 9.5% | 9.4% |
| stable → reuse | all | 21/40 → 21/40 | 0 | 0 | 12.7% | 39.6% |
| stable → reuse | first | 12/24 → 12/24 | 0 | 0 | -3.7% | -3.7% |

### Original to Reuse by workload

Each column checks both prices, each round and the combined result. Both columns must clear the threshold with no lost matched pass for each workload. Opposite savings directions across rounds, zero passes or missing costs make a comparison inconclusive.

| Workload | All requests | First occurrences |
| --- | --- | --- |
| all | below 30% | below 30%, opposite signs |
| code | ≥30% | below 30%, opposite signs |
| extraction | below 30% | below 30% |
| classification | below 30%, opposite signs | below 30% |
| writing | zero passes | zero passes |

| Workload | Round | Subset | Passes | Gained | Lost | Replayed | Wrong replays | Discounted per pass | Savings | Full per pass | Savings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | both | all | 18/40 → 21/40 | 3 | 0 | 16 | 7 | $0.0028046 → $0.0022383 | 20.2% | $0.0041086 → $0.0022584 | 45.0% |
| all | both | first | 11/24 → 12/24 | 1 | 0 | 0 | 0 | $0.0040033 → $0.0039171 | 2.2% | $0.0040416 → $0.0039522 | 2.2% |
| all | both | duplicates | 7/16 → 9/16 | 2 | 0 | 16 | 7 | $0.0009207 → $0.0000000 | 100.0% | $0.0042137 → $0.0000000 | 100.0% |
| all | 1 | all | 9/20 → 11/20 | 2 | 0 | 8 | 3 | $0.0027487 → $0.0021431 | 22.0% | $0.0040480 → $0.0021623 | 46.6% |
| all | 1 | first | 5/12 → 6/12 | 1 | 0 | 0 | 0 | $0.0044725 → $0.0039291 | 12.2% | $0.0045146 → $0.0039642 | 12.2% |
| all | 1 | duplicates | 4/8 → 5/8 | 1 | 0 | 8 | 3 | $0.0005940 → $0.0000000 | 100.0% | $0.0034647 → $0.0000000 | 100.0% |
| all | 2 | all | 9/20 → 10/20 | 1 | 0 | 8 | 4 | $0.0028604 → $0.0023430 | 18.1% | $0.0041691 → $0.0023641 | 43.3% |
| all | 2 | first | 6/12 → 6/12 | 0 | 0 | 0 | 0 | $0.0036124 → $0.0039051 | -8.1% | $0.0036475 → $0.0039402 | -8.0% |
| all | 2 | duplicates | 3/8 → 4/8 | 1 | 0 | 8 | 4 | $0.0013564 → $0.0000000 | 100.0% | $0.0052123 → $0.0000000 | 100.0% |
| code | both | all | 4/10 → 7/10 | 3 | 0 | 4 | 1 | $0.0038938 → $0.0019462 | 50.0% | $0.0053745 → $0.0019597 | 63.5% |
| code | both | first | 3/6 → 4/6 | 1 | 0 | 0 | 0 | $0.0043038 → $0.0034059 | 20.9% | $0.0043353 → $0.0034295 | 20.9% |
| code | both | duplicates | 1/4 → 3/4 | 2 | 0 | 4 | 1 | $0.0026636 → $0.0000000 | 100.0% | $0.0084920 → $0.0000000 | 100.0% |
| code | 1 | all | 2/5 → 4/5 | 2 | 0 | 2 | 0 | $0.0037432 → $0.0017086 | 54.4% | $0.0052120 → $0.0017180 | 67.0% |
| code | 1 | first | 1/3 → 2/3 | 1 | 0 | 0 | 0 | $0.0065862 → $0.0034171 | 48.1% | $0.0066240 → $0.0034360 | 48.1% |
| code | 1 | duplicates | 1/2 → 2/2 | 1 | 0 | 2 | 0 | $0.0009002 → $0.0000000 | 100.0% | $0.0038000 → $0.0000000 | 100.0% |
| code | 2 | all | 2/5 → 3/5 | 1 | 0 | 2 | 1 | $0.0040444 → $0.0022631 | 44.0% | $0.0055370 → $0.0022820 | 58.8% |
| code | 2 | first | 2/3 → 2/3 | 0 | 0 | 0 | 0 | $0.0031626 → $0.0033946 | -7.3% | $0.0031910 → $0.0034230 | -7.3% |
| code | 2 | duplicates | 0/2 → 1/2 | 1 | 0 | 2 | 1 | — → $0.0000000 | — | — → $0.0000000 | — |
| extraction | both | all | 10/10 → 10/10 | 0 | 0 | 4 | 0 | $0.0011490 → $0.0010859 | 5.5% | $0.0017462 → $0.0010974 | 37.2% |
| extraction | both | first | 6/6 → 6/6 | 0 | 0 | 0 | 0 | $0.0017258 → $0.0018098 | -4.9% | $0.0017450 → $0.0018290 | -4.8% |
| extraction | both | duplicates | 4/4 → 4/4 | 0 | 0 | 4 | 0 | $0.0002837 → $0.0000000 | 100.0% | $0.0017480 → $0.0000000 | 100.0% |
| extraction | 1 | all | 5/5 → 5/5 | 0 | 0 | 2 | 0 | $0.0011531 → $0.0010855 | 5.9% | $0.0017478 → $0.0010968 | 37.2% |
| extraction | 1 | first | 3/3 → 3/3 | 0 | 0 | 0 | 0 | $0.0017251 → $0.0018091 | -4.9% | $0.0017440 → $0.0018280 | -4.8% |
| extraction | 1 | duplicates | 2/2 → 2/2 | 0 | 0 | 2 | 0 | $0.0002950 → $0.0000000 | 100.0% | $0.0017535 → $0.0000000 | 100.0% |
| extraction | 2 | all | 5/5 → 5/5 | 0 | 0 | 2 | 0 | $0.0011448 → $0.0010863 | 5.1% | $0.0017446 → $0.0010980 | 37.1% |
| extraction | 2 | first | 3/3 → 3/3 | 0 | 0 | 0 | 0 | $0.0017265 → $0.0018105 | -4.9% | $0.0017460 → $0.0018300 | -4.8% |
| extraction | 2 | duplicates | 2/2 → 2/2 | 0 | 0 | 2 | 0 | $0.0002723 → $0.0000000 | 100.0% | $0.0017425 → $0.0000000 | 100.0% |
| classification | both | all | 4/10 → 4/10 | 0 | 0 | 4 | 2 | $0.0030887 → $0.0030215 | 2.2% | $0.0045508 → $0.0030505 | 33.0% |
| classification | both | first | 2/6 → 2/6 | 0 | 0 | 0 | 0 | $0.0053970 → $0.0060430 | -12.0% | $0.0054550 → $0.0061010 | -11.8% |
| classification | both | duplicates | 2/4 → 2/4 | 0 | 0 | 4 | 2 | $0.0007805 → $0.0000000 | 100.0% | $0.0036465 → $0.0000000 | 100.0% |
| classification | 1 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0029845 → $0.0030387 | -1.8% | $0.0044430 → $0.0030680 | 30.9% |
| classification | 1 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0056255 → $0.0060775 | -8.0% | $0.0056840 → $0.0061360 | -8.0% |
| classification | 1 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0003436 → $0.0000000 | 100.0% | $0.0032020 → $0.0000000 | 100.0% |
| classification | 2 | all | 2/5 → 2/5 | 0 | 0 | 2 | 1 | $0.0031929 → $0.0030042 | 5.9% | $0.0046585 → $0.0030330 | 34.9% |
| classification | 2 | first | 1/3 → 1/3 | 0 | 0 | 0 | 0 | $0.0051684 → $0.0060084 | -16.3% | $0.0052260 → $0.0060660 | -16.1% |
| classification | 2 | duplicates | 1/2 → 1/2 | 0 | 0 | 2 | 1 | $0.0012173 → $0.0000000 | 100.0% | $0.0040910 → $0.0000000 | 100.0% |
| writing | both | all | 0/10 → 0/10 | 0 | 0 | 4 | 4 | — → — | — | — → — | — |
| writing | both | first | 0/6 → 0/6 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | both | duplicates | 0/4 → 0/4 | 0 | 0 | 4 | 4 | — → — | — | — → — | — |
| writing | 1 | all | 0/5 → 0/5 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 1 | first | 0/3 → 0/3 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | 1 | duplicates | 0/2 → 0/2 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 2 | all | 0/5 → 0/5 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |
| writing | 2 | first | 0/3 → 0/3 | 0 | 0 | 0 | 0 | — → — | — | — → — | — |
| writing | 2 | duplicates | 0/2 → 0/2 | 0 | 0 | 2 | 2 | — → — | — | — → — | — |

### Metered tokens by round

| Setup | Round | Passes | Calls | Unknown | Fresh | Reads | Writes | Output | Discounted spend | Full spend |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| original | 1 | 9/20 | 20 | 0 | 18995 | 12993 | 0 | 1111 | $0.0247383 | $0.0364320 |
| original | 2 | 9/20 | 20 | 0 | 19019 | 13087 | 0 | 1354 | $0.0257437 | $0.0375220 |
| installed | 1 | 10/20 | 20 | 0 | 20003 | 13665 | 0 | 1092 | $0.0257375 | $0.0380360 |
| installed | 2 | 10/20 | 20 | 0 | 20027 | 13759 | 0 | 1277 | $0.0265109 | $0.0388940 |
| stable | 1 | 11/20 | 20 | 0 | 20003 | 13665 | 0 | 990 | $0.0253295 | $0.0376280 |
| stable | 2 | 10/20 | 20 | 0 | 20027 | 13759 | 0 | 1783 | $0.0285349 | $0.0409180 |
| reuse | 1 | 11/20 | 12 | 0 | 19995 | 234 | 0 | 889 | $0.0235744 | $0.0237850 |
| reuse | 2 | 10/20 | 12 | 0 | 20019 | 234 | 0 | 847 | $0.0234304 | $0.0236410 |
