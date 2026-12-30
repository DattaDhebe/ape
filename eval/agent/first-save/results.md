# From first save to verified delivery

[Protocol and limitations](README.md) · [Replay a pair](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) · [32 attempts as CSV](../../../docs/reporter/first-save.csv) · [Per-call usage](evidence.json)

Read each pair as original → editor guide. Four repairs, each attempted twice in a fresh session per setup. Each language has one distinct task. The same 11 checks grade the first and final saved file after the client exits. No save fails both grades. Delivery also requires a completed response and a passing project check received after the last change. Each session counts once, so first-attempt accuracy and eventual success coincide.

Tokens include every known input, cache read, cache write and output, including failures. Money values are estimates in USD. Totals with missing usage are lower bounds. Incomplete usage or zero deliveries leaves cost per delivery undefined. Savings compare the cost per delivery at each cache price. Unmatched openings or inconsistent rounds disqualify a target claim.

## Codex

**Inconclusive.** 8 of 8 pairs had matching opening inputs. The guide gained 0 deliveries and lost 2.

| Group | Attempts each | Saved | First fix passed | Final fix passed | Delivered | Known tokens |
|---|---:|---:|---:|---:|---:|---:|
| Both rounds | 8 | 6 → 5 | 6 → 5 | 6 → 5 | 6 → 4 | 319,339 → 367,643 |
| Round 1 | 4 | 3 → 3 | 3 → 3 | 3 → 3 | 3 → 2 | 154,691 → 210,598 |
| Round 2 | 4 | 3 → 2 | 3 → 2 | 3 → 2 | 3 → 2 | 164,648 → 157,045 |
| English | 2 | 2 → 2 | 2 → 2 | 2 → 2 | 2 → 2 | 83,731 → 84,040 |
| Spanish | 2 | 1 → 1 | 1 → 1 | 1 → 1 | 1 → 1 | 70,506 → 86,967 |
| French | 2 | 2 → 2 | 2 → 2 | 2 → 2 | 2 → 1 | 85,063 → 105,122 |
| Japanese | 2 | 1 → 0 | 1 → 0 | 1 → 0 | 1 → 0 | 80,039 → 91,514 |

### Estimated cost per delivery

Each price includes all failed attempts. Both setups have zero paid setup calls and zero tool charges. Setup is allocated over 200 uses.

| Group | Original | Guide | Discounted reads | Original, full price | Guide, full price | Full-price reads |
|---|---:|---:|---:|---:|---:|---:|
| Both rounds | $0.0111572 | $0.0220194 | 97.36% more | $0.0557482 | $0.0987372 | 77.11% more |
| Round 1 | $0.0103768 | $0.0258629 | 149.24% more | $0.0536227 | $0.1139990 | 112.59% more |
| Round 2 | $0.0119377 | $0.0181760 | 52.26% more | $0.0578737 | $0.0834755 | 44.24% more |
| English | $0.0091275 | $0.0091365 | 0.10% more | $0.0430850 | $0.0432020 | 0.27% more |
| Spanish | $0.0125655 | $0.0186219 | 48.20% more | $0.0741210 | $0.0938250 | 26.58% more |
| French | $0.0069130 | $0.0229970 | 232.67% more | $0.0441770 | $0.1138520 | 157.72% more |
| Japanese | $0.0222968 | undefined | undefined | $0.0858440 | undefined | undefined |

| Setup | Forwarded | Metered | Refused locally | Fresh | Read | Write | Output | Known USD | Known USD, full |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 45 | 45 | 0 | 17016 | 297273 | 0 | 5050 | $0.0669433 | $0.3344890 |
| guide | 50 | 50 | 3 | 17573 | 340968 | 0 | 9102 | $0.0880778 | $0.3949490 |

### Where sessions changed

Reads count sessions with the complete result in a forwarded request. Both before save includes sessions that read both files but never saved. An editor call can fail to change the source. Recovery and regression compare the first saved grade with the final one within a session.

| Setup | Source read | Test read | Both before save | Guide shown | Editor calls | Saved changes | Sessions with revisions |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline | 8 | 8 | 8 | 0 | 6 | 6 | 0 |
| guide | 8 | 8 | 8 | 8 | 5 | 5 | 0 |

| Setup | No save | Recovered | Regressed | Passing check received | Delivered |
|---|---:|---:|---:|---:|---:|
| baseline | 2 | 0 | 0 | 6 | 6 |
| guide | 3 | 0 | 0 | 4 | 4 |

| Setup | Completed | Exit | Limit | Invalid | Missing usage |
|---|---:|---:|---:|---:|---:|
| baseline | 8 | 0 | 0 | 0 | 0 |
| guide | 5 | 0 | 3 | 0 | 0 |

### Spend on failed attempts

These descriptive subsets overlap. Never add them to the totals. Costs use observed usage and discounted cache reads. Pre-save checks count model calls requesting just the check tool before a first save, including sessions without a save. They can include unsuccessful requests.

| Setup | Known USD on failures | Share of spend | Pre-save checks | USD on these calls |
|---|---:|---:|---:|---:|
| baseline | $0.0115917 | 17.3% | 1 | $0.0026784 |
| guide | $0.0561150 | 63.7% | 11 | $0.0298022 |

