# Can a local JSON check avoid a second model call?

**Only Codex with Qwen2.5 Coder 7B met the 30% target in this test.** Its estimated cost per correct extraction fell 72.7% and classification fell 34.4% with discounted cache reads. Claude Code saved 5.7% and 4.1% on the same model. With Qwen3 4B, the largest saving was 5.5%. None of these figures measure ordinary project edits or hosted bills.

[Try the checker and compare both models](https://dattadhebe.github.io/ape/accept/) · [4B evidence](evidence.json) · [7B evidence](replication.json) · [Reproduce](#reproduce)

A program expecting raw JSON may reject the right data surrounded by Markdown. Before paying for another call, APE can remove one fence and check the fields again. **Use this only in a program with its own validation and fallback.** It remains outside automatic project setup.

## What the 651 calls showed

- On **7B**, Standard retried 66 times and APE never needed a second call. Eighteen Standard retries repeated the same rejected text exactly. In Codex extraction, fewer calls and more correct answers both mattered. Estimated spend fell 40.0% and eventual passes rose from 15 to 33 of 36. In Claude Code the second calls were relatively cheap at discounted cache rates. Skipping them left eventual pass counts unchanged.
- On **4B**, only Codex extraction had any format retries. The other three comparisons already passed all 36 tasks on the first attempt in each setup.
- **First-pass and eventual results** held or improved on every matched task across these 288 pairs. Each pair started with matching inputs. We recorded usage on all 651 calls across 576 independently attempted tasks plus 75 retries. Repeats used the same 24 requests, so they do not represent 576 distinct examples.
- **Correct structure can hide a mistake.** On Codex 7B, three of 30 unwrapped extraction replies contained wrong values. All three were the same request for a maintenance window, `extraction-08`. Standard also failed that task in each repeat. Do not infer that a check for two strings verifies their time format or content.

Tables show **Standard → APE**. Each pooled pass count is out of 36, each round out of 12. Dollar amounts and the first savings column use discounted cache reads. Full price reprices every input token at $1 per million. Percentages compare unrounded costs per successful task. Retry spend is included in known spend. The last two columns of the spending tables count APE changes only.

## Qwen3 4B Instruct

Both setups together made 297 calls, including nine retries. No retry exactly repeated the rejected text.

| Client and task | First passes | Eventual passes | Retries | Cost per pass | Savings | Full price | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex extraction | 27 → 30 | 33 → 33 | 6 → 3 | $0.001015 → $0.000959 | 5.5% | 7.1% | Missed |
| Codex classification | 36 → 36 | 36 → 36 | 0 → 0 | $0.000886 → $0.000886 | 0.0% | 0.0% | Missed |
| Claude Code extraction | 36 → 36 | 36 → 36 | 0 → 0 | $0.001894 → $0.001894 | 0.0% | 0.0% | Missed |
| Claude Code classification | 36 → 36 | 36 → 36 | 0 → 0 | $0.002020 → $0.002020 | 0.0% | 0.0% | Missed |

### Spending and incorrect values

| Client and task | Calls | Tokens | Known spend | Retry spend | Wrong values accepted | Fences removed | Of those, wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex extraction | 42 → 39 | 223,677 → 207,720 | $0.033511 → $0.031662 | $0.003858 → $0.002010 | 3 → 3 | 3 | 0 |
| Codex classification | 36 → 36 | 191,259 → 191,259 | $0.031899 → $0.031899 | $0.000000 → $0.000000 | 0 → 0 | 0 | 0 |
| Claude Code extraction | 36 → 36 | 74,292 → 74,292 | $0.068192 → $0.068192 | $0.000000 → $0.000000 | 0 → 0 | 0 | 0 |
| Claude Code classification | 36 → 36 | 74,078 → 74,078 | $0.072721 → $0.072721 | $0.000000 → $0.000000 | 0 → 0 | 0 | 0 |

### Variation across repeats

| Client and task | First passes by round | Eventual passes by round | Discounted savings | Full price savings |
| --- | --- | --- | --- | --- |
| Codex extraction | 9 → 10, 9 → 10, 9 → 10 | 11 → 11, 11 → 11, 11 → 11 | 4.3%, 6.4%, 6.4% | 7.1%, 7.1%, 7.1% |
| Codex classification | 12 → 12, 12 → 12, 12 → 12 | 12 → 12, 12 → 12, 12 → 12 | 0.0%, 0.0%, 0.0% | 0.0%, 0.0%, 0.0% |
| Claude Code extraction | 12 → 12, 12 → 12, 12 → 12 | 12 → 12, 12 → 12, 12 → 12 | 0.0%, 0.0%, 0.0% | 0.0%, 0.0%, 0.0% |
| Claude Code classification | 12 → 12, 12 → 12, 12 → 12 | 12 → 12, 12 → 12, 12 → 12 | 0.0%, 0.0%, 0.0% | 0.0%, 0.0%, 0.0% |

## Qwen2.5 Coder 7B

Both setups together made 354 calls, including 66 retries. Eighteen retries exactly repeated the rejected text.

| Client and task | First passes | Eventual passes | Retries | Cost per pass | Savings | Full price | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex extraction | 6 → 33 | 15 → 33 | 30 → 0 | $0.003223 → $0.000879 | 72.7% | 75.2% | Met 50% |
| Codex classification | 18 → 30 | 24 → 30 | 12 → 0 | $0.001596 → $0.001047 | 34.4% | 40.0% | Met 30% |
| Claude Code extraction | 21 → 33 | 33 → 33 | 12 → 0 | $0.002049 → $0.001933 | 5.7% | 25.3% | Missed |
| Claude Code classification | 21 → 33 | 33 → 33 | 12 → 0 | $0.002169 → $0.002081 | 4.1% | 25.1% | Missed |

### Spending and incorrect values

| Client and task | Calls | Tokens | Known spend | Retry spend | Wrong values accepted | Fences removed | Of those, wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex extraction | 66 → 36 | 344,547 → 187,674 | $0.048352 → $0.029001 | $0.019351 → $0.000000 | 0 → 3 | 30 | 3 |
| Codex classification | 48 → 36 | 249,939 → 187,329 | $0.038300 → $0.031425 | $0.006875 → $0.000000 | 6 → 6 | 12 | 0 |
| Claude Code extraction | 48 → 36 | 93,915 → 70,260 | $0.067626 → $0.063804 | $0.003822 → $0.000000 | 3 → 3 | 12 | 0 |
| Claude Code classification | 48 → 36 | 93,507 → 70,017 | $0.071591 → $0.068675 | $0.002916 → $0.000000 | 3 → 3 | 12 | 0 |

### Variation across repeats

| Client and task | First passes by round | Eventual passes by round | Discounted savings | Full price savings |
| --- | --- | --- | --- | --- |
| Codex extraction | 2 → 11, 2 → 11, 2 → 11 | 5 → 11, 5 → 11, 5 → 11 | 69.8%, 74.7%, 74.7% | 75.2%, 75.2%, 75.2% |
| Codex classification | 6 → 10, 6 → 10, 6 → 10 | 8 → 10, 8 → 10, 8 → 10 | 38.9%, 32.8%, 32.8% | 40.0%, 40.0%, 40.0% |
| Claude Code extraction | 7 → 11, 7 → 11, 7 → 11 | 11 → 11, 11 → 11, 11 → 11 | 5.4%, 5.8%, 5.8% | 25.3%, 25.3%, 25.3% |
| Claude Code classification | 7 → 11, 7 → 11, 7 → 11 | 11 → 11, 11 → 11, 11 → 11 | 4.3%, 4.0%, 4.0% | 25.1%, 25.1%, 25.1% |

## How the host decides

The program already has a list of required fields and types. It gives both setups the same [field lists](shapes.json). It does not give the validator any expected answer. Each client receives the original request, unchanged project instructions and the same five local project tools.

1. **Standard** accepts a reply only if the complete final text passes the field check.
2. **APE** runs that same check first. After a rejection, it can remove a single plain or JSON Markdown fence. It uses the object inside only if the same check now passes. It preserves every character inside, including whitespace and escapes.
3. Both setups retry a completed format failure once in a fresh session. They send the original request with the same fixed reminder to return the JSON object alone. The retry receives no earlier response, answer key or change of model. An exit, limit or missing bill ends the task as a failure.
4. The grader checks exact typed values separately after delivery. It ignores key order. A wrong value still fails, even if the host accepts the object. No retry follows a structurally valid wrong answer.

The [earlier automatic JSON study](../automatic/) compared different ways of delivering the same reply. This study runs each setup independently and measures actual retries. Even at temperature zero, model answers can vary. A different retry history can affect later cache usage. Savings are estimates for this workflow. The local provider issued no bill.

## Use it in a program

If your program already consumes a fixed object, try the [local checker](https://dattadhebe.github.io/ape/accept/) on a public sample. To process the complete final answer locally, pass the field names and types to [the CLI](../../../README.md#check-a-json-reply-before-retrying). Keep your existing checks for allowed labels, correct values, authorization and side effects.

For a Node.js host using a local checkout, import the two helpers once. This example also checks the allowed label before accepting a reply.

```js
import { acceptJSON, objectShape } from './profiles/accept.mjs';

const shape = objectShape('queue:string');
const valid = text => shape(text) && ['build', 'docs'].includes(JSON.parse(text).queue);

export function handleReply(finalText, fallback) {
  const result = acceptJSON(finalText, valid);
  if (!result.accepted) return fallback(finalText);
  return JSON.parse(result.text);
}
```

Use a pure synchronous validator. It may run twice. Only a definite rejection followed by a definite pass can change the text. Keep the original on every other outcome. The helper has no network access, subprocesses or saved history. Removing it restores the prior host behavior. The filter cannot launch an agent or a retry.

## Reproduce

The [frozen plan](https://github.com/DattaDhebe/ape/commit/7fec759ff3ae5510b6063f7aab2bf4882482ed20) pins the [24 new synthetic tasks](tasks.json), field lists, collector, grader, rates and earlier transport. A separate author wrote the tasks without access to the filter. A second reviewer checked the requests and answer keys. For each model, each client completes three repeats of 12 extraction and 12 classification tasks in each setup. These short JSON requests supplement the [four-workload evaluation](../README.md).

Each block starts with a cold, single-slot Ollama 0.40.22 server using the specified local model, a 16,384-token context, temperature zero and a 2,048-token output ceiling. The server stays warm within a block. Task order rotates and the middle round reverses setup and client order. The [7B extension](https://github.com/DattaDhebe/ape/commit/7eaa552d5bd0153c2b1a1329df47e435ce7adcb3) was registered after we observed few retries early in 4B collection and before any 7B collection. It changes only the model, reuses every task and uses a separate checkout. We compare setups within each model. Each attempt gets an isolated Git project, fresh CLI home and at most eight model calls. The harness checks the stock roles, original user text, reasoning settings, tool identifiers, model digest and normalized initial model packets across setups. The host never enables the previous experiment’s hook.

Token prices in USD per million are $1 fresh, $0.10 cache reads, $1.25 cache writes and $4 output. The second scenario prices all input at $1. Each price divides total spend on every attempt by eventual successes. Zero successes or missing usage make that cost and the corresponding saving undefined. Setup is a local operation with zero provider charge over 200 uses. No paid tools, optimizer calls or warmups. Hardware, review time and energy are outside the estimate.

We require at least 30% savings per correct task with no loss of first or eventual passes, actual use of the filter and defined costs at both prices in each round and overall. The stretch threshold is 50%. A missed check keeps the existing workflow. Neither setup changes normal chat or project rules.

Run these checks from a trusted checkout with Node.js 22 or 24. They verify the fixed inputs and public numeric evidence without any clients, model or network.

```sh
node eval/agent/handoff/run.mjs audit
node eval/agent/handoff/report.mjs verify
node eval/agent/handoff/replication.mjs verify
node --test test/handoff.test.mjs test/handoff-replication.test.mjs test/handoff-view.test.mjs test/accept-cli.test.mjs test/accept-engine.test.mjs test/accept-view.test.mjs
```

For new observations, use a dedicated checkout with Git, Node.js 24, Codex CLI 0.177.4, Claude Code 2.1.351 and the local model digest in [plan.json](plan.json). Set `APE_CLAUDE_BIN` if the native Claude Code executable is outside PATH. Start with no `.agent-local/trials/handoff.jsonl` ledger or `eval/agent/handoff/evidence.json` export. Both files are exclusive. Preserve any interrupted ledger and report the interruption.

```sh
node eval/agent/handoff/probe.mjs
node eval/agent/handoff/run.mjs collect
node eval/agent/handoff/report.mjs score
```

For the second model, use another fresh checkout without a ledger or `replication.json` export. Point Ollama at the [7B model](replication-plan.json) and run the same frozen collector through the replication entry point.

```sh
node eval/agent/handoff/replication.mjs audit
node eval/agent/handoff/replication.mjs collect
node eval/agent/handoff/replication.mjs score
```

To regenerate the demo in a checkout containing both verified exports, run `node scripts/export-accept.mjs` and `node scripts/export-handoff.mjs`.

The probe uses a scripted local service. Six fresh sessions per model configuration verified the real client and fallback paths. Mock charges never enter the measurements. The [public evidence](evidence.json) contains identifiers, counts, statuses, grades and usage. It supports recalculating metrics. Exact regrading would require the generated answers, which the collector discards. Keep local ledgers, prompts and client logs private.
