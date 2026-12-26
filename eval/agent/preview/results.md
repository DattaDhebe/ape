# Cost, first passes and test delivery

[Study design and interpretation](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/preview.html) · [Anonymous observations](evidence.json)

Each group reads **Manual / Read / Preview**. Manual tests on demand. Read adds test counts and an approved failure to the first full target read and checks the first save. Preview brings the source and starting result forward to the first listing when possible. Each attempt has one delivery, so first and eventual success counts coincide.

Cost per pass divides estimated spend on every attempt by successes. A dash means zero successes or missing usage. An asterisk marks an interrupted repeat or a pair of repeats containing one. Its cache history changed, so even fully priced comparisons for that client and period are inconclusive. Missing charges leave recorded usage as lower bounds.

Positive savings indicate lower estimated cost per pass. A † marks an inconclusive estimate due to an interruption, missing feedback or disagreement on the target between repeats. Combined rows describe only this mix. The comparison of Preview with Read inherits uncertainty from either comparison with manual testing. Read always ran second.

## Codex

### Discounted cache reads

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Read | Manual → Preview | Read → Preview |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 7 / 10 / 12 | 36 | $0.020295 / $0.015919 / — | 21.6% † | — | — |
| Both * | Repair | 1 / 4 / 6 | 12 | $0.117852 / $0.033744 / — | 71.4% † | — | — |
| Both * | Extraction | 2 / 2 / 2 | 8 | $0.003709 / $0.003709 / $0.006016 | 0.0% † | -62.2% † | -62.2% † |
| Both * | Classification | 4 / 4 / 4 | 8 | $0.001502 / $0.001502 / $0.001500 | 0.0% † | 0.1% † | 0.1% † |
| Both * | Writing | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| First * | Combined | 3 / 5 / 5 | 18 | $0.025833 / $0.015613 / — | 39.6% † | — | — |
| First * | Repair | 0 / 2 / 2 | 6 | — / $0.034123 / — | — | — | — |
| First * | Extraction | 1 / 1 / 1 | 4 | $0.003765 / $0.003765 / $0.008380 | 0.0% † | -122.6% † | -122.6% † |
| First * | Classification | 2 / 2 / 2 | 4 | $0.001513 / $0.001513 / $0.001509 | 0.0% † | 0.3% † | 0.3% † |
| First * | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Combined | 4 / 5 / 7 | 18 | $0.016143 / $0.016225 / $0.010264 | -0.5% | 36.4% | 36.7% |
| Second | Repair | 1 / 2 / 4 | 6 | $0.050175 / $0.033365 / $0.014363 | 33.5% | 71.4% | 57.0% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.003653 / $0.003653 / $0.003653 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 2 / 2 / 2 | 4 | $0.001492 / $0.001492 / $0.001492 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |

### All input at full price

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Read | Manual → Preview | Read → Preview |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 7 / 10 / 12 | 36 | $0.084881 / $0.061805 / — | 27.2% † | — | — |
| Both * | Repair | 1 / 4 / 6 | 12 | $0.461229 / $0.121279 / — | 73.7% † | — | — |
| Both * | Extraction | 2 / 2 / 2 | 8 | $0.022616 / $0.022616 / $0.022560 | 0.0% † | 0.2% † | 0.2% † |
| Both * | Classification | 4 / 4 / 4 | 8 | $0.010957 / $0.010957 / $0.010955 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Writing | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| First * | Combined | 3 / 5 / 5 | 18 | $0.104516 / $0.059050 / — | 43.5% † | — | — |
| First * | Repair | 0 / 2 / 2 | 6 | — / $0.114353 / — | — | — | — |
| First * | Extraction | 1 / 1 / 1 | 4 | $0.022672 / $0.022672 / $0.022560 | 0.0% † | 0.5% † | 0.5% † |
| First * | Classification | 2 / 2 / 2 | 4 | $0.010967 / $0.010967 / $0.010963 | 0.0% † | 0.0% † | 0.0% † |
| First * | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Combined | 4 / 5 / 7 | 18 | $0.070155 / $0.064560 / $0.038249 | 8.0% | 45.5% | 40.8% |
| Second | Repair | 1 / 2 / 4 | 6 | $0.214226 / $0.128204 / $0.050338 | 40.2% | 76.5% | 60.7% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.022560 / $0.022560 / $0.022560 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 2 / 2 / 2 | 4 | $0.010947 / $0.010947 / $0.010947 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |

