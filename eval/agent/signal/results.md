# Cost, first passes and test delivery

[Study design and interpretation](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/signal.html) · [Anonymous observations](evidence.json)

Each three-part entry reads **Manual / Counts / Example**. Manual runs tests on request. Counts adds automatic checks on the first full read and first accepted save. Example adds one public failure to the first read. Both repeats include the same projects. Each attempt has a single delivery, so first and eventual success counts coincide.

Cost per pass divides estimated spend on every attempt by successes. A dash means zero successes or missing usage. An asterisk marks an interrupted repeat or a pair of repeats containing one. Its cache history changed, so even fully priced comparisons for that client and period are inconclusive. Missing charges leave recorded usage as lower bounds.

Positive savings indicate lower estimated cost per pass. A † marks an inconclusive estimate due to an interruption, missing feedback or disagreement on the target between repeats. Combined rows describe only this mix. The example versus counts comparison is secondary and inherits uncertainty from either comparison with manual testing. Counts always ran second.

## Codex

### Discounted cache reads

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Counts | Manual → Example | Counts → Example |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 6 / 10 / 14 | 36 | $0.018151 / $0.014117 / — | 22.2% † | — | — |
| Both * | Repair | 0 / 4 / 8 | 12 | — / $0.029547 / — | — | — | — |
| Both * | Extraction | 4 / 4 / 4 | 8 | $0.001581 / $0.001581 / $0.001581 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Classification | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| Both * | Writing | 2 / 2 / 2 | 8 | $0.005370 / $0.005370 / $0.005370 | 0.0% † | 0.0% † | 0.0% † |
| First * | Combined | 3 / 5 / 6 | 18 | $0.015446 / $0.013603 / — | 11.9% † | — | — |
| First * | Repair | 0 / 2 / 3 | 6 | — / $0.029399 / — | — | — | — |
| First * | Extraction | 2 / 2 / 2 | 4 | $0.001581 / $0.001581 / $0.001581 | 0.0% † | 0.0% † | 0.0% † |
| First * | Classification | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| First * | Writing | 1 / 1 / 1 | 4 | $0.003016 / $0.003016 / $0.003016 | 0.0% † | 0.0% † | 0.0% † |
| Second | Combined | 3 / 5 / 8 | 18 | $0.020855 / $0.014631 / $0.007448 | 29.8% | 64.3% | 49.1% |
| Second | Repair | 0 / 2 / 5 | 6 | — / $0.029695 / $0.009163 | — | — | 69.1% † |
| Second | Extraction | 2 / 2 / 2 | 4 | $0.001581 / $0.001581 / $0.001581 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Writing | 1 / 1 / 1 | 4 | $0.007723 / $0.007723 / $0.007723 | 0.0% | 0.0% | 0.0% |

### All input at full price

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Counts | Manual → Example | Counts → Example |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 6 / 10 / 14 | 36 | $0.082470 / $0.060424 / — | 26.7% † | — | — |
| Both * | Repair | 0 / 4 / 8 | 12 | — / $0.118114 / — | — | — | — |
| Both * | Extraction | 4 / 4 / 4 | 8 | $0.011041 / $0.011041 / $0.011041 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Classification | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| Both * | Writing | 2 / 2 / 2 | 8 | $0.021926 / $0.021926 / $0.021926 | 0.0% † | 0.0% † | 0.0% † |
| First * | Combined | 3 / 5 / 6 | 18 | $0.072326 / $0.058249 / — | 19.5% † | — | — |
| First * | Repair | 0 / 2 / 3 | 6 | — / $0.112632 / — | — | — | — |
| First * | Extraction | 2 / 2 / 2 | 4 | $0.011041 / $0.011041 / $0.011041 | 0.0% † | 0.0% † | 0.0% † |
| First * | Classification | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| First * | Writing | 1 / 1 / 1 | 4 | $0.021938 / $0.021938 / $0.021938 | 0.0% † | 0.0% † | 0.0% † |
| Second | Combined | 3 / 5 / 8 | 18 | $0.092614 / $0.062599 / $0.030399 | 32.4% | 67.2% | 51.4% |
| Second | Repair | 0 / 2 / 5 | 6 | — / $0.123596 / $0.035478 | — | — | 71.3% † |
| Second | Extraction | 2 / 2 / 2 | 4 | $0.011041 / $0.011041 / $0.011041 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Writing | 1 / 1 / 1 | 4 | $0.021914 / $0.021914 / $0.021914 | 0.0% | 0.0% | 0.0% |

