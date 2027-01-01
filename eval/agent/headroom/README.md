# Can APE recognize a repeated tool error before spending more?

[Explore the missing charges](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing) · [Per-round results](results.md) · [12 sessions as CSV](../../../docs/scope/headroom.csv) · [Public counters](evidence.json)

**No eligible repeat.** The [original study](../clubs/README.md) recorded four Claude Code tool argument errors on call three of the Spanish repair. Two fresh sessions also hit a tool argument error, this time on call six. By then the agent had already changed a file. The detector requires read-only work leading up to the failure. It kept the original limit and the comparison stopped at its predeclared check. No larger allowance ran with a model. No automatic behavior changed.

| Client | Verified repairs | Metered calls | Known tokens | Estimated spend on known usage | USD per verified repair |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 0/6 | 24/24 | 215,736 | $0.08739420 | Undefined |
| Claude Code | 2/6 | 32/34 | 191,392 | $0.08014660 | Unknown |

Both agents received one English, Spanish and French repair twice. Each attempt used a fresh local server. Every opening matched its repeat. Codex saved six changes, none passed independent tests and none received the requested post-save check. Claude Code verified the French repair twice. The English repair reached the limit twice. Both Spanish attempts failed after a second save. No retry followed a missing charge. First and eventual passes coincide.

### Where the Spanish repair stopped

| Study | Calls before the error | Unmetered call | Repetitions |
| --- | --- | ---: | ---: |
| Original comparison | List files → read file | 3 | 4 |
| Cold diagnostic | List files → read file → save → failed check → save | 6 | 2 |

This evidence cannot establish that the 768-token limit caused either error. The earlier study shared a cache across tasks. Here each task started cold and project locations could differ. Repeating a task cannot recover an old charge. A [previous experiment](../repair-usage/README.md) also saw different earlier calls when isolating a repair.

## What would the missing calls have to cost?

Return to the **original 168 sessions** only. In Claude Code, 19 original and 21 filtered attempts passed. Two calls in each setup have no final counters. Even if the missing filtered calls were free, how much unrecorded original spend would be necessary to reach the 30% target?

| Read price | Original known spend | Filtered known spend | Required extra original spend | Required average per missing original call |
| --- | ---: | ---: | ---: | ---: |
| Discounted | $0.26213610 | $0.23156610 | ≈ $0.03716702 | ≈ $0.01858351 |
| Full input | $0.37522200 | $0.34465200 | ≈ $0.07024657 | ≈ $0.03512329 |

For a chosen missing filtered total `F`, calculate `max(0, (known filtered spend + F) × original passes / (0.70 × filtered passes) − known original spend)`. Divide by the number of unmetered original calls for the per-call average. Increasing `F` increases the required original spend. With zero passes in either setup the comparison is undefined.

The [calculator](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing) changes only that assumption. These are necessary conditions for pooled savings. The actual charges remain unknown. Each round, workload and client still has its own pass and cost requirements. [Arithmetic](../../../docs/scope/missing-cost.mjs) · [Tests](../../../test/missing-cost.test.mjs)

## How the local detector works

1. The host explicitly reserves up to 2,048 output tokens for one qualifying step. Ordinary calls keep a limit of 768. The [adapter](../../../profiles/headroom.mjs) uses a temporary keyed digest of the approved project, client, model build and full request sequence. Session identifiers and linked tool invocation IDs are normalized for matching. User text, instructions, tool inputs and outputs remain intact.
2. Two separate attempts must end in the provider’s `tool-json` failure on the same sequence of requests. A trusted tool ledger must confirm the same successful read-only operations. A write, failed check, different project, different client or changed tool result prevents a match. The detector cannot learn from a user’s description of a failure.
3. Freeze the observations before evaluation. A matching request can receive the approved larger allowance once in its own session. The original client packet stays intact. There are no retries, model switches or post-processing of replies. Undo revokes the detector and clears its memory. The host must authorize any budget change. This experiment has no connection to default setup.
4. The [plan](https://github.com/DattaDhebe/ape/commit/1fcf989f9a5201a3ce4fdde6866d8fc9c9c5faee) and [implementation](https://github.com/DattaDhebe/ape/commit/22ad00b98e05bf7f646734ea82acd4e9b1037c4c) were fixed before inference. Both clients passed separate scripted activation checks. The Codex script uses a fixed elapsed-time header to exercise identical inputs. All live attempts retain actual elapsed-time headers and can decline if timing changes. Scripted calls are excluded from the measurements.

The [frozen plan](plan.json) called for 24 further sessions only if learning qualified at least one prefix. In that comparison both learning rounds would count once per client over 200 future uses, including failures. The published learning totals stand alone. The rates per million tokens are $1 for input, $4 for output, $1.25 for cache writes and $0.10 or $1 for reads. There was no hosted bill. The complete tool-turn inputs count, and local tools have no separate fee. Grading, practice probes, hardware, electricity and human time are excluded.

## Verify or reproduce

From a checkout, verify the public evidence offline with Node.js 22 or 24.

```sh
node eval/agent/headroom/run.mjs --verify
node eval/agent/headroom/report.mjs --check
node --test test/headroom-profile.test.mjs test/headroom-account.test.mjs test/headroom-verify.test.mjs test/headroom-evidence.test.mjs test/missing-cost.test.mjs
```

For a separate replication use the [club study prerequisites](../clubs/README.md#collect-an-independent-run) and a fresh checkout. The pinned runtime uses Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.26 and local Qwen3 4B Instruct. Every task has a new client home and project, a cold single-slot server and up to six model calls. A correct repair must pass the same ten tests, preserve input, pass a public check after its last save and deliver a nonempty reply.

```sh
node eval/agent/headroom/run.mjs --probe
node eval/agent/headroom/run.mjs --collect
node eval/agent/headroom/report.mjs --local
node eval/agent/headroom/report.mjs --check
```

The collector refuses to overwrite its private ledger. An interrupted run cannot be resumed as a clean study. Preserve the recorded charges. The report exports only validated counts, categories, grades and comparison flags. Keep all client messages, tool data, local digests and logs in the private checkout.