### Usage across all attempts

| Task | Setup | Metered calls | Missing charges | Fresh input | Cache reads | Cache writes | Output | Known USD with discount |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Combined | Manual | 89 | 0 | 30199 | 502332 | 0 | 15409 | $0.142068 |
| Combined | Read | 90 | 0 | 28674 | 509846 | 0 | 19883 | $0.159191 |
| Combined | Preview | 75 | 1 | 29768 | 406770 | 0 | 14211 | ≥ $0.127289 |
| Repair | Manual | 65 | 0 | 23247 | 381530 | 0 | 14113 | $0.117852 |
| Repair | Read | 66 | 0 | 21722 | 389044 | 0 | 18587 | $0.134974 |
| Repair | Preview | 51 | 1 | 17564 | 291220 | 0 | 12947 | ≥ $0.098474 |
| Extraction | Manual | 8 | 0 | 648 | 42016 | 0 | 642 | $0.007418 |
| Extraction | Read | 8 | 0 | 648 | 42016 | 0 | 642 | $0.007418 |
| Extraction | Preview | 8 | 0 | 5900 | 36764 | 0 | 614 | $0.012032 |
| Classification | Manual | 8 | 0 | 503 | 42019 | 0 | 326 | $0.006009 |
| Classification | Read | 8 | 0 | 503 | 42019 | 0 | 326 | $0.006009 |
| Classification | Preview | 8 | 0 | 503 | 42019 | 0 | 324 | $0.006001 |
| Writing | Manual | 8 | 0 | 5801 | 36767 | 0 | 328 | $0.010790 |
| Writing | Read | 8 | 0 | 5801 | 36767 | 0 | 328 | $0.010790 |
| Writing | Preview | 8 | 0 | 5801 | 36767 | 0 | 326 | $0.010782 |

### Matched first passes

Each cell counts **gains / losses** on the same project and repeat. Equal pass totals can hide regressions.

| Task | Manual → Read | Manual → Preview | Read → Preview |
| --- | ---: | ---: | ---: |
| Combined | 4 / 1 | 5 / 0 | 5 / 3 |
| Repair | 4 / 1 | 5 / 0 | 5 / 3 |
| Extraction | 0 / 0 | 0 / 0 | 0 / 0 |
| Classification | 0 / 0 | 0 / 0 | 0 / 0 |
| Writing | 0 / 0 | 0 / 0 | 0 / 0 |

### File reads and saves

Full reads count explicit full reads of the repair file, including rereads. A preview is timely if received by the call proposing the first accepted save. Calls to first save include that call and only trials with an accepted save. All model calls, including attempts without a save, enter costs above. Interrupted tool histories are unavailable.

| Repeat | Setup | Full reads | Previews received / sent | Timely previews | Attempts with a save | Calls to first save | All metered repair calls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 12 | 0 / 0 | 0 | 12 | 40 | 65 |
| Both | Read | 13 | 0 / 0 | 0 | 10 | 30 | 66 |
| Both | Preview | 2 | 11 / 11 | 10 | 10 | 26 | 51 |
| First | Manual | 6 | 0 / 0 | 0 | 6 | 21 | 34 |
| First | Read | 7 | 0 / 0 | 0 | 5 | 15 | 31 |
| First | Preview | 1 | 5 / 5 | 5 | 5 | 13 | 24 |
| Second | Manual | 6 | 0 / 0 | 0 | 6 | 19 | 31 |
| Second | Read | 6 | 0 / 0 | 0 | 5 | 15 | 35 |
| Second | Preview | 1 | 6 / 6 | 5 | 5 | 13 | 27 |