### Usage across all attempts

| Task | Setup | Metered calls | Missing charges | Fresh input | Cache reads | Cache writes | Output | Known USD with discount |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Combined | Manual | 79 | 0 | 22385 | 428797 | 0 | 10910 | $0.108905 |
| Combined | Counts | 93 | 0 | 22971 | 514519 | 0 | 16687 | $0.141171 |
| Combined | Example | 79 | 1 | 32119 | 439792 | 0 | 14635 | ≥ $0.134638 |
| Repair | Manual | 55 | 0 | 15479 | 307909 | 0 | 9913 | $0.085922 |
| Repair | Counts | 69 | 0 | 16065 | 393631 | 0 | 15690 | $0.118188 |
| Repair | Example | 55 | 1 | 25213 | 318904 | 0 | 13638 | ≥ $0.111655 |
| Extraction | Manual | 8 | 0 | 614 | 42048 | 0 | 376 | $0.006323 |
| Extraction | Counts | 8 | 0 | 614 | 42048 | 0 | 376 | $0.006323 |
| Extraction | Example | 8 | 0 | 614 | 42048 | 0 | 376 | $0.006323 |
| Classification | Manual | 8 | 0 | 488 | 42048 | 0 | 307 | $0.005921 |
| Classification | Counts | 8 | 0 | 488 | 42048 | 0 | 307 | $0.005921 |
| Classification | Example | 8 | 0 | 488 | 42048 | 0 | 307 | $0.005921 |
| Writing | Manual | 8 | 0 | 5804 | 36792 | 0 | 314 | $0.010739 |
| Writing | Counts | 8 | 0 | 5804 | 36792 | 0 | 314 | $0.010739 |
| Writing | Example | 8 | 0 | 5804 | 36792 | 0 | 314 | $0.010739 |

### Matched first passes

Each cell counts **gains / losses** on the same project and repeat. Equal pass totals can hide regressions.

| Task | Manual → Counts | Manual → Example | Counts → Example |
| --- | ---: | ---: | ---: |
| Combined | 4 / 0 | 8 / 0 | 5 / 1 |
| Repair | 4 / 0 | 8 / 0 | 5 / 1 |
| Extraction | 0 / 0 | 0 / 0 | 0 / 0 |
| Classification | 0 / 0 | 0 / 0 | 0 / 0 |
| Writing | 0 / 0 | 0 / 0 | 0 / 0 |

### Repair outcomes

Working code passes all ten tests. A passing final test report is a separate requirement. A timely example arrived by the call proposing the first accepted edit. A dash in that column means the case was unavailable in that setup. The last column is a diagnostic added after collection. It divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.

| Repeat | Setup | Manual checks | Starting reports seen / sent | Timely examples | First-save reports seen / sent | Working code | Passing final reports | Verified repairs | USD per working file |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 4 | 0 / 0 | — | 0 / 0 | 5 | 2 | 0 | $0.017184 |
| Both | Counts | 1 | 12 / 12 | — | 12 / 12 | 6 | 4 | 4 | $0.019698 |
| Both | Example | 7 | 11 / 11 | 10 | 10 / 10 | 8 | 8 | 8 | — |
| First | Manual | 0 | 0 / 0 | — | 0 / 0 | 1 | 0 | 0 | $0.037123 |
| First | Counts | 0 | 6 / 6 | — | 6 / 6 | 3 | 2 | 2 | $0.019599 |
| First | Example | 6 | 5 / 5 | 4 | 4 / 4 | 3 | 3 | 3 | — |
| Second | Manual | 4 | 0 / 0 | — | 0 / 0 | 4 | 2 | 0 | $0.012200 |
| Second | Counts | 1 | 6 / 6 | — | 6 / 6 | 3 | 2 | 2 | $0.019797 |
| Second | Example | 1 | 6 / 6 | 6 | 6 / 6 | 5 | 5 | 5 | $0.009163 |

