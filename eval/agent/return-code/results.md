# JavaScript repair results

[Study design](README.md) · [Download 144 attempts](attempts.csv)

Original and Repeat ran the unchanged project independently. Installed raw and Delivered score the same installed reply before and after the local format check. Count that call and its cost once. Each task had one attempt per setup and round, so first and eventual passes coincide.

Prices are estimates in USD per million tokens. Fresh input costs $1, output $4 and cache writes $1.25. Reads cost $0.10 or $1. Setup over 200 uses has zero provider fees. Cost per success divides all spend, including failures, by passes. A dash marks missing usage or a ratio that cannot be calculated. Cost per success is undefined when no attempt passed.

## Codex · Below target

The checks before pricing did not pass. Of 72 attempts, 0 lacked a match and 0 lacked usage. The filter changed 0 installed replies. 0 changed replies still failed. It recovered 0 passes across 0 distinct tasks and 0 rounds.

| Setup | Passes | Accuracy | Fresh input | Reads | Writes | Output | Tokens | Spend 10% | Spend full |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 5/24 | 20.83% | 18,747 | 109,872 | 0 | 2,152 | 130,771 | $0.0383422 | $0.1372270 |
| Repeat | 4/24 | 16.67% | 18,747 | 109,872 | 0 | 2,144 | 130,763 | $0.0383102 | $0.1371950 |
| Installed raw | 5/24 | 20.83% | 19,101 | 112,350 | 0 | 2,630 | 134,081 | $0.0408560 | $0.1419710 |
| Delivered | 5/24 | 20.83% | 19,101 | 112,350 | 0 | 2,630 | 134,081 | $0.0408560 | $0.1419710 |

### What the model returned

Only plain functions passing the executable checks counted as raw successes. The two fenced columns separate working functions from replies that failed code checks. Other and empty replies also failed.

| Setup | Plain pass | Plain fail | Fenced pass | Fenced fail | Other | Empty |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 5 | 7 | 6 | 0 | 6 | 0 |
| Repeat | 4 | 8 | 6 | 0 | 6 | 0 |
| Installed raw | 5 | 7 | 0 | 0 | 12 | 0 |

### First passes and cost per success

Rounds and languages each partition the same attempts. Both price columns include all failed attempts.

| Sample | Setup | Passes | Tokens | 10% reads | Full reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | Original | 5/24 | 130,771 | $0.0076684 | $0.0274454 |
| All | Repeat | 4/24 | 130,763 | $0.0095775 | $0.0342988 |
| All | Installed raw | 5/24 | 134,081 | $0.0081712 | $0.0283942 |
| All | Delivered | 5/24 | 134,081 | $0.0081712 | $0.0283942 |
| Round 1 | Original | 2/8 | 43,542 | $0.0062937 | $0.0227745 |
| Round 1 | Repeat | 1/8 | 43,586 | $0.0127634 | $0.0457250 |
| Round 1 | Installed raw | 2/8 | 44,681 | $0.0067840 | $0.0236365 |
| Round 1 | Delivered | 2/8 | 44,681 | $0.0067840 | $0.0236365 |
| Round 2 | Original | 1/8 | 43,592 | $0.0127874 | $0.0457490 |
| Round 2 | Repeat | 1/8 | 43,575 | $0.0127194 | $0.0456810 |
| Round 2 | Installed raw | 1/8 | 44,688 | $0.0135960 | $0.0473010 |
| Round 2 | Delivered | 1/8 | 44,688 | $0.0135960 | $0.0473010 |
| Round 3 | Original | 2/8 | 43,637 | $0.0064837 | $0.0229645 |
| Round 3 | Repeat | 2/8 | 43,602 | $0.0064137 | $0.0228945 |
| Round 3 | Installed raw | 2/8 | 44,712 | $0.0068460 | $0.0236985 |
| Round 3 | Delivered | 2/8 | 44,712 | $0.0068460 | $0.0236985 |
| English | Original | 2/6 | 32,654 | $0.0056920 | $0.0174640 |
| English | Repeat | 0/6 | 32,676 | — | — |
| English | Installed raw | 1/6 | 33,432 | $0.0118410 | $0.0359160 |
| English | Delivered | 1/6 | 33,432 | $0.0118410 | $0.0359160 |
| Spanish | Original | 3/6 | 32,512 | $0.0017357 | $0.0111533 |
| Spanish | Repeat | 4/6 | 32,561 | $0.0013508 | $0.0084140 |
| Spanish | Installed raw | 4/6 | 33,266 | $0.0013655 | $0.0085880 |
| Spanish | Delivered | 4/6 | 33,266 | $0.0013655 | $0.0085880 |
| French | Original | 0/6 | 32,813 | — | — |
| French | Repeat | 0/6 | 32,729 | — | — |
| French | Installed raw | 0/6 | 33,487 | — | — |
| French | Delivered | 0/6 | 33,487 | — | — |
| Japanese | Original | 0/6 | 32,792 | — | — |
| Japanese | Repeat | 0/6 | 32,797 | — | — |
| Japanese | Installed raw | 0/6 | 33,896 | — | — |
| Japanese | Delivered | 0/6 | 33,896 | — | — |

