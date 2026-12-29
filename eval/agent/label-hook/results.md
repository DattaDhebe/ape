# Single-label requests with the native project hook

[Method](README.md) · [Filter results and try the local selector](https://dattadhebe.github.io/ape/languages/label-hook.html) · [192 attempts as CSV](../../../docs/languages/label-hook.csv)

Arrows show original → hook. Each pair uses the same request, client and round. First and eventual pass counts coincide. Selected counts requests that actually received the reminder in the hook setup. All other requests remain in the denominator. Gains and losses compare individual tasks.

Estimated USD includes all attempts at discounted cache rates. Savings compare cost per success. Negative savings mean a higher cost. Full price charges the fresh input rate for every input token on the same calls. A dash marks an undefined price or saving. A ≥ marks known minimum usage. A † marks an inconclusive result from missing costs, interrupted cache history or inconsistent decisions across rounds. The separate selector check must also pass.

## First passes, usage and cost

| Client | Language | Round | Pairs | Selected | Passes | Lost / gained | Tokens | Spend | USD per success | Savings | Full price |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | Both | 48 | 6 | 20 → 20 | 0 / 0 | 254,864 → 255,010 | $0.0398528 → $0.0457828 | $0.0019926 → $0.0022891 | -14.88% | 0.02% |
| Codex | All | 1 | 24 | 3 | 10 → 10 | 0 / 0 | 127,432 → 127,505 | $0.0199264 → $0.0228914 | $0.0019926 → $0.0022891 | -14.88% | 0.02% |
| Codex | All | 2 | 24 | 3 | 10 → 10 | 0 / 0 | 127,432 → 127,505 | $0.0199264 → $0.0228914 | $0.0019926 → $0.0022891 | -14.88% | 0.02% |
| Codex | English | Both | 16 | 4 | 4 → 4 | 0 / 0 | 84,728 → 84,804 | $0.0147500 → $0.0170244 | $0.0036875 → $0.0042561 | -15.42% | 0.14% |
| Codex | English | 1 | 8 | 2 | 2 → 2 | 0 / 0 | 42,364 → 42,402 | $0.0097276 → $0.0108648 | $0.0048638 → $0.0054324 | -11.69% | 0.14% |
| Codex | English | 2 | 8 | 2 | 2 → 2 | 0 / 0 | 42,364 → 42,402 | $0.0050224 → $0.0061596 | $0.0025112 → $0.0030798 | -22.64% | 0.14% |
| Codex | Spanish | Both | 16 | 0 | 10 → 10 | 0 / 0 | 85,068 → 85,068 | $0.0101868 → $0.0119796 | $0.0010187 → $0.0011980 | -17.60% | 0.00% |
| Codex | Spanish | 1 | 8 | 0 | 5 → 5 | 0 / 0 | 42,534 → 42,534 | $0.0050934 → $0.0062886 | $0.0010187 → $0.0012577 | -23.47% | 0.00% |
| Codex | Spanish | 2 | 8 | 0 | 5 → 5 | 0 / 0 | 42,534 → 42,534 | $0.0050934 → $0.0056910 | $0.0010187 → $0.0011382 | -11.73% | 0.00% |
| Codex | French | Both | 16 | 2 | 6 → 6 | 0 / 0 | 85,068 → 85,138 | $0.0149160 → $0.0167788 | $0.0024860 → $0.0027965 | -12.49% | -0.08% |
| Codex | French | 1 | 8 | 1 | 3 → 3 | 0 / 0 | 42,534 → 42,569 | $0.0051054 → $0.0057380 | $0.0017018 → $0.0019127 | -12.39% | -0.08% |
| Codex | French | 2 | 8 | 1 | 3 → 3 | 0 / 0 | 42,534 → 42,569 | $0.0098106 → $0.0110408 | $0.0032702 → $0.0036803 | -12.54% | -0.08% |
| Claude Code | All | Both | 48 | 6 | 24 → 24 | 0 / 0 | 99,082 → 99,334 | $0.1003720 → $0.1006240 | $0.0041822 → $0.0041927 | -0.25% | -0.25% |
| Claude Code | All | 1 | 24 | 3 | 12 → 12 | 0 / 0 | 49,534 → 49,660 | $0.0501580 → $0.0502840 | $0.0041798 → $0.0041903 | -0.25% | -0.25% |
| Claude Code | All | 2 | 24 | 3 | 12 → 12 | 0 / 0 | 49,548 → 49,674 | $0.0502140 → $0.0503400 | $0.0041845 → $0.0041950 | -0.25% | -0.25% |
| Claude Code | English | Both | 16 | 4 | 4 → 4 | 0 / 0 | 32,734 → 32,902 | $0.0330700 → $0.0332380 | $0.0082675 → $0.0083095 | -0.51% | -0.50% |
| Claude Code | English | 1 | 8 | 2 | 2 → 2 | 0 / 0 | 16,360 → 16,444 | $0.0165160 → $0.0166000 | $0.0082580 → $0.0083000 | -0.51% | -0.50% |
| Claude Code | English | 2 | 8 | 2 | 2 → 2 | 0 / 0 | 16,374 → 16,458 | $0.0165540 → $0.0166380 | $0.0082770 → $0.0083190 | -0.51% | -0.50% |
| Claude Code | Spanish | Both | 16 | 0 | 10 → 10 | 0 / 0 | 33,046 → 33,046 | $0.0331300 → $0.0331300 | $0.0033130 → $0.0033130 | 0.00% | 0.00% |
| Claude Code | Spanish | 1 | 8 | 0 | 5 → 5 | 0 / 0 | 16,523 → 16,523 | $0.0165650 → $0.0165650 | $0.0033130 → $0.0033130 | 0.00% | 0.00% |
| Claude Code | Spanish | 2 | 8 | 0 | 5 → 5 | 0 / 0 | 16,523 → 16,523 | $0.0165650 → $0.0165650 | $0.0033130 → $0.0033130 | 0.00% | 0.00% |
| Claude Code | French | Both | 16 | 2 | 10 → 10 | 0 / 0 | 33,302 → 33,386 | $0.0341720 → $0.0342560 | $0.0034172 → $0.0034256 | -0.25% | -0.24% |
| Claude Code | French | 1 | 8 | 1 | 5 → 5 | 0 / 0 | 16,651 → 16,693 | $0.0170770 → $0.0171190 | $0.0034154 → $0.0034238 | -0.25% | -0.24% |
| Claude Code | French | 2 | 8 | 1 | 5 → 5 | 0 / 0 | 16,651 → 16,693 | $0.0170950 → $0.0171370 | $0.0034190 → $0.0034274 | -0.25% | -0.24% |

## Which requests could change?

The next table separates matches from silence within the same paired run. The last column assumes all missed answers on selected attempts became correct at exactly the original spend, with all other answers unchanged. It measures how much accuracy alone could help under those assumptions. This bound is hypothetical.

| Client | Selected | Passes on selected | Passes on unchanged | Selected misses | Savings at fixed spend |
|---|---:|---:|---:|---:|---:|
| Codex | 6 | 4 → 4 | 16 → 16 | 2 | 9.09% |
| Claude Code | 6 | 4 → 4 | 20 → 20 | 2 | 7.69% |

## Cost on requests without a reminder

Each row includes only pairs where the hook stayed silent. These requests shared a cache with other requests in the same block. A change in their estimated spend can reflect earlier inputs. All prices include failed answers.

| Client | Pairs | Estimated USD with discounted reads | Estimated USD at full input price |
|---|---:|---:|---:|
| Codex | 42 | $0.0312788 → $0.0342668 | $0.2241920 → $0.2241920 |
| Claude Code | 42 | $0.0881252 → $0.0881252 | $0.0889100 → $0.0889100 |

## Failure categories

Each attempt belongs to exactly one category from Correct through Incomplete. Wrong means another valid option. Wrapped replies have a single recognized Markdown wrapper. Other includes prose, wrong case and unrecognized answers. Missing usage is a subset of incomplete sessions.

| Client | Language | Setup | Attempts | Correct | Wrong | Wrapped correct | Wrapped wrong | Other | Incomplete | Missing usage |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | All | Original | 48 | 20 | 8 | 2 | 0 | 18 | 0 | 0 |
| Codex | All | Hook | 48 | 20 | 10 | 2 | 0 | 16 | 0 | 0 |
| Codex | English | Original | 16 | 4 | 2 | 0 | 0 | 10 | 0 | 0 |
| Codex | English | Hook | 16 | 4 | 4 | 0 | 0 | 8 | 0 | 0 |
| Codex | Spanish | Original | 16 | 10 | 2 | 2 | 0 | 2 | 0 | 0 |
| Codex | Spanish | Hook | 16 | 10 | 2 | 2 | 0 | 2 | 0 | 0 |
| Codex | French | Original | 16 | 6 | 4 | 0 | 0 | 6 | 0 | 0 |
| Codex | French | Hook | 16 | 6 | 4 | 0 | 0 | 6 | 0 | 0 |
| Claude Code | All | Original | 48 | 24 | 10 | 0 | 0 | 14 | 0 | 0 |
| Claude Code | All | Hook | 48 | 24 | 10 | 0 | 0 | 14 | 0 | 0 |
| Claude Code | English | Original | 16 | 4 | 4 | 0 | 0 | 8 | 0 | 0 |
| Claude Code | English | Hook | 16 | 4 | 4 | 0 | 0 | 8 | 0 | 0 |
| Claude Code | Spanish | Original | 16 | 10 | 4 | 0 | 0 | 2 | 0 | 0 |
| Claude Code | Spanish | Hook | 16 | 10 | 4 | 0 | 0 | 2 | 0 | 0 |
| Claude Code | French | Original | 16 | 10 | 2 | 0 | 0 | 4 | 0 | 0 |
| Claude Code | French | Hook | 16 | 10 | 2 | 0 | 0 | 4 | 0 | 0 |