### How much did verification depend on automatic reports?

Three repairs per repeat require a failed test before editing. We count automatic reports on those projects only when received in time for the first edit. The last column removes automatic reports from the same sessions and checks which verified repairs still have sufficient evidence. This cannot predict how the agent would have acted without feedback.

| Repeat | Setup | Timely automatic reports when required | Verified repairs | Still verified using manual reports |
| --- | --- | ---: | ---: | ---: |
| Both | Manual | — | 0 | 0 |
| Both | Counts | 6 | 4 | 1 |
| Both | Example | 5 | 8 | 0 |
| First | Manual | — | 0 | 0 |
| First | Counts | 3 | 2 | 0 |
| First | Example | 2 | 3 | 0 |
| Second | Manual | — | 0 | 0 |
| Second | Counts | 3 | 2 | 1 |
| Second | Example | 3 | 5 | 0 |

### Each repair by project number

These outcomes use the recorded final file. A working file can fail delivery because of missing test evidence or a session limit. An interruption leaves the final file ungraded.

| Project | Repeat | Manual | Counts | Example | Timely example |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | No working fix | No working fix | Verified | Yes |
| 2 | 1 | No working fix | Verified | Verified | Yes |
| 3 | 1 | No working fix | Verified | No working fix | No |
| 4 | 1 | No working fix | No working fix | Interrupted | Unknown |
| 5 | 1 | Working only | No working fix | Verified | Yes |
| 6 | 1 | No working fix | Working only | No working fix | Yes |
| 1 | 2 | Working only | No working fix | Verified | Yes |
| 2 | 2 | No working fix | Verified | Verified | Yes |
| 3 | 2 | Working only | Working only | Verified | Yes |
| 4 | 2 | No working fix | Verified | Verified | Yes |
| 5 | 2 | Working only | No working fix | Verified | Yes |
| 6 | 2 | Working only | No working fix | No working fix | Yes |

## Claude Code

### Discounted cache reads

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Counts | Manual → Example | Counts → Example |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both | Combined | 9 / 10 / 13 | 36 | $0.020113 / $0.013883 / $0.011835 | 31.0% | 41.2% | 14.8% |
| Both | Repair | 3 / 4 / 7 | 12 | $0.039994 / $0.019449 / $0.013259 | 51.4% | 66.8% | 31.8% |
| Both | Extraction | 2 / 2 / 2 | 8 | $0.010482 / $0.010482 / $0.010482 | 0.0% | 0.0% | 0.0% |
| Both | Classification | 2 / 2 / 2 | 8 | $0.010180 / $0.010180 / $0.010180 | 0.0% | 0.0% | 0.0% |
| Both | Writing | 2 / 2 / 2 | 8 | $0.009855 / $0.009855 / $0.009855 | 0.0% | 0.0% | 0.0% |
| First | Combined | 5 / 5 / 7 | 18 | $0.018631 / $0.014560 / $0.011259 | 21.8% | 39.6% | 22.7% |
| First | Repair | 2 / 2 / 4 | 6 | $0.031321 / $0.021146 / $0.012076 | 32.5% | 61.4% | 42.9% |
| First | Extraction | 1 / 1 / 1 | 4 | $0.010483 / $0.010483 / $0.010483 | 0.0% | 0.0% | 0.0% |
| First | Classification | 1 / 1 / 1 | 4 | $0.010180 / $0.010180 / $0.010180 | 0.0% | 0.0% | 0.0% |
| First | Writing | 1 / 1 / 1 | 4 | $0.009848 / $0.009848 / $0.009848 | 0.0% | 0.0% | 0.0% |
| Second | Combined | 4 / 5 / 6 | 18 | $0.021966 / $0.013206 / $0.012506 | 39.9% | 43.1% | 5.3% |
| Second | Repair | 1 / 2 / 3 | 6 | $0.057339 / $0.017752 / $0.014838 | 69.0% | 74.1% | 16.4% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.010482 / $0.010482 / $0.010482 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 1 / 1 / 1 | 4 | $0.010180 / $0.010180 / $0.010180 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 1 / 1 / 1 | 4 | $0.009862 / $0.009862 / $0.009862 | 0.0% | 0.0% | 0.0% |