### Paired outcomes

Each cell shows passes gained / lost for the same task and round. Original → Repeat measures variation with no intervention. Raw → Delivered isolates the format check.

| Sample | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: |
| All | 1 / 2 | 1 / 1 | 1 / 0 | 0 / 0 |
| Round 1 | 0 / 1 | 0 / 0 | 1 / 0 | 0 / 0 |
| Round 2 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Round 3 | 1 / 1 | 1 / 1 | 0 / 0 | 0 / 0 |
| English | 0 / 2 | 0 / 1 | 1 / 0 | 0 / 0 |
| Spanish | 1 / 0 | 1 / 0 | 0 / 0 | 0 / 0 |
| French | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Japanese | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

### Savings

Cost cells show savings per success at 10% / full read prices. Positive values mean lower cost. Token savings compare delivered replies with each original run. The format check itself uses zero tokens.

| Sample | Tokens vs original | Tokens vs repeat | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | -2.53% | -2.54% | -24.90% / -24.97% | -6.56% / -3.46% | 14.68% / 17.22% | 0.00% / 0.00% |
| Round 1 | -2.62% | -2.51% | -102.80% / -100.77% | -7.79% / -3.78% | 46.85% / 48.31% | 0.00% / 0.00% |
| Round 2 | -2.51% | -2.55% | 0.53% / 0.15% | -6.32% / -3.39% | -6.89% / -3.55% | 0.00% / 0.00% |
| Round 3 | -2.46% | -2.55% | 1.08% / 0.30% | -5.59% / -3.20% | -6.74% / -3.51% | 0.00% / 0.00% |
| English | -2.38% | -2.31% | — / — | -108.03% / -105.66% | — / — | 0.00% / 0.00% |
| Spanish | -2.32% | -2.17% | 22.18% / 24.56% | 21.33% / 23.00% | -1.09% / -2.07% | 0.00% / 0.00% |
| French | -2.05% | -2.32% | — / — | — / — | — / — | — / — |
| Japanese | -3.37% | -3.35% | — / — | — / — | — / — | — / — |

## Claude Code · Below target

The checks before pricing did not pass. Of 72 attempts, 0 lacked a match and 0 lacked usage. The filter changed 0 installed replies. 0 changed replies still failed. It recovered 0 passes across 0 distinct tasks and 0 rounds.

| Setup | Passes | Accuracy | Fresh input | Reads | Writes | Output | Tokens | Spend 10% | Spend full |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 11/24 | 45.83% | 35,923 | 458 | 0 | 1,659 | 38,040 | $0.0426048 | $0.0430170 |
| Repeat | 13/24 | 54.17% | 35,923 | 458 | 0 | 1,565 | 37,946 | $0.0422288 | $0.0426410 |
| Installed raw | 11/24 | 45.83% | 40,531 | 458 | 0 | 1,345 | 42,334 | $0.0459568 | $0.0463690 |
| Delivered | 11/24 | 45.83% | 40,531 | 458 | 0 | 1,345 | 42,334 | $0.0459568 | $0.0463690 |

### What the model returned

Only plain functions passing the executable checks counted as raw successes. The two fenced columns separate working functions from replies that failed code checks. Other and empty replies also failed.

| Setup | Plain pass | Plain fail | Fenced pass | Fenced fail | Other | Empty |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 11 | 13 | 0 | 0 | 0 | 0 |
| Repeat | 13 | 11 | 0 | 0 | 0 | 0 |
| Installed raw | 11 | 13 | 0 | 0 | 0 | 0 |

### First passes and cost per success

Rounds and languages each partition the same attempts. Both price columns include all failed attempts.

