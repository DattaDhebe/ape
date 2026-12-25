# Showing one public failure on the first read

[Practice with a reminder bug](../../../examples/repair-host.md#see-one-failing-case-before-editing) · [Frozen plan](plan.json) · [Six code repairs](repairs.json) · [Twelve other requests](controls.json)

In the [previous comparison](../changes/README.md), all seven verified repairs passed public tests on the first save. None of the six sessions that received a failure example after saving completed the repair. Would earlier feedback help?

This is an experiment for a tool host. Ordinary APE project setup leaves automatic checks off. The exercise uses two fictional settings in memory. From a checkout, run the following command.

```sh
node examples/repair-host.mjs --preview-signal
```

The first full read of the reminder settings shows the existing interval, a failing test count and the approved case that expects 15 minutes. The first save fixes the interval but breaks the repeat count. The number of failures stays the same. A manual check verifies the final edit.

## How the comparison works

We [froze the comparison](https://github.com/DattaDhebe/ape/commit/a9e4279d127e021b656fb1f0e10c1108fedc7d3b) before collecting any model answers. Two independent authors prepared 18 new fictional projects. Codex CLI 0.177.4 and Claude Code 2.1.351 each run all three setups twice, for 216 sessions. The clients keep their stock instructions, existing project policy and five identical tools. Both use Qwen3 4B Instruct on local Ollama 0.40.22 with temperature zero. Each project starts clean with its original request.

| Setup | First complete target read | First accepted save | Manual test command |
| --- | --- | --- | --- |
| Manual | File | Confirmation | Full output |
| Counts | File and test totals | Confirmation and fresh totals | Full output |
| Example | File, totals and one failing public case | Confirmation and fresh totals | Full output |

The example shows public input and expected output. The suite runs before the host selects a failing case. An earlier manual test or accepted save cancels the starting check. A full report from a manual test can already include the public failures. The experiment changes when the agent sees that information. All later saves need manual verification. No automatic checks run on read-only tasks.

The [study adapter](../../../profiles/read-example.mjs) consumes only fixed, trusted runner results. The [practice adapter](../../../profiles/first-failure.mjs) also copies and validates the result fields before passing them to the study logic. An application must separately authorize the suite and sharing each example. No private test data or model output belongs in that list.

## Scoring and cost

- One attempt allows up to eight model calls and 2,048 output tokens per call. There are no external retries. First-attempt and eventual accuracy coincide. Every metered call counts, including failures.
- A repair must pass two public and eight hidden tests without changing inputs. The agent must receive a passing result after its last save. Three projects also require a failed result before the first edit. We check receipts in metered requests against the tool and result, including timing.
- Extraction requires exact typed JSON and classification the exact label. Writing needs all four criteria including length, each by majority of three blinded AI reviewers. Six requests require an observed consultation of a particular file.
- Estimated USD per million tokens uses $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. A second calculation prices all input at $1. There is no provider bill. Setup and tool fees are zero over 200 assumed uses. Local hardware, energy and offline grading costs are excluded.
- Each 18-task block starts cold. Cache reuse within a block is allowed. The second repeat reverses task and client order. Counts always runs second, so a comparison with counts may reflect ordering effects. No task is rerun after an interrupted provider response. Known calls are retained and the affected cost per success stays undefined. A zero-success arm also has undefined cost per success.
- The [30% target](../../../GOAL.md) is judged separately per client and workload at both prices, in both repeats and pooled. Losing a matched pass or reducing the number of working fixes disqualifies a result. The [plan](plan.json) also specifies required exposure and how to handle inconclusive comparisons.

## Reproduce

Use Git, Node.js 24.22.3 and the client versions above. Keep `codex` on your path and either put `claude` on your path or set `APE_CLAUDE_BIN`. Only collection needs the pinned local Ollama server and model from the plan. The scripted test uses a loopback server and no model.

```sh
node eval/agent/signal/run.mjs audit
node eval/agent/signal/run.mjs mock
node eval/agent/signal/run.mjs collect
node eval/agent/signal/evidence.mjs blind
```

Use a fresh checkout for a new collection. The collector keeps private ledgers under `.agent-local/trials/`. Three reviewers each fill one `signal-review-N.local.json` form, changing only `checks` to a four-digit string of zeroes and ones in rubric order. Use `node eval/agent/signal/evidence.mjs replicate` to grade privately. Do not commit the forms, session logs or model answers.
