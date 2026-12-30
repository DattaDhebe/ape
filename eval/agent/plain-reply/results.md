# JavaScript repair results

[Study design](README.md) · [Download 216 attempts](attempts.csv)

Original and Repeat ran the unchanged project independently. Installed raw and Delivered score the same installed reply before and after the local format check. Count that call and its cost once. Each task had one attempt per setup and round, so first and eventual passes coincide.

Prices are estimates in USD per million tokens. Fresh input costs $1, output $4 and cache writes $1.25. Reads cost $0.10 or $1. Setup over 200 uses has zero provider fees. Cost per success divides all spend, including failures, by passes. A dash marks missing usage or a ratio that cannot be calculated. Cost per success is undefined when no attempt passed.

## Codex · Below target

The checks before pricing did not pass. Of 108 attempts, 0 lacked a match and 0 lacked usage. The filter changed 3 installed replies. 3 changed replies still failed. It recovered 0 passes across 0 distinct tasks and 0 rounds.

| Setup | Passes | Accuracy | Fresh input | Reads | Writes | Output | Tokens | Spend 10% | Spend full |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 6/36 | 16.67% | 22,695 | 172,656 | 0 | 4,113 | 199,464 | $0.0564126 | $0.2118030 |
| Repeat | 4/36 | 11.11% | 22,695 | 172,656 | 0 | 4,156 | 199,507 | $0.0565846 | $0.2119750 |
| Installed raw | 3/36 | 8.33% | 23,049 | 176,550 | 0 | 5,298 | 204,897 | $0.0618960 | $0.2207910 |
| Delivered | 3/36 | 8.33% | 23,049 | 176,550 | 0 | 5,298 | 204,897 | $0.0618960 | $0.2207910 |

### What the model returned

Only plain functions passing the executable checks counted as raw successes. The two fenced columns separate working functions from replies that failed code checks. Other and empty replies also failed.

| Setup | Plain pass | Plain fail | Fenced pass | Fenced fail | Other | Empty |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 6 | 23 | 0 | 4 | 3 | 0 |
| Repeat | 4 | 22 | 0 | 7 | 3 | 0 |
| Installed raw | 3 | 10 | 2 | 7 | 14 | 0 |

### First passes and cost per success

Rounds and languages each partition the same attempts. Both price columns include all failed attempts.

| Sample | Setup | Passes | Tokens | 10% reads | Full reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | Original | 6/36 | 199,464 | $0.0094021 | $0.0353005 |
| All | Repeat | 4/36 | 199,507 | $0.0141462 | $0.0529937 |
| All | Installed raw | 3/36 | 204,897 | $0.0206320 | $0.0735970 |
| All | Delivered | 3/36 | 204,897 | $0.0206320 | $0.0735970 |
| Round 1 | Original | 1/12 | 66,461 | $0.0186962 | $0.0704930 |
| Round 1 | Repeat | 1/12 | 66,548 | $0.0190442 | $0.0708410 |
| Round 1 | Installed raw | 1/12 | 68,261 | $0.0204800 | $0.0734450 |
| Round 1 | Delivered | 1/12 | 68,261 | $0.0204800 | $0.0734450 |
| Round 2 | Original | 3/12 | 66,474 | $0.0062494 | $0.0235150 |
| Round 2 | Repeat | 2/12 | 66,540 | $0.0095061 | $0.0354045 |
| Round 2 | Installed raw | 1/12 | 68,515 | $0.0214960 | $0.0744610 |
| Round 2 | Delivered | 1/12 | 68,515 | $0.0214960 | $0.0744610 |
| Round 3 | Original | 2/12 | 66,529 | $0.0094841 | $0.0353825 |
| Round 3 | Repeat | 1/12 | 66,419 | $0.0185282 | $0.0703250 |
| Round 3 | Installed raw | 1/12 | 68,121 | $0.0199200 | $0.0728850 |
| Round 3 | Delivered | 1/12 | 68,121 | $0.0199200 | $0.0728850 |
| English | Original | 1/9 | 49,769 | $0.0158306 | $0.0535010 |
| English | Repeat | 1/9 | 49,758 | $0.0157866 | $0.0534570 |
| English | Installed raw | 0/9 | 51,376 | — | — |
| English | Delivered | 0/9 | 51,376 | — | — |
| Spanish | Original | 2/9 | 49,899 | $0.0076578 | $0.0264930 |
| Spanish | Repeat | 0/9 | 49,813 | — | — |
| Spanish | Installed raw | 0/9 | 50,907 | — | — |
| Spanish | Delivered | 0/9 | 50,907 | — | — |
| French | Original | 0/9 | 49,654 | — | — |
| French | Repeat | 0/9 | 49,686 | — | — |
| French | Installed raw | 0/9 | 51,436 | — | — |
| French | Delivered | 0/9 | 51,436 | — | — |
| Japanese | Original | 3/9 | 50,142 | $0.0051262 | $0.0176830 |
| Japanese | Repeat | 3/9 | 50,250 | $0.0052702 | $0.0178270 |
| Japanese | Installed raw | 3/9 | 51,178 | $0.0051623 | $0.0180023 |
| Japanese | Delivered | 3/9 | 51,178 | $0.0051623 | $0.0180023 |

