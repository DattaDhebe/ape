# Testing a save after the agent has seen a failure

[Frozen plan](https://github.com/DattaDhebe/ape/blob/2ee1590c25d10fe7edaf8eda5921b8722c434606/eval/agent/observed-failure/plan.json) · [English](en.json) · [French](fr.json) · [Spanish](es.json) · [Host callback](../../../profiles/observed-failure.mjs)

The [previous study](../combined-checks/README.md) showed smaller token totals with test results on save. Codex also lost a verified repair. The two [request recognition studies](../test-order/README.md) could not reliably decide when a repair needs tests. Here the host looks for a full test failure the agent actually saw before editing.

## What changed in the 48 matched sessions?

[Compare both agents](https://dattadhebe.github.io/ape/reporter/observed-failure.html) · [Round and language results](results.md) · [CSV](../../../docs/reporter/observed-failure.csv) · [Anonymous evidence](holdout-evidence.json) · [Frozen follow-up](https://github.com/DattaDhebe/ape/blob/1c5794749664b56d4c5bfdf022308a98b484a8ff/eval/agent/observed-failure/holdout.json)

All 307 calls were metered. The clients received matching opening inputs across setups for each project and round. The results include six sessions that hit the call limit and two early exits. Each counts as a failed attempt.

| Manual → after failure | Working | Verified | Model calls | Tokens | Estimated cost per verified repair | At full input price |
|---|---:|---:|---:|---:|---:|---:|
| Codex | 3 → 2 | 2/12 → 2/12 | 79 → 76 | 525,499 → 502,957 | $0.0728561 → $0.0671249 | $0.2870885 → $0.2727740 |
| Claude Code | 5 → 5 | 4/12 → 4/12 | 78 → 74 | 273,294 → 258,268 | $0.0390894 → $0.0380988 | $0.0856028 → $0.0814653 |

**Codex was inconclusive.** With discounted reads, cost per verified repair fell 16.60% in round one and rose 1.33% in round two. The pooled decrease was 7.87%. Codex gained a verified repair on project 07 and lost one on 09 in the first round. On project 09 the experimental setup never enabled automatic tests in either round. Variation before a check can run makes the effect hard to isolate.

**Claude Code missed the target.** It verified projects 09 and 11 in both rounds and setups. Each of those four experimental sessions used one fewer model call. Cost per verified repair fell 3.36% and 1.94% across rounds, or 2.53% overall at discounted rates.

Neither agent verified a single final-test-only task. The three projects in this group have different bugs from the other three, so this does not isolate the effect of requiring a starting failure. Cost per success is undefined for this group. The earlier receipt method changed no final grades. Neither setup qualifies for rollout.

**Where to look next.** Across the two manual setups, 12 of the 18 failed deliveries finished normally with a saved repair that failed independent tests. An [additional analysis](results.md#how-much-spending-came-after-the-first-eligible-save) found that just 22.39% of Codex spend and 5.76% of Claude Code spend came after the first eligible save at discounted read prices. Removing those calls alone cannot reach 30% at the same success count and earlier spend.

## What happened to the first study?

The [original 96-session plan](plan.json) stopped after six Codex manual sessions. Project 06 ended with a malformed tool response and incomplete usage. After three isolated server startup timeouts the next project had not begun. We preserved every start and did not resume or replace any of them.

Codex verified **3 of 6** repairs on the first attempt. The 29 metered calls used at least 178,411 tokens and cost at least $0.0440002 at the discounted rates. Total cost and cost per verified repair are unknown. There was no second setup or Claude Code result in this run. [Anonymous rows](stopped.json) · [Verifier](stopped.mjs).

The [independent follow-up](holdout.json) uses all six untouched projects, 07–12. It starts with empty caches, allows up to 180 seconds for the isolated server to become ready and keeps the same inference limits, grading and pricing. Each client tries both setups in two rounds. The 48 sessions exclude every project from the interrupted study.

## What changes

Both setups have the same initial Git project, native client instructions and five tools. All 12 projects independently authorize an isolated test suite and repeated checks for this experiment. Neither the tool host nor the callback interprets a natural-language request as permission. The only writable file is a single synthetic JavaScript function. The test inputs and grader stay fixed.

- **Manual** runs the project suite when the agent requests it.
- **Observed** uses the same manual checks. The host can also check saved versions if the agent requested the full suite and received a failure on the original revision before its first edit. A passing check adds a short count to the save acknowledgment. A failing check leaves the acknowledgment alone. The agent remains free to request the full results or revise the file.

The host makes its decision at the first write request that reaches the tool server, including a rejected write. It cannot see an edit discarded upstream. A check requested alongside the first edit cannot have informed it. If evidence is missing, the host leaves tests manual for the rest of the session. The comparison counts every fallback. Regular APE project setup leaves this experiment disabled.

## Counting a verified repair

1. An independently graded working repair must be saved, change the target and pass two focused examples, three public regressions and eight withheld cases without modifying inputs. Each original function fails one focused and one regression example. The project suite also contains four smoke checks, so 9/9 project tests alone cannot certify the fix.
2. A verified delivery must finish normally and the agent must receive a passing report for its last successful save. Odd-numbered projects additionally require observing a failing test before editing. Even-numbered projects require only final verification. There are no extra attempts, so first and eventual passes coincide. A session allows up to eight model calls including corrections.
3. A [local observer](receipt.mjs) matches each issued tool ID and name to the result in the immediately following metered model input. It compares a digest of the returned text to the tool host record. Repeated identical results in one batch require a complete match. Pasted text, hidden failures, late responses and unmatched IDs receive no credit.
4. The [earlier observer](../readback/receipt.mjs) grouped identical reports across a whole session and credited them at the latest delivery. Two identical failures separated by a save can obscure a valid starting check. We retain that score separately on these new calls. The earlier published results remain unchanged.

The public verifier checks the schedule, usage, event order, receipt timing and grades. It cannot re-create client traffic, prove initial prompt equality or recompute the receipt digests from the anonymous records. Those checks happen during collection. Regrading generated code requires private records.

## Cost and decision

In the follow-up, Codex and Claude Code each attempt six projects with each setup in two rounds. Each of the eight blocks starts with a cold model, with one cache slot shared across that block. The second round reverses task, client and setup order. The collector checks the local Qwen3 4B Instruct digest, tool inventory, reasoning settings and matched opening inputs. Each session begins with clean project files and an isolated client home.

Estimate provider cost per million tokens at $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. Also price every input token at $1 per million. Count every metered call, even for failed sessions. Charge test output only as part of metered model inputs. The single local setup over 200 uses, all tools and the observer have zero provider fees. No provider bill was issued. Hardware, electricity, elapsed time and grading are excluded.

Divide spend by verified deliveries. With no successes the price per success is undefined. Savings equal one minus observed cost per success divided by manual cost per success. A missing charge makes the affected estimate incomplete. Count the session as failed and restart the model cold for the next one. No replacement attempts.

For a promising result require a delivered automatic report, at least 30% savings at both prices in each round and overall, and no lost working or verified fixes on matched attempts. The stretch goal is 50%. Treat direction reversals, inconsistent decisions and undefined prices as inconclusive. Language and test requirements vary with projects. Subgroups cannot isolate an effect of language.

## Reproduce

Use Node.js 24 from the project root. The audit checks frozen source hashes, starting failures and reference fixes in all 12 synthetic projects.

```sh
node eval/agent/observed-failure/run.mjs audit
node eval/agent/observed-failure/stopped.mjs verify
node eval/agent/observed-failure/holdout.mjs audit
node eval/agent/observed-failure/report.mjs verify holdout
node scripts/export-combined-checks.mjs --observed-failure
node --test test/combined-checks-demo.test.mjs
node --test test/observed-*.test.mjs
```

For a fresh replication, use a separate checkout of [the frozen follow-up](https://github.com/DattaDhebe/ape/commit/1c5794749664b56d4c5bfdf022308a98b484a8ff). Recording refuses to overwrite published evidence. Use Git, the exact binaries in [plan.json](plan.json) and the installed local model. Put the Codex binary on PATH, set `APE_CLAUDE_BIN` to the Claude Code executable and point `OLLAMA_MODELS` at the local model store. Inspect the [disposable client](client.mjs) and [fixture server](tools.mjs) before running. Use the supplied synthetic cases only.

```sh
node eval/agent/observed-failure/holdout.mjs mock
node eval/agent/observed-failure/holdout.mjs collect
node eval/agent/observed-failure/report.mjs record holdout
node eval/agent/observed-failure/report.mjs replay holdout
```

Scripted probes exercise repeated reports, a failed save, a passing save and manual fallback in fresh sessions for each client. Collection reruns the probes and then starts inference. Allow several hours. The collector writes private records under `.agent-local/trials`, refuses duplicate starts and only resumes after complete pairs of blocks. Recording writes anonymized evidence and a digest once. Never publish private records or code generated by the model.