| Sample | Setup | Passes | Tokens | 10% reads | Full reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | Original | 11/24 | 38,040 | $0.0038732 | $0.0039106 |
| All | Repeat | 13/24 | 37,946 | $0.0032484 | $0.0032801 |
| All | Installed raw | 11/24 | 42,334 | $0.0041779 | $0.0042154 |
| All | Delivered | 11/24 | 42,334 | $0.0041779 | $0.0042154 |
| Round 1 | Original | 3/8 | 12,676 | $0.0047284 | $0.0047743 |
| Round 1 | Repeat | 4/8 | 12,619 | $0.0034893 | $0.0035237 |
| Round 1 | Installed raw | 3/8 | 14,096 | $0.0050858 | $0.0051317 |
| Round 1 | Delivered | 3/8 | 14,096 | $0.0050858 | $0.0051317 |
| Round 2 | Original | 4/8 | 12,635 | $0.0035053 | $0.0035397 |
| Round 2 | Repeat | 5/8 | 12,671 | $0.0028331 | $0.0028606 |
| Round 2 | Installed raw | 4/8 | 14,117 | $0.0038353 | $0.0038697 |
| Round 2 | Delivered | 4/8 | 14,117 | $0.0038353 | $0.0038697 |
| Round 3 | Original | 4/8 | 12,729 | $0.0035995 | $0.0036337 |
| Round 3 | Repeat | 4/8 | 12,656 | $0.0035266 | $0.0035608 |
| Round 3 | Installed raw | 4/8 | 14,121 | $0.0038396 | $0.0038738 |
| Round 3 | Delivered | 4/8 | 14,121 | $0.0038396 | $0.0038738 |
| English | Original | 3/6 | 9,409 | $0.0036782 | $0.0037103 |
| English | Repeat | 3/6 | 9,387 | $0.0036489 | $0.0036810 |
| English | Installed raw | 2/6 | 10,475 | $0.0059214 | $0.0059695 |
| English | Delivered | 2/6 | 10,475 | $0.0059214 | $0.0059695 |
| Spanish | Original | 3/6 | 9,458 | $0.0034337 | $0.0034727 |
| Spanish | Repeat | 4/6 | 9,478 | $0.0025952 | $0.0026245 |
| Spanish | Installed raw | 3/6 | 10,524 | $0.0037030 | $0.0037420 |
| Spanish | Delivered | 3/6 | 10,524 | $0.0037030 | $0.0037420 |
| French | Original | 0/6 | 9,429 | — | — |
| French | Repeat | 0/6 | 9,426 | — | — |
| French | Installed raw | 0/6 | 10,578 | — | — |
| French | Delivered | 0/6 | 10,578 | — | — |
| Japanese | Original | 5/6 | 9,744 | $0.0022678 | $0.0022836 |
| Japanese | Repeat | 6/6 | 9,655 | $0.0018305 | $0.0018437 |
| Japanese | Installed raw | 6/6 | 10,757 | $0.0019891 | $0.0020023 |
| Japanese | Delivered | 6/6 | 10,757 | $0.0019891 | $0.0020023 |

### Paired outcomes

Each cell shows passes gained / lost for the same task and round. Original → Repeat measures variation with no intervention. Raw → Delivered isolates the format check.

| Sample | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: |
| All | 2 / 0 | 1 / 1 | 0 / 2 | 0 / 0 |
| Round 1 | 1 / 0 | 1 / 1 | 0 / 1 | 0 / 0 |
| Round 2 | 1 / 0 | 0 / 0 | 0 / 1 | 0 / 0 |
| Round 3 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| English | 0 / 0 | 0 / 1 | 0 / 1 | 0 / 0 |
| Spanish | 1 / 0 | 0 / 0 | 0 / 1 | 0 / 0 |
| French | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Japanese | 1 / 0 | 1 / 0 | 0 / 0 | 0 / 0 |

### Savings

Cost cells show savings per success at 10% / full read prices. Positive values mean lower cost. Token savings compare delivered replies with each original run. The format check itself uses zero tokens.

| Sample | Tokens vs original | Tokens vs repeat | Original → Repeat | Original → Delivered | Repeat → Delivered | Raw → Delivered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | -11.29% | -11.56% | 16.13% / 16.12% | -7.87% / -7.79% | -28.62% / -28.51% | 0.00% / 0.00% |
| Round 1 | -11.20% | -11.70% | 26.21% / 26.19% | -7.56% / -7.48% | -45.75% / -45.63% | 0.00% / 0.00% |
| Round 2 | -11.73% | -11.41% | 19.18% / 19.19% | -9.41% / -9.32% | -35.38% / -35.28% | 0.00% / 0.00% |
| Round 3 | -10.94% | -11.58% | 2.03% / 2.01% | -6.67% / -6.60% | -8.88% / -8.79% | 0.00% / 0.00% |
| English | -11.33% | -11.59% | 0.80% / 0.79% | -60.98% / -60.89% | -62.28% / -62.17% | 0.00% / 0.00% |
| Spanish | -11.27% | -11.04% | 24.42% / 24.42% | -7.84% / -7.76% | -42.68% / -42.58% | 0.00% / 0.00% |
| French | -12.19% | -12.22% | — / — | — / — | — / — | — / — |
| Japanese | -10.40% | -11.41% | 19.28% / 19.26% | 12.29% / 12.32% | -8.67% / -8.61% | 0.00% / 0.00% |