### Paired outcomes

Each cell shows passes gained / lost for the same task and round. Original → Repeat measures variation with no intervention. Raw → Delivered isolates the format check.

| Sample | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: |
| All | 0 / 2 | 0 / 3 | 0 / 1 | 0 / 0 |
| Round 1 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Round 2 | 0 / 1 | 0 / 2 | 0 / 1 | 0 / 0 |
| Round 3 | 0 / 1 | 0 / 1 | 0 / 0 | 0 / 0 |
| English | 0 / 0 | 0 / 1 | 0 / 1 | 0 / 0 |
| Spanish | 0 / 2 | 0 / 2 | 0 / 0 | 0 / 0 |
| French | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Japanese | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

### Savings

Cost cells show savings per success at 10% / full read prices. Positive values mean lower cost. Token savings compare delivered replies with each original run. The format check itself uses zero tokens.

| Sample | Tokens vs original | Tokens vs repeat | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | -2.72% | -2.70% | -50.46% / -50.12% | -119.44% / -108.49% | -45.85% / -38.88% | 0.00% / 0.00% |
| Round 1 | -2.71% | -2.57% | -1.86% / -0.49% | -9.54% / -4.19% | -7.54% / -3.68% | 0.00% / 0.00% |
| Round 2 | -3.07% | -2.97% | -52.11% / -50.56% | -243.97% / -216.65% | -126.13% / -110.32% | 0.00% / 0.00% |
| Round 3 | -2.39% | -2.56% | -95.36% / -98.76% | -110.04% / -105.99% | -7.51% / -3.64% | 0.00% / 0.00% |
| English | -3.23% | -3.25% | 0.28% / 0.08% | — / — | — / — | — / — |
| Spanish | -2.02% | -2.20% | — / — | — / — | — / — | — / — |
| French | -3.59% | -3.52% | — / — | — / — | — / — | — / — |
| Japanese | -2.07% | -1.85% | -2.81% / -0.81% | -0.70% / -1.81% | 2.05% / -0.98% | 0.00% / 0.00% |

## Claude Code · Inconclusive

The checks before pricing did not pass. Of 108 attempts, 0 lacked a match and 0 lacked usage. The filter changed 0 installed replies. 0 changed replies still failed. It recovered 0 passes across 0 distinct tasks and 0 rounds.

| Setup | Passes | Accuracy | Fresh input | Reads | Writes | Output | Tokens | Spend 10% | Spend full |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 3/36 | 8.33% | 56,263 | 704 | 0 | 3,763 | 60,730 | $0.0713854 | $0.0720190 |
| Repeat | 1/36 | 2.78% | 56,263 | 704 | 0 | 3,719 | 60,686 | $0.0712094 | $0.0718430 |
| Installed raw | 2/36 | 5.56% | 63,175 | 704 | 0 | 4,827 | 68,706 | $0.0825534 | $0.0831870 |
| Delivered | 2/36 | 5.56% | 63,175 | 704 | 0 | 4,827 | 68,706 | $0.0825534 | $0.0831870 |

### What the model returned

Only plain functions passing the executable checks counted as raw successes. The two fenced columns separate working functions from replies that failed code checks. Other and empty replies also failed.

| Setup | Plain pass | Plain fail | Fenced pass | Fenced fail | Other | Empty |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 3 | 33 | 0 | 0 | 0 | 0 |
| Repeat | 1 | 35 | 0 | 0 | 0 | 0 |
| Installed raw | 2 | 31 | 0 | 0 | 3 | 0 |

### First passes and cost per success

Rounds and languages each partition the same attempts. Both price columns include all failed attempts.

