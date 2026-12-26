# Showing one public failure on the first read

[Try the exercise and compare results](https://dattadhebe.github.io/ape/reporter/signal.html) · [Tables by repeat, price and project](results.md) · [Anonymous observations](evidence.json) · [Frozen plan](plan.json)

**The example helped both agents verify more repairs. Claude Code produced fewer working files.** Neither agent met the full cost and accuracy target. Normal setup keeps these checks off.

| Client | Feedback | Files passing all ten tests | Verified repairs | Estimated USD per verified repair |
| --- | --- | ---: | ---: | ---: |
| Codex | Manual | 5/12 | 0/12 | Undefined |
| Codex | Counts | 6/12 | 4/12 | $0.029547 |
| Codex | Example | 8/12 | 8/12 | Unknown |
| Claude Code | Manual | 9/12 | 3/12 | $0.039994 |
| Claude Code | Counts | 4/12 | 4/12 | $0.019449 |
| Claude Code | Example | 7/12 | 7/12 | $0.013259 |

These are estimated costs at discounted cache rates, including failed attempts. Each setup faced the [same six repairs](repairs.json) twice. A verified repair needs working code **and** the test results the user requested. All 15 verified repairs with Example depended on at least one automatic report. Removing those reports from the record leaves none with sufficient evidence. We cannot infer how the agents would have acted if a report had been absent.

### What changed

- **Claude Code** completed four additional verified repairs with Example versus Manual. All four were projects 1 and 5 over both repeats, where Manual had already produced working code. Project 3 stopped passing the tests in both repeats. Estimated cost per verified repair fell 66.8% with cache discounts and 69.1% at full input prices. As a separate diagnostic after collection, dividing discounted repair spend by working files gives $0.013331 → $0.013259, just 0.5% lower. Compared with Counts, Example gained three verified repairs and lost none.
- **Codex** verified three repairs with Example in the first repeat and five in the second. Compared with Counts, it gained five passes and lost project 3 in the first repeat. One Example call for project 4 in that repeat lacked usage after a tool JSON error. We kept its two metered calls, counted the attempt as failed and resumed the remaining tasks with a cold cache. The first repeat and pooled comparisons are inconclusive. Manual had no verified repairs, so its cost per verified repair is undefined even in the uninterrupted repeat.
- **All four workloads** gave Codex 6, 10 and 14 first passes out of 36 with Manual, Counts and Example. Claude Code had 9, 10 and 13. Its mixed cost per success fell 41.2% from Manual to Example with cache discounts, or 45.3% with full input pricing. Results and usage on the [read-only tasks](controls.json) were unchanged between setups. Codex classified zero of eight correctly and received none of 12 required file lookups per setup. Claude Code received six of 12 and passed two of those tasks.

We recorded 535 metered model calls and one with missing usage across 216 sessions. Each of three blinded AI reviewers scored the same ten distinct writing replies. They agreed on all four checks for each reply. Each repeat uses the same small project set. The results describe one local model and cannot predict hosted bills or other projects.

## Try the first read locally

In the [previous comparison](../changes/README.md), all seven verified repairs passed public tests on the first save. None of the six sessions that received a failure example after saving completed the repair. Would earlier feedback help?

This is an experiment for a tool host. The [exercise](../../../examples/repair-host.md#see-one-failing-case-before-editing) uses two fictional settings in memory. Run it from a checkout.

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
- Extraction requires exact typed JSON and classification the exact label. Writing needs all four criteria including length, each by majority of three blinded AI reviewers. Reviewers counted whitespace-separated words containing a letter or number, including both limits. Six requests require an observed consultation of a particular file.
- Estimated USD per million tokens uses $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. A second calculation prices all input at $1. There is no provider bill. Setup and tool fees are zero over 200 assumed uses. Local hardware, energy and offline grading costs are excluded.
- Each 18-task block starts cold. Cache reuse within a block is allowed. The second repeat reverses task and client order. Counts always runs second, so a comparison with counts may reflect ordering effects. No task is rerun after an interrupted provider response. Known calls are retained and the affected cost per success stays undefined. A zero-success arm also has undefined cost per success.
- The [30% target](../../../GOAL.md) is judged separately per client and workload at both prices, in both repeats and pooled. Losing a matched pass or reducing the number of working fixes disqualifies a result. The [plan](plan.json) also specifies required exposure and how to handle inconclusive comparisons.

## Reproduce

To check the published numbers offline, use Node.js from the repository root. These commands verify the anonymous observations, rebuild the Markdown tables and browser data, then exercise all 60 views. They need no agent or model.

```sh
node eval/agent/signal/evidence.mjs verify
node eval/agent/signal/tables.mjs
node scripts/export-signal.mjs
node --test test/signal-study.test.mjs
```

For new measurements use Git, Node.js 24.22.3 and the client versions above. Keep `codex` on your path and either put `claude` on your path or set `APE_CLAUDE_BIN`. Only collection needs the pinned local Ollama server and model from the plan. The scripted test uses a loopback server and no model.

```sh
node eval/agent/signal/run.mjs audit
node eval/agent/signal/run.mjs mock
node eval/agent/signal/run.mjs collect
node eval/agent/signal/evidence.mjs blind
```

Use a fresh checkout for a new collection. The collector keeps private ledgers under `.agent-local/trials/`. Three reviewers each fill one `signal-review-N.local.json` form, changing only `checks` to a four-digit string of zeroes and ones in rubric order. Use `node eval/agent/signal/evidence.mjs replicate` to grade privately. Do not commit the forms, session logs or model answers.

The frozen replication command prints `undefined` for its combined summary. Read `reports.counts.qualifies` and `reports.early.qualifies` in the private `signal-replication.local.json` for the two comparisons against Manual. Also check for matched first passes lost from Counts to Example before considering a change.
