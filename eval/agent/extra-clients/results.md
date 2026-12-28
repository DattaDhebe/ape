# Short requests in three additional coding clients

[Methods and scope](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/feedback.html#other-agents) · [All 72 attempts](../../../docs/reporter/clients.csv)

Original project → APE guide. Each row pools two rounds unless the column specifies a round. The language rows cover different tasks. Cost per success includes failed calls. Each client made one cold call per attempt. Negative savings mean higher estimated cost. A dash means there were no successes in at least one setup. A dagger (†) marks an undefined or inconsistent comparison across rounds.

## OpenCode

| Scope | Pairs | Passes | Lost / gained | Tokens | Est. USD | USD per pass | Saved per pass | Round 1 / 2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all | 12 | 6 → 6 | 0 / 0 | 74,394 → 75,406 | $0.075036 → $0.076048 | $0.012506 → $0.012675 | -1.3% | -1.3% / -1.4% |
| extraction | 6 | 2 → 2 | 0 / 0 | 37,284 → 37,792 | $0.037866 → $0.038374 | $0.018933 → $0.019187 | -1.3% | -1.4% / -1.3% |
| classification | 6 | 4 → 4 | 0 / 0 | 37,110 → 37,614 | $0.037170 → $0.037674 | $0.009293 → $0.009418 | -1.4% | -1.3% / -1.4% |
| en | 4 | 2 → 2 | 0 / 0 | 24,762 → 25,098 | $0.025008 → $0.025344 | $0.012504 → $0.012672 | -1.3% | -1.3% / -1.4% |
| es | 4 | 2 → 2 | 0 / 0 | 24,818 → 25,150 | $0.025034 → $0.025366 | $0.012517 → $0.012683 | -1.3% | -1.3% / -1.3% |
| fr | 4 | 2 → 2 | 0 / 0 | 24,814 → 25,158 | $0.024994 → $0.025338 | $0.012497 → $0.012669 | -1.4% | -1.4% / -1.3% |

## Pi

| Scope | Pairs | Passes | Lost / gained | Tokens | Est. USD | USD per pass | Saved per pass | Round 1 / 2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all | 12 | 8 → 9 | 0 / 1 | 7,022 → 8,035 | $0.007562 → $0.008602 | $0.000945 → $0.000956 | -1.1% | 8.5% / -13.2% |
| extraction | 6 | 4 → 5 | 0 / 1 | 3,588 → 4,107 | $0.004068 → $0.004614 | $0.001017 → $0.000923 | 9.3% | 23.7% / -12.4% |
| classification | 6 | 4 → 4 | 0 / 0 | 3,434 → 3,928 | $0.003494 → $0.003988 | $0.000874 → $0.000997 | -14.1% | -14.2% / -14.1% |
| en | 4 | 4 → 4 | 0 / 0 | 2,308 → 2,644 | $0.002530 → $0.002866 | $0.000633 → $0.000717 | -13.3% | -13.3% / -13.3% |
| es | 4 | 4 → 4 | 0 / 0 | 2,358 → 2,694 | $0.002550 → $0.002886 | $0.000638 → $0.000722 | -13.2% | -13.4% / -13.0% |
| fr | 4 | 0 → 1 | 0 / 1 | 2,356 → 2,697 | $0.002482 → $0.002850 | — → $0.002850 | — † | — / — |

## Qwen Code

| Scope | Pairs | Passes | Lost / gained | Tokens | Est. USD | USD per pass | Saved per pass | Round 1 / 2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all | 12 | 10 → 10 | 0 / 0 | 38,516 → 39,662 | $0.039080 → $0.040226 | $0.003908 → $0.004023 | -2.9% | -2.9% / -3.0% |
| extraction | 6 | 6 → 6 | 0 / 0 | 19,342 → 19,920 | $0.019846 → $0.020424 | $0.003308 → $0.003404 | -2.9% | -2.9% / -3.0% |
| classification | 6 | 4 → 4 | 0 / 0 | 19,174 → 19,742 | $0.019234 → $0.019802 | $0.004809 → $0.004951 | -3.0% | -2.9% / -3.0% |
| en | 4 | 4 → 4 | 0 / 0 | 12,804 → 13,184 | $0.013026 → $0.013406 | $0.003256 → $0.003351 | -2.9% | -2.9% / -3.0% |
| es | 4 | 4 → 4 | 0 / 0 | 12,840 → 13,226 | $0.013002 → $0.013388 | $0.003250 → $0.003347 | -3.0% | -3.0% / -3.0% |
| fr | 4 | 2 → 2 | 0 / 0 | 12,872 → 13,252 | $0.013052 → $0.013432 | $0.006526 → $0.006716 | -2.9% | -2.9% / -2.9% |