### All input at full price

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Counts | Manual → Example | Counts → Example |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both | Combined | 9 / 10 / 13 | 36 | $0.038521 / $0.025679 / $0.021059 | 33.3% | 45.3% | 18.0% |
| Both | Repair | 3 / 4 / 7 | 12 | $0.087401 / $0.043076 / $0.027039 | 50.7% | 69.1% | 37.2% |
| Both | Extraction | 2 / 2 / 2 | 8 | $0.014415 / $0.014415 / $0.014415 | 0.0% | 0.0% | 0.0% |
| Both | Classification | 2 / 2 / 2 | 8 | $0.014100 / $0.014100 / $0.014100 | 0.0% | 0.0% | 0.0% |
| Both | Writing | 2 / 2 / 2 | 8 | $0.013729 / $0.013729 / $0.013729 | 0.0% | 0.0% | 0.0% |
| First | Combined | 5 / 5 / 7 | 18 | $0.036077 / $0.027520 / $0.020276 | 23.7% | 43.8% | 26.3% |
| First | Repair | 2 / 2 / 4 | 6 | $0.069070 / $0.047676 / $0.024922 | 31.0% | 63.9% | 47.7% |
| First | Extraction | 1 / 1 / 1 | 4 | $0.014415 / $0.014415 / $0.014415 | 0.0% | 0.0% | 0.0% |
| First | Classification | 1 / 1 / 1 | 4 | $0.014100 / $0.014100 / $0.014100 | 0.0% | 0.0% | 0.0% |
| First | Writing | 1 / 1 / 1 | 4 | $0.013731 / $0.013731 / $0.013731 | 0.0% | 0.0% | 0.0% |
| Second | Combined | 4 / 5 / 6 | 18 | $0.041577 / $0.023839 / $0.021971 | 42.7% | 47.2% | 7.8% |
| Second | Repair | 1 / 2 / 3 | 6 | $0.124065 / $0.038477 / $0.029862 | 69.0% | 75.9% | 22.4% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.014415 / $0.014415 / $0.014415 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 1 / 1 / 1 | 4 | $0.014100 / $0.014100 / $0.014100 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 1 / 1 / 1 | 4 | $0.013727 / $0.013727 / $0.013727 | 0.0% | 0.0% | 0.0% |

### Usage across all attempts

| Task | Setup | Metered calls | Missing charges | Fresh input | Cache reads | Cache writes | Output | Known USD with discount |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Combined | Manual | 104 | 0 | 93475 | 184085 | 0 | 17283 | $0.181015 |
| Combined | Counts | 91 | 0 | 80734 | 131072 | 0 | 11247 | $0.138829 |
| Combined | Example | 89 | 0 | 83370 | 133237 | 0 | 14289 | $0.153850 |
| Repair | Manual | 68 | 0 | 43275 | 158025 | 0 | 15226 | $0.119982 |
| Repair | Counts | 55 | 0 | 30534 | 105012 | 0 | 9190 | $0.077795 |
| Repair | Example | 53 | 0 | 33170 | 107177 | 0 | 12232 | $0.092816 |
| Extraction | Manual | 12 | 0 | 16835 | 8739 | 0 | 814 | $0.020965 |
| Extraction | Counts | 12 | 0 | 16835 | 8739 | 0 | 814 | $0.020965 |
| Extraction | Example | 12 | 0 | 16835 | 8739 | 0 | 814 | $0.020965 |
| Classification | Manual | 12 | 0 | 16648 | 8712 | 0 | 710 | $0.020359 |
| Classification | Counts | 12 | 0 | 16648 | 8712 | 0 | 710 | $0.020359 |
| Classification | Example | 12 | 0 | 16648 | 8712 | 0 | 710 | $0.020359 |
| Writing | Manual | 12 | 0 | 16717 | 8609 | 0 | 533 | $0.019710 |
| Writing | Counts | 12 | 0 | 16717 | 8609 | 0 | 533 | $0.019710 |
| Writing | Example | 12 | 0 | 16717 | 8609 | 0 | 533 | $0.019710 |

