# Test hints after a native edit

[Protocol and limitations](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/nearby.html#repairs) · [64 attempts](../../../docs/reporter/native-repairs.csv) · [Per-call counts](evidence.json)

Read each pair from the original project to the same project with the optional APE hook. Task tokens include fresh input, cache reads and writes, and output for every attempt. The prices are estimates. [Interrupted sessions](continuation.md) count as failed deliveries. Where usage is incomplete, the observed counts are lower bounds. First and eventual success counts coincide. An incomplete bill or zero passes leaves cost per success undefined.

## Codex

**Inconclusive.** Each round used the same eight repairs. Language slices combine both rounds and cover only two tasks apiece.

| Group | Tries each | First passes | Working code | Tokens | Original USD per pass | Hook on USD per pass | Discounted reads | Full price |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Both rounds | 16 | 0 → 0 | 0 → 0 | 678,976 → 746,637 | undefined | undefined | undefined | undefined |
| Round 1 | 8 | 0 → 0 | 0 → 0 | 321,381 → 374,789 | undefined | undefined | undefined | undefined |
| Round 2 | 8 | 0 → 0 | 0 → 0 | 357,595 → 371,848 | undefined | undefined | undefined | undefined |
| English | 4 | 0 → 0 | 0 → 0 | 187,192 → 213,969 | undefined | undefined | undefined | undefined |
| Spanish | 4 | 0 → 0 | 0 → 0 | 153,148 → 203,804 | undefined | undefined | undefined | undefined |
| French | 4 | 0 → 0 | 0 → 0 | 191,297 → 223,335 | undefined | undefined | undefined | undefined |
| Japanese | 4 | 0 → 0 | 0 → 0 | 147,339 → 105,529 | undefined | undefined | undefined | undefined |

Paired outcomes include 0 gained and 0 lost successes. A working fix can still miss delivery if the agent stops before seeing a passing check after the final edit.

| Setup | Charged calls | Fresh | Cache reads | Cache writes | Output | Known fees | Est. USD on observed usage | Est. total USD | Edits | Hints |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 93 | 21124 | 638764 | 0 | 19088 | $0.0000000 | $0.1613524 | $0.1613524 | 4 | 0 |
| nearby | 101 | 28008 | 696417 | 0 | 22212 | $0.0000000 | $0.1864977 | undefined | 4 | 3 |

| Setup | Completed | Exit | Limit | Invalid | Incomplete usage | Verified after edit | Correct delivery |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline | 11 | 0 | 1 | 4 | 0 | 0 | 0 |
| nearby | 9 | 0 | 5 | 1 | 1 | 0 | 0 |

## Claude Code

**Inconclusive.** Each round used the same eight repairs. Language slices combine both rounds and cover only two tasks apiece.

| Group | Tries each | First passes | Working code | Tokens | Original USD per pass | Hook on USD per pass | Discounted reads | Full price |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Both rounds | 16 | 3 → 3 | 4 → 4 | 341,675 → 305,840 | undefined | undefined | undefined | undefined |
| Round 1 | 8 | 1 → 1 | 2 → 2 | 171,098 → 168,385 | undefined | undefined | undefined | undefined |
| Round 2 | 8 | 2 → 2 | 2 → 2 | 170,577 → 137,455 | undefined | undefined | undefined | undefined |
| English | 4 | 0 → 0 | 0 → 0 | 80,801 → 66,195 | undefined | undefined | undefined | undefined |
| Spanish | 4 | 2 → 2 | 2 → 2 | 99,720 → 77,954 | $0.0223078 | $0.0177203 | 20.56% less | 22.89% less |
| French | 4 | 0 → 0 | 0 → 0 | 107,706 → 94,505 | undefined | undefined | undefined | undefined |
| Japanese | 4 | 1 → 1 | 2 → 2 | 53,448 → 67,186 | undefined | undefined | undefined | undefined |

Paired outcomes include 0 gained and 0 lost successes. A working fix can still miss delivery if the agent stops before seeing a passing check after the final edit.

| Setup | Charged calls | Fresh | Cache reads | Cache writes | Output | Known fees | Est. USD on observed usage | Est. total USD | Edits | Hints |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 97 | 52930 | 270425 | 0 | 18320 | $0.0000000 | $0.1532525 | undefined | 13 | 0 |
| nearby | 89 | 52436 | 237668 | 0 | 15736 | $0.0000000 | $0.1391468 | undefined | 11 | 11 |

| Setup | Completed | Exit | Limit | Invalid | Incomplete usage | Verified after edit | Correct delivery |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline | 11 | 0 | 2 | 0 | 3 | 3 | 3 |
| nearby | 12 | 0 | 0 | 0 | 4 | 3 | 3 |

Verification checks only the three public cases. Working code must also pass the eight hidden checks. Both are required along with a completed response. A hint can appear more than once per task. No failures or internal corrections were removed.