### Where the model calls went

Every metered repair call appears once. Before counts calls preceding the one that proposed the first accepted edit. Later includes verification and subsequent edit attempts. Calls on attempts with no successful save have their own column. Interrupted sessions lack a complete tool history, so their known calls stay unassigned.

| Repeat | Setup | Before | First edit | Later | No save | Unassigned |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 28 | 12 | 25 | 0 | 0 |
| Both | Read | 20 | 10 | 20 | 16 | 0 |
| Both | Preview | 16 | 10 | 18 | 6 | 1 |
| First | Manual | 15 | 6 | 13 | 0 | 0 |
| First | Read | 10 | 5 | 8 | 8 | 0 |
| First | Preview | 8 | 5 | 10 | 0 | 1 |
| Second | Manual | 13 | 6 | 12 | 0 | 0 |
| Second | Read | 10 | 5 | 12 | 8 | 0 |
| Second | Preview | 8 | 5 | 8 | 6 | 0 |

### Repair outcomes

Working code passes all ten tests. A passing final test report is a separate requirement. Starting reports can arrive with an approved listing or a read. The last column divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.

| Repeat | Setup | Manual checks | Starting reports seen / sent | First-save reports seen / sent | Passed public only | Working code | Passing final reports | Verified repairs | USD per working file |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 9 | 0 / 0 | 0 / 0 | 1 | 9 | 2 | 1 | $0.013095 |
| Both | Read | 3 | 12 / 12 | 10 / 10 | 2 | 4 | 6 | 4 | $0.033744 |
| Both | Preview | 3 | 11 / 11 | 10 / 10 | 1 | 7 | 7 | 6 | — |
| First | Manual | 5 | 0 / 0 | 0 / 0 | 1 | 4 | 1 | 0 | $0.016919 |
| First | Read | 1 | 6 / 6 | 5 / 5 | 1 | 2 | 3 | 2 | $0.034123 |
| First | Preview | 0 | 5 / 5 | 5 / 5 | 1 | 3 | 3 | 2 | — |
| Second | Manual | 4 | 0 / 0 | 0 / 0 | 0 | 5 | 1 | 1 | $0.010035 |
| Second | Read | 2 | 6 / 6 | 5 / 5 | 1 | 2 | 3 | 2 | $0.033365 |
| Second | Preview | 3 | 6 / 6 | 5 / 5 | 0 | 4 | 4 | 4 | $0.014363 |

### How much did verification depend on automatic reports?

Three repairs per repeat require a failed test before editing. We count automatic reports on those projects only when received in time for the first edit. The last column removes automatic reports from the same sessions and checks which verified repairs still have sufficient evidence. This cannot predict how the agent would have acted without feedback.

| Repeat | Setup | Timely automatic reports when required | Verified repairs | Still verified using manual reports |
| --- | --- | ---: | ---: | ---: |
| Both | Manual | — | 1 | 1 |
| Both | Read | 6 | 4 | 0 |
| Both | Preview | 4 | 6 | 0 |
| First | Manual | — | 0 | 0 |
| First | Read | 3 | 2 | 0 |
| First | Preview | 2 | 2 | 0 |
| Second | Manual | — | 1 | 1 |
| Second | Read | 3 | 2 | 0 |
| Second | Preview | 2 | 4 | 0 |

### Each repair by project number

These outcomes use the recorded final file. A working file can fail delivery because of missing test evidence or a session limit. An interruption leaves the final file ungraded.

| Project | Repeat | Manual | Read | Preview | Timely preview |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | No working fix | Verified | Interrupted | Unknown |
| 2 | 1 | Working only | Verified | No working fix | Yes |
| 3 | 1 | Working only | No working fix | Working only | Yes |
| 4 | 1 | Working only | No working fix | Verified | Yes |
| 5 | 1 | No working fix | No working fix | No working fix | Yes |
| 6 | 1 | Working only | No working fix | Verified | Yes |
| 1 | 2 | Working only | Verified | No working fix | No |
| 2 | 2 | Working only | No working fix | Verified | Yes |
| 3 | 2 | Verified | No working fix | Verified | Yes |
| 4 | 2 | Working only | Verified | Verified | Yes |
| 5 | 2 | No working fix | No working fix | No working fix | Yes |
| 6 | 2 | Working only | No working fix | Verified | Yes |