| Sample | Setup | Passes | Tokens | 10% reads | Full reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | Original | 3/36 | 60,730 | $0.0237951 | $0.0240063 |
| All | Repeat | 1/36 | 60,686 | $0.0712094 | $0.0718430 |
| All | Installed raw | 2/36 | 68,706 | $0.0412767 | $0.0415935 |
| All | Delivered | 2/36 | 68,706 | $0.0412767 | $0.0415935 |
| Round 1 | Original | 1/12 | 20,381 | $0.0243464 | $0.0245570 |
| Round 1 | Repeat | 0/12 | 20,096 | — | — |
| Round 1 | Installed raw | 0/12 | 22,858 | — | — |
| Round 1 | Delivered | 0/12 | 22,858 | — | — |
| Round 2 | Original | 2/12 | 20,207 | $0.0118252 | $0.0119305 |
| Round 2 | Repeat | 1/12 | 20,322 | $0.0241104 | $0.0243210 |
| Round 2 | Installed raw | 1/12 | 22,881 | $0.0274344 | $0.0276450 |
| Round 2 | Delivered | 1/12 | 22,881 | $0.0274344 | $0.0276450 |
| Round 3 | Original | 0/12 | 20,142 | — | — |
| Round 3 | Repeat | 0/12 | 20,268 | — | — |
| Round 3 | Installed raw | 1/12 | 22,967 | $0.0277766 | $0.0279890 |
| Round 3 | Delivered | 1/12 | 22,967 | $0.0277766 | $0.0279890 |
| English | Original | 1/9 | 14,870 | $0.0175283 | $0.0176840 |
| English | Repeat | 0/9 | 14,887 | — | — |
| English | Installed raw | 1/9 | 17,316 | $0.0221283 | $0.0222840 |
| English | Delivered | 1/9 | 17,316 | $0.0221283 | $0.0222840 |
| Spanish | Original | 0/9 | 15,097 | — | — |
| Spanish | Repeat | 0/9 | 15,064 | — | — |
| Spanish | Installed raw | 1/9 | 16,915 | $0.0195100 | $0.0196630 |
| Spanish | Delivered | 1/9 | 16,915 | $0.0195100 | $0.0196630 |
| French | Original | 1/9 | 15,506 | $0.0192920 | $0.0194630 |
| French | Repeat | 1/9 | 15,468 | $0.0191400 | $0.0193110 |
| French | Installed raw | 0/9 | 17,525 | — | — |
| French | Delivered | 0/9 | 17,525 | — | — |
| Japanese | Original | 1/9 | 15,257 | $0.0171431 | $0.0172970 |
| Japanese | Repeat | 0/9 | 15,267 | — | — |
| Japanese | Installed raw | 0/9 | 16,950 | — | — |
| Japanese | Delivered | 0/9 | 16,950 | — | — |

### Paired outcomes

Each cell shows passes gained / lost for the same task and round. Original → Repeat measures variation with no intervention. Raw → Delivered isolates the format check.

| Sample | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: |
| All | 0 / 2 | 2 / 3 | 2 / 1 | 0 / 0 |
| Round 1 | 0 / 1 | 0 / 1 | 0 / 0 | 0 / 0 |
| Round 2 | 0 / 1 | 1 / 2 | 1 / 1 | 0 / 0 |
| Round 3 | 0 / 0 | 1 / 0 | 1 / 0 | 0 / 0 |
| English | 0 / 1 | 1 / 1 | 1 / 0 | 0 / 0 |
| Spanish | 0 / 0 | 1 / 0 | 1 / 0 | 0 / 0 |
| French | 0 / 0 | 0 / 1 | 0 / 1 | 0 / 0 |
| Japanese | 0 / 1 | 0 / 1 | 0 / 0 | 0 / 0 |

### Savings

Cost cells show savings per success at 10% / full read prices. Positive values mean lower cost. Token savings compare delivered replies with each original run. The format check itself uses zero tokens.

| Sample | Tokens vs original | Tokens vs repeat | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | -13.13% | -13.22% | -199.26% / -199.27% | -73.47% / -73.26% | 42.03% / 42.11% | 0.00% / 0.00% |
| Round 1 | -12.15% | -13.74% | — / — | — / — | — / — | — / — |
| Round 2 | -13.23% | -12.59% | -103.89% / -103.86% | -132.00% / -131.72% | -13.79% / -13.67% | 0.00% / 0.00% |
| Round 3 | -14.03% | -13.32% | — / — | — / — | — / — | 0.00% / 0.00% |
| English | -16.45% | -16.32% | — / — | -26.24% / -26.01% | — / — | 0.00% / 0.00% |
| Spanish | -12.04% | -12.29% | — / — | — / — | — / — | 0.00% / 0.00% |
| French | -13.02% | -13.30% | 0.79% / 0.78% | — / — | — / — | — / — |
| Japanese | -11.10% | -11.02% | — / — | — / — | — / — | — / — |