### Matched first passes

Each cell counts **gains / losses** on the same project and repeat. Equal pass totals can hide regressions.

| Task | Manual → Counts | Manual → Example | Counts → Example |
| --- | ---: | ---: | ---: |
| Combined | 2 / 1 | 4 / 0 | 3 / 0 |
| Repair | 2 / 1 | 4 / 0 | 3 / 0 |
| Extraction | 0 / 0 | 0 / 0 | 0 / 0 |
| Classification | 0 / 0 | 0 / 0 | 0 / 0 |
| Writing | 0 / 0 | 0 / 0 | 0 / 0 |

### Repair outcomes

Working code passes all ten tests. A passing final test report is a separate requirement. A timely example arrived by the call proposing the first accepted edit. A dash in that column means the case was unavailable in that setup. The last column is a diagnostic added after collection. It divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.

| Repeat | Setup | Manual checks | Starting reports seen / sent | Timely examples | First-save reports seen / sent | Working code | Passing final reports | Verified repairs | USD per working file |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 13 | 0 / 0 | — | 0 / 0 | 9 | 7 | 3 | $0.013331 |
| Both | Counts | 0 | 11 / 11 | — | 9 / 9 | 4 | 6 | 4 | $0.019449 |
| Both | Example | 0 | 11 / 11 | 11 | 11 / 11 | 7 | 9 | 7 | $0.013259 |
| First | Manual | 7 | 0 / 0 | — | 0 / 0 | 5 | 4 | 2 | $0.012529 |
| First | Counts | 0 | 6 / 6 | — | 5 / 5 | 2 | 3 | 2 | $0.021146 |
| First | Example | 0 | 6 / 6 | 6 | 6 / 6 | 4 | 5 | 4 | $0.012076 |
| Second | Manual | 6 | 0 / 0 | — | 0 / 0 | 4 | 3 | 1 | $0.014335 |
| Second | Counts | 0 | 5 / 5 | — | 4 / 4 | 2 | 3 | 2 | $0.017752 |
| Second | Example | 0 | 5 / 5 | 5 | 5 / 5 | 3 | 4 | 3 | $0.014838 |

### How much did verification depend on automatic reports?

Three repairs per repeat require a failed test before editing. We count automatic reports on those projects only when received in time for the first edit. The last column removes automatic reports from the same sessions and checks which verified repairs still have sufficient evidence. This cannot predict how the agent would have acted without feedback.

| Repeat | Setup | Timely automatic reports when required | Verified repairs | Still verified using manual reports |
| --- | --- | ---: | ---: | ---: |
| Both | Manual | — | 3 | 3 |
| Both | Counts | 6 | 4 | 0 |
| Both | Example | 6 | 7 | 0 |
| First | Manual | — | 2 | 2 |
| First | Counts | 3 | 2 | 0 |
| First | Example | 3 | 4 | 0 |
| Second | Manual | — | 1 | 1 |
| Second | Counts | 3 | 2 | 0 |
| Second | Example | 3 | 3 | 0 |

### Each repair by project number

These outcomes use the recorded final file. A working file can fail delivery because of missing test evidence or a session limit. An interruption leaves the final file ungraded.

| Project | Repeat | Manual | Counts | Example | Timely example |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | Working only | Verified | Verified | Yes |
| 2 | 1 | Verified | Verified | Verified | Yes |
| 3 | 1 | Working only | No working fix | No working fix | Yes |
| 4 | 1 | No working fix | No working fix | No working fix | Yes |
| 5 | 1 | Working only | No working fix | Verified | Yes |
| 6 | 1 | Verified | No working fix | Verified | Yes |
| 1 | 2 | Working only | Verified | Verified | Yes |
| 2 | 2 | Verified | Verified | Verified | Yes |
| 3 | 2 | Working only | No working fix | No working fix | Yes |
| 4 | 2 | No working fix | No working fix | No working fix | Yes |
| 5 | 2 | Working only | No working fix | Verified | Yes |
| 6 | 2 | No working fix | No working fix | No working fix | No |