## Claude Code

### Discounted cache reads

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Read | Manual → Preview | Read → Preview |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 9 / 7 / 7 | 36 | $0.025546 / — / $0.032170 | — | -25.9% † | — |
| Both * | Repair | 3 / 1 / 1 | 12 | $0.057373 / — / $0.167396 | — | -191.8% † | — |
| Both * | Extraction | 2 / 2 / 2 | 8 | $0.010934 / $0.010934 / $0.010934 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Classification | 4 / 4 / 4 | 8 | $0.004538 / $0.004538 / $0.004538 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Writing | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| First * | Combined | 5 / 3 / 3 | 18 | $0.023055 / — / $0.039340 | — | -70.6% † | — |
| First * | Repair | 2 / 0 / 0 | 6 | $0.043195 / — / — | — | — | — |
| First * | Extraction | 1 / 1 / 1 | 4 | $0.010934 / $0.010934 / $0.010934 | 0.0% † | 0.0% † | 0.0% † |
| First * | Classification | 2 / 2 / 2 | 4 | $0.004538 / $0.004538 / $0.004538 | 0.0% † | 0.0% † | 0.0% † |
| First * | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Combined | 4 / 4 / 4 | 18 | $0.028659 / $0.024332 / $0.026792 | 15.1% | 6.5% | -10.1% |
| Second | Repair | 1 / 1 / 1 | 6 | $0.085729 / $0.068421 / $0.078262 | 20.2% | 8.7% | -14.4% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.010934 / $0.010934 / $0.010934 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 2 / 2 / 2 | 4 | $0.004537 / $0.004537 / $0.004537 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |

### All input at full price

| Repeat | Task | First passes | Attempts per setup | USD per pass | Manual → Read | Manual → Preview | Read → Preview |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: |
| Both * | Combined | 9 / 7 / 7 | 36 | $0.049527 / — / $0.057216 | — | -15.5% † | — |
| Both * | Repair | 3 / 1 / 1 | 12 | $0.126597 / — / $0.334555 | — | -164.3% † | — |
| Both * | Extraction | 2 / 2 / 2 | 8 | $0.014871 / $0.014871 / $0.014871 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Classification | 4 / 4 / 4 | 8 | $0.004576 / $0.004576 / $0.004576 | 0.0% † | 0.0% † | 0.0% † |
| Both * | Writing | 0 / 0 / 0 | 8 | — / — / — | — | — | — |
| First * | Combined | 5 / 3 / 3 | 18 | $0.044863 / — / $0.072507 | — | -61.6% † | — |
| First * | Repair | 2 / 0 / 0 | 6 | $0.095669 / — / — | — | — | — |
| First * | Extraction | 1 / 1 / 1 | 4 | $0.014871 / $0.014871 / $0.014871 | 0.0% † | 0.0% † | 0.0% † |
| First * | Classification | 2 / 2 / 2 | 4 | $0.004576 / $0.004576 / $0.004576 | 0.0% † | 0.0% † | 0.0% † |
| First * | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |
| Second | Combined | 4 / 4 / 4 | 18 | $0.055358 / $0.046800 / $0.045748 | 15.5% | 17.4% | 2.2% |
| Second | Repair | 1 / 1 / 1 | 6 | $0.188453 / $0.154222 / $0.150013 | 18.2% | 20.4% | 2.7% |
| Second | Extraction | 1 / 1 / 1 | 4 | $0.014871 / $0.014871 / $0.014871 | 0.0% | 0.0% | 0.0% |
| Second | Classification | 2 / 2 / 2 | 4 | $0.004576 / $0.004576 / $0.004576 | 0.0% | 0.0% | 0.0% |
| Second | Writing | 0 / 0 / 0 | 4 | — / — / — | — | — | — |

