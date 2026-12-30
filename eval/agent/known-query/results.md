# Repeated record lookups

[Method and limitations](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/fields/#repeat-lookup) · [CSV](../../../docs/fields/known-query.csv) · [Per-call usage](evidence.json)

Read each pair as client alone → APE with fallback to the same client. The owner approved one example per project. Half the test requests kept that wording with a different ID. Other requests changed the wording or requested fields. The full set decides the result. Subsets describe where calls went. Each language has one distinct project.

A pass requires a source read and one raw JSON object containing exactly the requested keys and typed values. A local hit uses no model calls. First and eventual successes coincide because every request gets one attempt. All counts include failures. Money values are estimates in USD. Unknown charges or zero passes make cost per correct answer undefined. A missing meter also turns usage totals into lower bounds.

## Codex

**Inconclusive.** 32 matched pairs. 16 gained passes and 0 lost passes. The owner-approved path answered 16 locally with 0 incorrect answers.

| Group | Tries each | Source seen | Correct | Gained | Lost | Model calls | Known tokens |
|---|---:|---:|---:|---:|---:|---:|---:|
| All | 32 | 11 → 23 | 0 → 16 | 16 | 0 | 54 → 30 | 294,152 → 163,840 |
| Round 1 | 16 | 5 → 11 | 0 → 8 | 8 | 0 | 26 → 14 | 141,434 → 76,325 |
| Round 2 | 16 | 6 → 12 | 0 → 8 | 8 | 0 | 28 → 16 | 152,718 → 87,515 |
| Same wording | 16 | 4 → 16 | 0 → 16 | 16 | 0 | 24 → 0 | 130,357 → 0 |
| Changed request | 16 | 7 → 7 | 0 → 0 | 0 | 0 | 30 → 30 | 163,795 → 163,840 |
| English | 8 | 2 → 6 | 0 → 4 | 4 | 0 | 12 → 8 | 65,028 → 43,624 |
| Spanish | 8 | 8 → 7 | 0 → 4 | 4 | 0 | 24 → 10 | 132,330 → 54,860 |
| French | 8 | 0 → 4 | 0 → 4 | 4 | 0 | 8 → 4 | 42,904 → 21,559 |
| Japanese | 8 | 1 → 6 | 0 → 4 | 4 | 0 | 10 → 8 | 53,890 → 43,797 |

### Cost per correct extraction

Each estimate divides all spend by correct answers. A zero in the local column means the host answered the entire group without paid calls. Rates per million tokens are $1 fresh, $4 generated, $1.25 cache write and either $0.10 or $1 cache read. Setup over 200 uses and local tools have no provider fees.

| Group | Baseline | With APE | Change | Baseline, full reads | APE, full reads | Change, full reads |
|---|---:|---:|---:|---:|---:|---:|
| All | undefined | $0.0040341 | undefined | undefined | $0.0106169 | undefined |
| Round 1 | undefined | $0.0039190 | undefined | undefined | $0.0098969 | undefined |
| Round 2 | undefined | $0.0041493 | undefined | undefined | $0.0113369 | undefined |
| Same wording | undefined | $0.0000000 | undefined | undefined | $0.0000000 | undefined |
| Changed request | undefined | undefined | undefined | undefined | undefined | undefined |
| English | undefined | $0.0041071 | undefined | undefined | $0.0112765 | undefined |
| Spanish | undefined | $0.0045487 | undefined | undefined | $0.0141515 | undefined |
| French | undefined | $0.0033514 | undefined | undefined | $0.0057130 | undefined |
| Japanese | undefined | $0.0041292 | undefined | undefined | $0.0113265 | undefined |

### Metered usage and failures

| Setup | Fresh input | Cache read | Cache write | Generated | Known USD | Known USD, full reads |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 46649 | 243960 | 0 | 3543 | $0.0852170 | $0.3047810 |
| local | 44803 | 117027 | 0 | 2010 | $0.0645457 | $0.1698700 |

| Setup | Complete | Exit | Limit | Unknown usage | Failed | Success changed between repeats |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 32 | 0 | 0 | 0 | 32 | 0/16 |
| local | 32 | 0 | 0 | 0 | 16 | 0/16 |

## Claude Code

**Reached 50%.** 32 matched pairs. 16 gained passes and 0 lost passes. The owner-approved path answered 16 locally with 0 incorrect answers.

| Group | Tries each | Source seen | Correct | Gained | Lost | Model calls | Known tokens |
|---|---:|---:|---:|---:|---:|---:|---:|
| All | 32 | 19 → 21 | 2 → 18 | 16 | 0 | 70 → 26 | 155,295 → 56,916 |
| Round 1 | 16 | 10 → 11 | 1 → 9 | 8 | 0 | 36 → 14 | 79,823 → 30,840 |
| Round 2 | 16 | 9 → 10 | 1 → 9 | 8 | 0 | 34 → 12 | 75,472 → 26,076 |
| Same wording | 16 | 14 → 16 | 0 → 16 | 16 | 0 | 44 → 0 | 98,429 → 0 |
| Changed request | 16 | 5 → 5 | 2 → 2 | 0 | 0 | 26 → 26 | 56,866 → 56,916 |
| English | 8 | 6 → 6 | 2 → 6 | 4 | 0 | 20 → 8 | 44,177 → 17,456 |
| Spanish | 8 | 4 → 4 | 0 → 4 | 4 | 0 | 16 → 4 | 36,117 → 8,610 |
| French | 8 | 3 → 5 | 0 → 4 | 4 | 0 | 14 → 6 | 31,477 → 13,502 |
| Japanese | 8 | 6 → 6 | 0 → 4 | 4 | 0 | 20 → 8 | 43,524 → 17,348 |

### Cost per correct extraction

Each estimate divides all spend by correct answers. A zero in the local column means the host answered the entire group without paid calls. Rates per million tokens are $1 fresh, $4 generated, $1.25 cache write and either $0.10 or $1 cache read. Setup over 200 uses and local tools have no provider fees.

| Group | Baseline | With APE | Change | Baseline, full reads | APE, full reads | Change, full reads |
|---|---:|---:|---:|---:|---:|---:|
| All | $0.0448405 | $0.0024303 | 94.58% less | $0.0843330 | $0.0034897 | 95.86% less |
| Round 1 | $0.0451259 | $0.0024938 | 94.47% less | $0.0864530 | $0.0037710 | 95.64% less |
| Round 2 | $0.0445552 | $0.0023668 | 94.69% less | $0.0822130 | $0.0032083 | 96.10% less |
| Same wording | undefined | $0.0000000 | undefined | undefined | $0.0000000 | undefined |
| Changed request | $0.0217360 | $0.0218728 | 0.63% more | $0.0313070 | $0.0314070 | 0.32% more |
| English | $0.0107889 | $0.0019033 | 82.36% less | $0.0237205 | $0.0031573 | 86.69% less |
| Spanish | undefined | $0.0024941 | undefined | undefined | $0.0025035 | undefined |
| French | undefined | $0.0028927 | undefined | undefined | $0.0038825 | undefined |
| Japanese | undefined | $0.0026947 | undefined | undefined | $0.0045815 | undefined |

### Metered usage and failures

| Setup | Fresh input | Cache read | Cache write | Generated | Known USD | Known USD, full reads |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 63077 | 87761 | 0 | 4457 | $0.0896811 | $0.1686660 |
| local | 33763 | 21187 | 0 | 1966 | $0.0437457 | $0.0628140 |

| Setup | Complete | Exit | Limit | Unknown usage | Failed | Success changed between repeats |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 32 | 0 | 0 | 0 | 30 | 0/16 |
| local | 32 | 0 | 0 | 0 | 14 | 0/16 |
