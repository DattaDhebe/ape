# Showing two examples before a repair

[Frozen design](https://github.com/DattaDhebe/ape/blob/6ffaf2ce6fc9183c425b5327de87feed2036593b/eval/agent/public-pair/DESIGN.md) · [Interruption and follow-up](continuation.md) · [Formatter](../../../profiles/public-pair.mjs) · [Local provider adapter](context.mjs)

## Results

[Interactive comparison](https://dattadhebe.github.io/ape/reporter/public-pair.html) · [Rounds, costs and regressions](results.md) · [96 attempts](../../../docs/reporter/public-pair.csv) · [Anonymous evidence](evidence.json)

**Leave examples disabled.** Among 96 attempts, 86 sessions finished normally, nine hit the eight-call limit and one was interrupted. The estimates include 578 metered calls. The table uses discounted cache reads. A ≥ sign marks a known minimum.

| Manual → examples enabled | Verified | Working files | Calls | Tokens | Estimated USD per verified fix |
|---|---:|---:|---:|---:|---:|
| Codex | 13/24 → 10/24 | 17 → 13 | 139 → 145 | 866,890 → 917,958 | $0.0159526 → $0.0227219 |
| Claude Code | 18/24 → 15/24 | ≥18 → 15 | ≥147 → 147 | ≥449,229 → 466,472 | Unknown → $0.0159472 |

Codex gained three verified fixes and lost six. Estimated cost per verified repair increased 48.01% in round one and 36.26% in round two, or 42.43% overall. At full input price the overall increase was 38.33%.

Claude Code lost three verified fixes. Its combined cost change is unknown because [one manual session was interrupted](continuation.md). In round two it verified 10 → 9 of 12 and cost per verified repair rose 21.73% at discounted rates and 19.76% at full price.

Examples appeared in 13 of the 24 experimental Codex sessions and 10 of 24 Claude Code sessions. Repeated conversation history carried the examples in 55 and 35 model inputs respectively. Four of the nine lost passes occurred without examples. Codex also changed outcomes on [five projects between manual rounds](results.md#how-often-did-the-same-setup-change-outcomes). These differences limit how confidently we can attribute a regression to the extra context. Only the final saved code was graded.

## What changes

The user describes a JavaScript repair in ordinary English, French or Spanish. Both setups start with native project instructions, a clean Git project, the same request and the same five tools. The client has to save a fix and request the project tests. Neither setup runs a test or edits code on the user's behalf without an agent tool call.

The experimental host may append the two registered public inputs and expected outputs to the first full read of the repair file. The original source stays intact. The examples contain no run status or generated solution. The model sees them in the same place on later calls that repeat this history, so their token cost can recur. No extra inference is used.

The host requires explicit permission to share those examples. It checks the exact path and source snapshot. An earlier check or edit, ambiguous results, partial reads or missing permission keep the manual workflow. Projects 01, 05 and 09 withhold permission. These projects and every other fallback remain in the main comparison. Language groups have different projects, so differences may reflect difficulty.

The experiment requires a trusted local provider adapter. Regular APE setup does not register any examples, intercept requests or change file reads.

## What counts

A working repair changes the target and passes two focused tests, three public regressions and eight withheld cases without modifying inputs. A verified repair must also finish normally and receive the passing nine-test project report on the last save. The project suite includes four smoke tests. Odd-numbered tasks also require receiving a failing report before the first edit request. Merely seeing the expected examples does not count as testing.

Each session permits one attempt with up to eight model calls including corrections. First and eventual verification counts coincide. Sessions that fail, hit the limit or exit early remain in both the accuracy denominator and the usage totals. An incomplete attempt with unknown final usage is a failure and has only a lower bound on spend. Comparisons affected by a missing charge stay inconclusive for the entire matched round and when pooled. Cost per success is undefined if there are no successes.

Each agent attempts all twelve projects in each setup twice. Round two reverses client, setup and task order. Each block begins cold with a single cache slot. During collection, matching opening inputs are checked before tool use. The Claude Code interruption required one extra cold segment in its first manual block. The ten reconstructed opening checks cannot verify the original matches. See the [deviation from the plan](continuation.md).

## Prices and decision

We estimate USD per million tokens at $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. A second estimate prices every input at $1. Setup once over 200 uses, local tools and the formatter incur zero provider charges. The estimates include every recorded call and exclude hardware, time and grading. There was no provider bill.

Cost per success divides all spending by verified repairs. Savings equal one minus experimental cost per success divided by manual cost per success. The pilot requires at least one delivery before a write, no lost verified or working repairs, and at least 30% savings at both prices in both rounds and overall. The stretch target is 50%. Reversing outcomes, conflicting decisions or missing prices are inconclusive. A pilot cannot establish results on other workloads, hosted models or default project setup.

## Reproduce

Check the public data with Node.js 24 from the repository root.

```sh
node eval/agent/public-pair/run.mjs audit
node eval/agent/public-pair/report.mjs verify
node scripts/export-combined-checks.mjs --public-pair
node --test test/public-pair*.test.mjs test/combined-checks-demo.test.mjs
```

The audit grades the supplied starting functions and references. The verifier checks the frozen study, anonymous schedule, grades, observed test timing, attachment bounds and call accounting. It cannot reconstruct client traffic or regrade generated edits without private files. Public evidence contains no generated edits, model responses or private prompts.

For independent replication use a separate checkout of the published code and a fresh workspace. Move only the new checkout's copies of the published evidence and digest aside before recording, or use a separate branch without those two generated files. The collector rejects duplicate starts and the recorder refuses to overwrite files. Use Git and the precise [runtime versions and model digest](../observed-failure/plan.json) with Codex on PATH, `APE_CLAUDE_BIN` set to the Claude Code executable and `OLLAMA_MODELS` pointing at the installed model store.

```sh
node eval/agent/public-pair/run.mjs mock
node eval/agent/public-pair/run.mjs collect
node eval/agent/public-pair/report.mjs record
node eval/agent/public-pair/report.mjs replay
```

The scripted probe uses fresh native clients, a separate example and a local provider without inference. The live collector repeats that probe and then runs the experiment, which can take several hours. The separate `followup.mjs` command and the `followup` recording mode are only for the exact original interrupted private ledgers. Keep the contents of `.agent-local` private.