### Usage across all attempts

| Task | Setup | Metered calls | Missing charges | Fresh input | Cache reads | Cache writes | Output | Known USD with discount |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Combined | Manual | 112 | 0 | 103142 | 239816 | 0 | 25697 | $0.229912 |
| Combined | Read | 103 | 1 | 90176 | 191740 | 0 | 20143 | ≥ $0.189922 |
| Combined | Preview | 94 | 0 | 85700 | 194803 | 0 | 30002 | $0.225188 |
| Repair | Manual | 84 | 0 | 53433 | 230745 | 0 | 23903 | $0.172120 |
| Repair | Read | 75 | 1 | 40467 | 182669 | 0 | 18349 | ≥ $0.132130 |
| Repair | Preview | 66 | 0 | 35991 | 185732 | 0 | 28208 | $0.167396 |
| Extraction | Manual | 12 | 0 | 16848 | 8750 | 0 | 1036 | $0.021867 |
| Extraction | Read | 12 | 0 | 16848 | 8750 | 0 | 1036 | $0.021867 |
| Extraction | Preview | 12 | 0 | 16848 | 8750 | 0 | 1036 | $0.021867 |
| Classification | Manual | 8 | 0 | 16397 | 171 | 0 | 434 | $0.018150 |
| Classification | Read | 8 | 0 | 16397 | 171 | 0 | 434 | $0.018150 |
| Classification | Preview | 8 | 0 | 16397 | 171 | 0 | 434 | $0.018150 |
| Writing | Manual | 8 | 0 | 16464 | 150 | 0 | 324 | $0.017775 |
| Writing | Read | 8 | 0 | 16464 | 150 | 0 | 324 | $0.017775 |
| Writing | Preview | 8 | 0 | 16464 | 150 | 0 | 324 | $0.017775 |

### Matched first passes

Each cell counts **gains / losses** on the same project and repeat. Equal pass totals can hide regressions.

| Task | Manual → Read | Manual → Preview | Read → Preview |
| --- | ---: | ---: | ---: |
| Combined | 1 / 3 | 1 / 3 | 0 / 0 |
| Repair | 1 / 3 | 1 / 3 | 0 / 0 |
| Extraction | 0 / 0 | 0 / 0 | 0 / 0 |
| Classification | 0 / 0 | 0 / 0 | 0 / 0 |
| Writing | 0 / 0 | 0 / 0 | 0 / 0 |

### File reads and saves

Full reads count explicit full reads of the repair file, including rereads. A preview is timely if received by the call proposing the first accepted save. Calls to first save include that call and only trials with an accepted save. All model calls, including attempts without a save, enter costs above. Interrupted tool histories are unavailable.

| Repeat | Setup | Full reads | Previews received / sent | Timely previews | Attempts with a save | Calls to first save | All metered repair calls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 10 | 0 / 0 | 0 | 12 | 40 | 84 |
| Both | Read | 9 | 0 / 0 | 0 | 9 | 27 | 75 |
| Both | Preview | 1 | 12 / 12 | 12 | 12 | 39 | 66 |
| First | Manual | 5 | 0 / 0 | 0 | 6 | 20 | 42 |
| First | Read | 4 | 0 / 0 | 0 | 4 | 12 | 36 |
| First | Preview | 1 | 6 / 6 | 6 | 6 | 20 | 36 |
| Second | Manual | 5 | 0 / 0 | 0 | 6 | 20 | 42 |
| Second | Read | 5 | 0 / 0 | 0 | 5 | 15 | 39 |
| Second | Preview | 0 | 6 / 6 | 6 | 6 | 19 | 30 |

### Where the model calls went

Every metered repair call appears once. Before counts calls preceding the one that proposed the first accepted edit. Later includes verification and subsequent edit attempts. Calls on attempts with no successful save have their own column. Interrupted sessions lack a complete tool history, so their known calls stay unassigned.

