# Can an agent reuse the instruction and read a new record?

[Inspect a task in the demo](https://dattadhebe.github.io/ape/reporter/recurring.html) · [All comparisons](results.md) · [312 attempts and 12 warmups](../../../docs/reporter/recurring.csv) · [Anonymous grades and votes](results.json) · [Pre-inference commit](https://github.com/DattaDhebe/ape/commit/69cb3c54a04e8923ec1ce57597b472c479fad9f5)

**Two of eight comparisons saved at least 30% per correct answer in both rounds at both cache prices while maintaining or improving first-pass accuracy.** In this read-only test, Codex extracted three more correct objects and Claude Code classified three more records correctly. Both improvements held across two rounds. Ordinary installation alone missed the target in every workload. Keep the experimental switch off by default.

| Client and workload | First passes, original → recurring | Task tokens | Estimated cost per success | Round 1 | Round 2 |
|---|---:|---:|---:|---:|---:|
| Codex extraction | 14 → 17 of 20 | 109,146 → 47,624 | $0.0012103 → $0.0005943 | 38.95% less | 61.52% less |
| Claude Code classification | 10 → 13 of 20 | 32,871 → 18,290 | $0.0018766 → $0.0010052 | 40.34% less | 51.63% less |

The table uses discounted cache reads. The two combined estimates fell **50.90%** and **46.43%** respectively. Neither primary comparison cleared 50% in every round at both prices. All three new Codex extraction passes came from the Japanese workflow. All three new Claude Code classification passes came from the English workflow. With only three approved instructions per workload, this warrants replication on new wording and records.

### Where the switch fell short

- **Codex classification** finished at 8/20 in both setups. It gained one English pass and lost a Japanese pass. With discounted reads, cost per success fell 55.43% in round one and rose 8.65% in round two.
- **Claude Code extraction** remained at 18/20. Savings were 18.40% with discounted reads and 40.72% at full price. The price assumption determined whether savings reached 30%.
- **Repairs and writing** kept the standard application role. Cost per success rose in all four comparisons. Claude Code repairs fell from 3/6 to 2/6. Writing fell from 5/6 to 4/6 in both clients. These changes include ordinary installation, cache history and run-to-run variation. They cannot be attributed solely to shorter instructions.
- **Ordinary installation** reduced extraction accuracy from 14 to 8 passes for Codex and from 18 to 10 for Claude Code. The [three-way comparison](results.md#separate-the-two-changes) shows how a large gain over that weaker baseline can exaggerate the improvement over the original project.

### What failed?

A [follow-up count](diagnose.mjs) separated replies that failed to deliver one valid JSON object from objects that failed the exact answer check. For labels, it only checked whether a failed answer contained the requested label as a substring. Mentioning a label could still mean rejecting it. We kept all original grades.

| Client | Setup | Invalid object | Wrong object | Expected label with extra text | Expected label absent |
|---|---|---:|---:|---:|---:|
| Codex | Original | 6 | 0 | 8 | 4 |
| Codex | Installed | 12 | 0 | 13 | 2 |
| Codex | Recurring | 0 | 3 | 6 | 6 |
| Claude Code | Original | 0 | 2 | 10 | 0 |
| Claude Code | Installed | 10 | 0 | 8 | 4 |
| Claude Code | Recurring | 0 | 2 | 3 | 4 |

The two changed English instructions kept the standard role in both agents. All 12 responses to the changed extraction passed. All 12 responses to the changed classification failed. The standard role preserves the request when approval is missing, but cannot guarantee a correct answer.

Both meters agreed on all 162 Codex calls including warmups. Claude Code reported usage for all 162 calls through its CLI. No cache writes or interrupted attempts were recorded. Of 36 writing responses, 23 were distinct for their task. All three reviewers agreed on all four checks for 21 of those 23.

## What changed

Each client saw the same 26 [synthetic requests](controls.json) twice per setup. The [frozen plan](plan.json) covers 312 task attempts, with 12 warmups charged separately. The [English, Spanish and Japanese extraction records](extraction.json) and [classification records](classification.json) were authored separately from the selection rule. We approved six instructions before inference. Each one was paired with three different records. The approved wording is known to the selector. The records, answers and grades play no part in registration.

- **Original** starts with an existing project rule about identifiers and untrusted data.
- **Installed** runs the standard `ape setup --agent both --yes` in the same Git root. Both clients load the existing rule and the APE coding rule. The runner undoes setup and verifies the original files before the next block.
- **Recurring** also uses an experimental [in-memory registry](../../../profiles/recurring.mjs). The host supplies an ordinary-language instruction and a separate record. APE compares the exact instruction with owner-approved wording. Only a matching isolated client, project, model, role and tool configuration can use the [short read-only role](../common/role.mjs). This changes the application instructions, retains the project rule and the entire user message, and generates a fresh answer. Clearing the registry or ending the session removes approvals.

For example, the first English workflow asks for boxes actually shipped. Another request asks for the original plan. It keeps the standard role even though the two requests look similar. A label task changes the priority of late delivery and a broken seal. These two changed requirements count in their respective workloads. The three code repairs and three writing tasks also keep the standard role. They still see the installed rule and may see different cache reuse. Comparing recurring with installed isolates the additional switch and its effects on cache history.

This tests an application that already separates the instruction from its input. It cannot recognize arbitrary pasted text or infer permission to read files. The short role is confined to this local study. No settings, tools or accounts in a user's normal client change.

## Conditions and scoring

Codex CLI 0.177.4 and Claude Code 2.1.351 ran Qwen3 4B Instruct on Ollama 0.40.26. Each attempt started a fresh, isolated read-only CLI session. Within each block, the home directory was recreated at a stable path. Each block started with an empty one-slot model cache, a 12,288-token context and one charged warmup. We kept the same tools, default reasoning, model digest, client flags, ordered requests and cache policy across setups. The second round reversed client, setup and task order.

| Workload | Distinct tasks | Pass condition |
|---|---:|---|
| Extraction | 10 | One raw JSON object with the exact keys, types and values. Duplicate keys fail. |
| Classification | 10 | Exact label after trimming outer whitespace. Case matters. |
| Repair | 3 | A single returned JavaScript function passes its complete [executable checks](../code-grade.mjs). The three broken functions failed before the trial. |
| Writing | 3 | Three blinded AI reviewers score four criteria independently. A majority must pass each criterion. Identical answers to the same task share reviews. |

Every setup made one model call per attempt. No paid tools, routing, retries, reply reuse, output cleanup or regrading of repaired responses. First-attempt and eventual success are identical. The test includes formatting failures as well as wrong values. AI reviewers can share biases. Different languages used different tasks, so small slices cannot show a language effect.

**Pricing.** Fresh input, cache reads, cache writes and output are disjoint. Illustrative USD per million tokens is $1, $0.10, $1.25 and $4 respectively. A second calculation prices the same cache reads at $1. All costs are estimates. Local inference generated no provider bill. Installation and approvals need no model calls. Electricity, hardware, human time and offline grading are outside the estimate.

For each agent, workload and setup, add all attempt costs including failures to the cost of one warmup multiplied by attempts / 200. Divide by successes. In combined results use the mean of the two warmup costs. Zero successes make cost per success undefined. Savings equal one minus the ratio of recurring to original cost per success. Each workload must preserve first-pass accuracy and save 30% in each round and overall under both prices. We also test 50%. A changing decision or undefined comparison is inconclusive.

## Reproduce the checks

Use Node 22 or 24 from the repository root. These commands need no model, network or private files.

```sh
node eval/agent/recurring/run.mjs audit
node --test test/recurring.test.mjs
node eval/agent/recurring/publish.mjs verify
```

To rerun inference, use a separate trusted checkout with the pinned native clients, Git and local Ollama. Set `APE_CLAUDE_BIN` if needed. Point `APE_ROUTE_MODELS` to the local Ollama models directory containing the [pinned digest](plan.json). The default location is `.agent-local/route-models-q3`. The mock checks the actual clients against a rejecting loopback endpoint. It exercises the two changed requirements, all control tasks and session changes without inference.

```sh
node eval/agent/recurring/run.mjs mock
node eval/agent/recurring/run.mjs collect
node eval/agent/recurring/evidence.mjs blind
```

Keep all trial files under the ignored `.agent-local/trials/recurring/` directory. Give one independent reviewer each of the three blinded `review-*.local.json` files. Fill only `checks` with four binary digits in rubric order. Use `node eval/agent/recurring/evidence.mjs replay` to compare original local observations and votes with the public ledger. Independent reruns can differ.

For an independent ledger, preserve the existing `results.json` separately in the scratch checkout first. Then run `node eval/agent/recurring/evidence.mjs record` and `node eval/agent/recurring/publish.mjs write`. The recorder refuses to overwrite an existing ledger. The collector skips completed blocks and stops on interrupted ones. Keep failed attempts and unknown charges visible. Never publish native logs, user data, generated answers or review files.

With the original local observations available, `node eval/agent/recurring/diagnose.mjs` reproduces the failure counts above.
