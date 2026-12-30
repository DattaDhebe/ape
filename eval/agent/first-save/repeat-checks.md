# How often was a second check requested before any save?

[Method](README.md) · [Per-call evidence](evidence.json) · [All trial outcomes](results.md)

Both rounds of the original setup are included, with all failed attempts. Each session counts once. A second check can follow other calls. Consecutive means at least two adjacent check actions before the first confirmed save. Sessions without a save remain eligible throughout.

| Client | Matched attempts | Failed attempts | Check calls before save | Sessions with 2+ | Distinct tasks with 2+ | Sessions with adjacent checks | No save among 2+ | Failures among 2+ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | 8/8 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| Claude Code | 8/8 | 2 | 6 | 2 | 1 | 0 | 2 | 2 |

## Estimated spend after the second check

The numerator starts at the next model call and includes all later work in those sessions. The denominator covers every original attempt. Prices use the frozen token rates with reads at 10% or 100% of the fresh input price.

| Client | Read price | Later calls / all calls | Later USD | Total USD | Share |
|---|---:|---:|---:|---:|---:|
| Codex | 10% | 0/45 | $0.0000000 | $0.0669433 | 0.00% |
| Codex | 100% | 0/45 | $0.0000000 | $0.3344890 | 0.00% |
| Claude Code | 10% | 6/50 | $0.0102214 | $0.0635644 | 16.08% |
| Claude Code | 100% | 6/50 | $0.0290620 | $0.1817290 | 15.99% |

A check action records a model request. The ledger contains no arguments or individual check results, so it cannot prove that the same test ran or failed twice. Later calls can be necessary to finish a repair. These shares do not establish avoidable cost or savings.

Reproduce from the repository root with `node eval/agent/first-save/repeat-checks.mjs`.