### Variation with the same setup

Each difference counts tasks whose outcome changed between rounds. Task order and cache history also changed. The final two columns restrict the comparison to tasks saved in both rounds.

| Setup | Tasks | Save differed | First grade differed | Final grade differed | Delivery differed | Saved twice | First differed among these | Final differed among these |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 4 | 2 | 2 | 2 | 2 | 2 | 0 | 0 |
| guide | 4 | 1 | 1 | 1 | 2 | 2 | 0 | 0 |

## Claude Code

**Below target.** 8 of 8 pairs had matching opening inputs. The guide gained 2 deliveries and lost 2.

| Group | Attempts each | Saved | First fix passed | Final fix passed | Delivered | Known tokens |
|---|---:|---:|---:|---:|---:|---:|
| Both rounds | 8 | 6 → 8 | 6 → 8 | 6 → 8 | 6 → 6 | 163,072 → 139,256 |
| Round 1 | 4 | 3 → 4 | 3 → 4 | 3 → 4 | 3 → 3 | 81,556 → 69,736 |
| Round 2 | 4 | 3 → 4 | 3 → 4 | 3 → 4 | 3 → 3 | 81,516 → 69,520 |
| English | 2 | 2 → 2 | 2 → 2 | 2 → 2 | 2 → 2 | 31,169 → 31,428 |
| Spanish | 2 | 2 → 2 | 2 → 2 | 2 → 2 | 2 → 0 | 44,250 → 42,800 |
| French | 2 | 0 → 2 | 0 → 2 | 0 → 2 | 0 → 2 | 49,150 → 26,174 |
| Japanese | 2 | 2 → 2 | 2 → 2 | 2 → 2 | 2 → 2 | 38,503 → 38,854 |

### Estimated cost per delivery

Each price includes all failed attempts. Both setups have zero paid setup calls and zero tool charges. Setup is allocated over 200 uses.

| Group | Original | Guide | Discounted reads | Original, full price | Guide, full price | Full-price reads |
|---|---:|---:|---:|---:|---:|---:|
| Both rounds | $0.0105941 | $0.0104385 | 1.47% less | $0.0302882 | $0.0264793 | 12.58% less |
| Round 1 | $0.0105880 | $0.0104728 | 1.09% less | $0.0302893 | $0.0265393 | 12.38% less |
| Round 2 | $0.0106001 | $0.0104041 | 1.85% less | $0.0302870 | $0.0264193 | 12.77% less |
| English | $0.0065226 | $0.0065721 | 0.76% more | $0.0173095 | $0.0174360 | 0.73% more |
| Spanish | $0.0071007 | undefined | undefined | $0.0237300 | undefined | undefined |
| French | undefined | $0.0064876 | undefined | undefined | $0.0148810 | undefined |
| Japanese | $0.0071974 | $0.0072807 | 1.16% more | $0.0210470 | $0.0212420 | 0.93% more |

| Setup | Forwarded | Metered | Refused locally | Fresh | Read | Write | Output | Known USD | Known USD, full |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 50 | 50 | 0 | 25559 | 131294 | 0 | 6219 | $0.0635644 | $0.1817290 |
| guide | 42 | 42 | 0 | 25777 | 106939 | 0 | 6540 | $0.0626309 | $0.1588760 |

### Where sessions changed

Reads count sessions with the complete result in a forwarded request. Both before save includes sessions that read both files but never saved. An editor call can fail to change the source. Recovery and regression compare the first saved grade with the final one within a session.

| Setup | Source read | Test read | Both before save | Guide shown | Editor calls | Saved changes | Sessions with revisions |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline | 8 | 4 | 4 | 0 | 6 | 6 | 0 |
| guide | 8 | 4 | 4 | 8 | 8 | 8 | 0 |

| Setup | No save | Recovered | Regressed | Passing check received | Delivered |
|---|---:|---:|---:|---:|---:|
| baseline | 2 | 0 | 0 | 6 | 6 |
| guide | 0 | 0 | 0 | 6 | 6 |

| Setup | Completed | Exit | Limit | Invalid | Missing usage |
|---|---:|---:|---:|---:|---:|
| baseline | 8 | 0 | 0 | 0 | 0 |
| guide | 8 | 0 | 0 | 0 | 0 |

### Spend on failed attempts

These descriptive subsets overlap. Never add them to the totals. Costs use observed usage and discounted cache reads. Pre-save checks count model calls requesting just the check tool before a first save, including sessions without a save. They can include unsuccessful requests.

| Setup | Known USD on failures | Share of spend | Pre-save checks | USD on these calls |
|---|---:|---:|---:|---:|
| baseline | $0.0219232 | 34.5% | 6 | $0.0078966 |
| guide | $0.0219500 | 35.0% | 2 | $0.0027622 |

### Variation with the same setup

Each difference counts tasks whose outcome changed between rounds. Task order and cache history also changed. The final two columns restrict the comparison to tasks saved in both rounds.

| Setup | Tasks | Save differed | First grade differed | Final grade differed | Delivery differed | Saved twice | First differed among these | Final differed among these |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 4 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| guide | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
