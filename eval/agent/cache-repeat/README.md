# Does cheaper cache reuse hold up on new tasks?

[Compare both studies](https://dattadhebe.github.io/ape/languages/warm-path.html?study=repeat) · [Results by workload, round and language](results.md) · [All 288 attempts](../../../docs/languages/cache-repeat.csv)

**The earlier Claude Code extraction result did not repeat.** On the new JSON tasks, both setups passed 2 of 12. Discounted reads cut estimated cost per correct extraction by 41.64%, but at full price it rose 5.75%. The experimental settings stay off.

| Original → APE + stable | Correct / 48 | Total tokens | USD per success at 10% read price | Cost change | At full input price |
|---|---:|---:|---:|---:|---:|
| Codex | 11 → 12 | 264,846 → 269,287 | $0.0142884 → $0.0089607 | 37.29% lower | 6.48% lower |
| Claude Code | 22 → 22 | 81,567 → 84,510 | $0.0040559 → $0.0023524 | 42.00% lower | 4.35% higher |

- **Codex** gained one French repair in round one. It lost no original passes. With discounted reads, overall savings were 42.57% and 32.08% in the two rounds. Extraction, classification and writing each missed 30% in one round. At full price the overall result reversed from 14.61% lower to 1.57% higher.
- **Claude Code** kept exactly the same correct answers. Discounted savings were 41.26% and 42.73% overall. All four workloads cleared 30% in both rounds against the original project at that price. Each became more expensive at full input price.
- **The installed guide alone** passed 12 of 48 in Codex and 22 of 48 in Claude Code. Versus the original project at the discounted rate, cost per success fell 3.95% and rose 5.81% respectively. Adding the stable setting to the guide changed no passes, with estimated savings of 34.71% and 45.18% at the discount, or 0.68% and 1.33% at full price.
- **All calls were metered.** The 72 scheduled cold starts had zero cache reads. All three reviewers agreed on all 156 rubric decisions across 39 distinct drafts. These are AI judgments on six writing requests. The writing pass counts were 2 of 12 in Codex and 4 of 12 in Claude Code for all setups.

## What we repeated

The [first study](../warm-path/README.md) found one promising result in Claude Code. On 12 JSON extraction attempts the original project passed 4 and the stable setup passed 6, with no earlier passes lost. Estimated cost per success fell 70.47% with discounted reads and 31.31% at full input price. Its first session in each block was always cold. This time we changed **both** the prompts and the cache schedule. The two studies cannot isolate which change explains a difference. We report them separately.

The [plan, inputs and runner](https://github.com/DattaDhebe/ape/commit/86bd81a4b9f6ebebffc9f4e714e8bc59a61ca491) were frozen before collection. Three authors contributed [JavaScript repairs](code.json), [extraction and classification](exact.json) and [writing tasks](writing.json). Each workload has two tasks in each of English, Spanish and French. The languages contain different tasks. All necessary information was in the request. The coding tasks required a corrected function in the reply, without editing a project.

### Setups and cache state

- **Original** keeps the project's own instructions and the regular local launcher.
- **APE** adds the standard guide with `setup --agent both --yes`. The runner checks the installation and undoes it between blocks.
- **APE + stable** keeps that installation and changes the beginning of each request as little as possible across sessions. Codex gets a fresh empty home directory at a consistent path. Only the isolated Claude Code child talking to the local model uses `CLAUDE_CODE_ATTRIBUTION_HEADER=0`. Clients that already reuse a stable path or price reads differently may see different results.

The [client harness](../warm-path/client.mjs) checked that each guide loaded. The [transport](../warm-path/transport.mjs) compared the opening messages, project rules, client roles, tools and settings across setups. Every request ran in a new session with no previous answers, routing, rewriting or retries. Each setup received the same ordered tasks in the same project state.

Each agent and setup ran two rounds of 24 tasks, giving **288 sessions across 24 distinct requests**. Each round started six fresh local servers in sequence. Each server handled four requests, one per workload across three languages. Reversing client, setup and request order for round two gave each workload and language combination one cold start and three later positions per setup and client. The [CSV](../../../docs/languages/cache-repeat.csv) records position and cold state. A later position allows a cache hit but does not guarantee one. Filtering a report retains the preceding cache history.

### Grading and costs

One attempt means first and eventual success coincide. The [grader](../warm-path/grade.mjs) applies the same criteria as the first study.

| Request | Required for a pass |
|---|---|
| Repair | A bare JavaScript `function solve` that passes eight tests and preserves its inputs. Each supplied defect failed and each reference passed before collection. |
| Extraction | One JSON object with exactly the expected keys, values and types. Duplicate keys fail. |
| Classification | The exact expected label after trimming whitespace. |
| Writing | The specified word range and a majority of three blinded AI reviewers on **each** of four criteria. Each distinct draft within a task is reviewed once. |

We used local Qwen3 4B Instruct with Ollama 0.40.22, Node 24.22.3, Codex CLI 0.177.4 and Claude Code 2.1.351 on Windows. Temperature was zero, context 12,288 tokens and output capped at 512 tokens. The [plan](plan.json) pins the model, settings, versions and source hashes.

Estimated USD per million tokens was $1 for fresh input, $0.10 for reads, $1.25 for writes and $4 for output. The full-price comparison reprices the same input at $1 per million. We count all attempts, including failures, and divide total spend by correct deliveries. One installation over 200 uses and local tools incurred no provider charges. There was no provider bill. Estimates exclude hardware, energy, labor and offline evaluation. A missing charge or zero successes makes the relevant cost per success undefined.

The [decision rule](plan.json) requires at least 30% lower cost per success with complete usage, no first-pass decline and no matched pass lost in either round or overall. The stretch target is 50%. A new default must qualify against both the original project and the installed guide for each client and workload at both prices, without language regressions. Round disagreements and undefined comparisons stay visible in the [results](results.md).

## Reproduce the published numbers

Run from the repository root with Node 22 or 24. These checks work offline.

```sh
node eval/agent/cache-repeat/run.mjs audit
node eval/agent/cache-repeat/report.mjs verify
node scripts/export-cache-repeat.mjs
node scripts/cache-art.mjs
node --test test/cache-repeat-results.test.mjs test/cache-repeat-demo.test.mjs test/cache-chart.test.mjs
```

The [public record](evidence.json) contains per-attempt usage, grades and anonymous review votes. The offline checks validate the record, recompute writing decisions from votes and word counts, and regenerate paired results, prices and charts. Checking the other grades against raw answers requires the private run files.

For an independent replication, use a trusted separate checkout with the exact versions above, Git and the local model in the plan. Set `APE_CLAUDE_BIN` if necessary. Preserve the public record separately.

1. Run `node eval/agent/cache-repeat/run.mjs mock` to check activation. Then run `node eval/agent/cache-repeat/run.mjs collect` once. It refuses to overwrite attempts and supports resuming only after a complete set of three matched blocks.
2. Run `node eval/agent/cache-repeat/report.mjs blind`. Give each reviewer one of the three `review-N.local.json` files under `.agent-local/trials/cache-repeat/`. Each reviewer changes only the `checks` fields to four binary digits in rubric order. A one means that criterion was satisfied.
3. In that separate checkout, keep the original evidence under a different filename. Run `node eval/agent/cache-repeat/report.mjs record` once, then `node eval/agent/cache-repeat/report.mjs replay`. The public verifier and exporter accept only the published evidence digest. Keep raw messages, logs and review forms private.
