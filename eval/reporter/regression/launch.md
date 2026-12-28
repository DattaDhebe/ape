# Should APE start a repair agent?

**A passing test can hide a defect.** With the focused tests, requiring a failure would have blocked six of 12 defective revisions. Running two public suites together before launch reduced that count to one. Both choices skipped all six revisions that passed the independent tests.

[Try the comparison](https://dattadhebe.github.io/ape/reporter/proof.html#launch) · [Preview a repair](../../../examples/proof.md#require-a-failing-test-before-launch) · [Inspect the 18 revisions](../../../docs/reporter/regression.csv)

## The choice of starting tests

The [replay](launch.mjs) put each of the 18 [published revisions](README.md) in an isolated Git checkout. We ran the actual wrapper three ways per file. A marker replaced the agent and exited with code 77 without editing. Each refusal had to return 1, name the passing suite as the reason and leave the marker absent. The independent tests ran afterward. All 54 decisions and all 18 independent grades matched the published data.

| Starting check | Total launches | Launches on 12 defective revisions | Skips on six independently passing revisions | Defective revisions skipped |
|---|---:|---:|---:|---:|
| `--before` on two focused tests | 18 | 12 | 0 | 0 |
| Require failure on two focused tests | 6 | 6 | 6 | 6 |
| Require failure on five public tests | 11 | 11 | 6 | 1 |

The last row imports both suites from one `--test` file and guards the imports. By itself, `--regression` adds tests only after an edit. Even five public tests missed [Spanish edit 2](edits/es/2.mjs), which mishandles a trailing backslash. The sample includes three starting files, three reference versions and 12 synthetic edits. Its mix does not estimate how often a real project needs a repair.

## Do the native clients start?

In [eight separate checks](../../../scripts/check-strict-proof.mjs), each client got the same ordinary request in two starting states under each mode. The broken function subtracted eight. The correct function already added eight. Each starting state had two tests. A local scripted service always proposed an edit if launched, even on the correct version. Client homes and Git projects were disposable. The same test fixture and edit reminder were present in both modes.

| Client | Launches with `--before` → strict | Local scripted requests | Broken case, tests before → after in each mode |
|---|---:|---:|---:|
| Codex CLI 0.177.4 | 2 → 1 | 4 → 2 | 0/2 → 2/2 |
| Claude Code 2.1.351 | 2 → 1 | 6 → 3 | 0/2 → 2/2 |

With `--require-failure --guard helper.mjs`, both already-passing starts returned 1 with no client requests or edits. We separately reran the same two tests in each of the eight projects and all 16 checks passed. This verifies client behavior under scripted replies. No model ran. **There is no estimate of token savings, cost per success or first-attempt accuracy here.** A refused launch is unresolved. Ordinary setup remains unchanged.

## What happened in previous model sessions?

A [read-only audit](../../agent/repair-audit.mjs) groups published code attempts across all three setups and both rounds of each study. We use the original grades. The five public cases cover both suites. The full check includes eight further cases and requires the expected function format. Delivery also requires a completed reply and evidence of the requested tests.

| Study | Client | Saved / attempted | Passed all five public cases | Passed full check | Delivered |
|---|---|---:|---:|---:|---:|
| [Suite feedback](../../agent/suite-feedback/README.md) | Codex | 31/36 | 7 | 7 | 3 |
| Suite feedback | Claude Code | 34/36 | 7 | 7 | 4 |
| [After edit](../../agent/after-edit/README.md) | Codex | 31/36 | 25 | 25 | 10 |
| After edit | Claude Code | 34/36 | 27 | 27 | 19 |

Of 144 attempts, 14 produced no saved file. Of the 66 working saves, 26 lacked required test evidence and four hit the call limit. **Only 36 counted as delivered.** The audit does not rescore them as successes or assume that this wrapper would have recovered the missing evidence.

During editing, the conditional reporter ran the extra suite after 21 focused passes. Three runs failed, one in Codex and two in Claude Code, all on the same task. Those are intermediate tool calls. The final grades above cannot tell us how often prelaunch tests would have missed a bug.

## Reproduce

Use a checkout with Git and Node.js 22 or 24. The last command needs both installed native clients and a free loopback port. It uses local scripted responses. No API keys or paid models are needed.

```sh
node eval/reporter/regression/launch.mjs
node eval/agent/repair-audit.mjs
node --test test/proof-strict.test.mjs test/proof-regression.test.mjs test/strict-demo.test.mjs test/repair-audit.test.mjs
node scripts/check-strict-proof.mjs
```