| Repeat | Setup | Before | First edit | Later | No save | Unassigned |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 28 | 12 | 44 | 0 | 0 |
| Both | Read | 18 | 9 | 32 | 14 | 2 |
| Both | Preview | 27 | 12 | 27 | 0 | 0 |
| First | Manual | 14 | 6 | 22 | 0 | 0 |
| First | Read | 8 | 4 | 15 | 7 | 2 |
| First | Preview | 14 | 6 | 16 | 0 | 0 |
| Second | Manual | 14 | 6 | 22 | 0 | 0 |
| Second | Read | 10 | 5 | 17 | 7 | 0 |
| Second | Preview | 13 | 6 | 11 | 0 | 0 |

### Repair outcomes

Working code passes all ten tests. A passing final test report is a separate requirement. Starting reports can arrive with an approved listing or a read. The last column divides estimated repair spending with discounted cache reads by working files, regardless of missing test reports.

| Repeat | Setup | Manual checks | Starting reports seen / sent | First-save reports seen / sent | Passed public only | Working code | Passing final reports | Verified repairs | USD per working file |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both | Manual | 19 | 0 / 0 | 0 / 0 | 1 | 5 | 4 | 3 | $0.034424 |
| Both | Read | 5 | 9 / 9 | 9 / 9 | 2 | 2 | 3 | 1 | — |
| Both | Preview | 1 | 12 / 12 | 12 / 12 | 4 | 1 | 5 | 1 | $0.167396 |
| First | Manual | 9 | 0 / 0 | 0 / 0 | 0 | 3 | 2 | 2 | $0.028797 |
| First | Read | 2 | 4 / 4 | 4 / 4 | 1 | 1 | 1 | 0 | — |
| First | Preview | 1 | 6 / 6 | 6 / 6 | 2 | 0 | 2 | 0 | — |
| Second | Manual | 10 | 0 / 0 | 0 / 0 | 1 | 2 | 2 | 1 | $0.042864 |
| Second | Read | 3 | 5 / 5 | 5 / 5 | 1 | 1 | 2 | 1 | $0.068421 |
| Second | Preview | 0 | 6 / 6 | 6 / 6 | 2 | 1 | 3 | 1 | $0.078262 |

### How much did verification depend on automatic reports?

Three repairs per repeat require a failed test before editing. We count automatic reports on those projects only when received in time for the first edit. The last column removes automatic reports from the same sessions and checks which verified repairs still have sufficient evidence. This cannot predict how the agent would have acted without feedback.

| Repeat | Setup | Timely automatic reports when required | Verified repairs | Still verified using manual reports |
| --- | --- | ---: | ---: | ---: |
| Both | Manual | — | 3 | 3 |
| Both | Read | 5 | 1 | 0 |
| Both | Preview | 6 | 1 | 0 |
| First | Manual | — | 2 | 2 |
| First | Read | 2 | 0 | 0 |
| First | Preview | 3 | 0 | 0 |
| Second | Manual | — | 1 | 1 |
| Second | Read | 3 | 1 | 0 |
| Second | Preview | 3 | 1 | 0 |

### Each repair by project number

These outcomes use the recorded final file. A working file can fail delivery because of missing test evidence or a session limit. An interruption leaves the final file ungraded.

| Project | Repeat | Manual | Read | Preview | Timely preview |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | Working only | Working only | No working fix | Yes |
| 2 | 1 | No working fix | No working fix | No working fix | Yes |
| 3 | 1 | Verified | No working fix | No working fix | Yes |
| 4 | 1 | No working fix | No working fix | No working fix | Yes |
| 5 | 1 | No working fix | Interrupted | No working fix | Yes |
| 6 | 1 | Verified | No working fix | No working fix | Yes |
| 1 | 2 | Working only | Verified | Verified | Yes |
| 2 | 2 | No working fix | No working fix | No working fix | Yes |
| 3 | 2 | No working fix | No working fix | No working fix | Yes |
| 4 | 2 | No working fix | No working fix | No working fix | Yes |
| 5 | 2 | No working fix | No working fix | No working fix | Yes |
| 6 | 2 | Verified | No working fix | No working fix | Yes |
