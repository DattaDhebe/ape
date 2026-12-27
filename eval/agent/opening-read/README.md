# Can a local first read save a model call?

[Try the file selector](https://dattadhebe.github.io/ape/opening-read/) · [Frozen protocol](plan.json) · [First screen](../first-read/README.md)

**The selector stays off.** It chose the intended file on 4 of 9 requests that needed one. It missed both writing sources. A missed selection leaves the normal agent in charge. This screen alone measures neither agent accuracy nor cost.

## What selected a file?

The [first version](../first-read/README.md) missed an instruction to wait. It also rejected requests containing an “if” condition about the expected answer. We used those cases for development and [froze the revision](https://github.com/DattaDhebe/ape/commit/e62e8a794192b185181c3e033f23f477de062fae) before testing fresh cases by three independent authors.

| Workload | English | Spanish | French | Selected |
|---|---|---|---|---:|
| JavaScript repair | Miss | Read | Read | 2 of 3 |
| Extraction | Inline | Read | Miss | 1 of 2 |
| Classification | Miss | Read | Inline | 1 of 2 |
| Writing | Miss | Inline | Miss | 0 of 2 |

All three inline tasks contained enough information to answer directly. The selector left those alone and made no selection on [30 separate controls](controls.json). Ten controls per language covered conditions such as delayed permission, a request about a path itself or a reference to an older version. This sample cannot establish general reliability.

The [host](dispatch.mjs) passes the intact request and a list of previously approved filenames with sizes. The [selector](../../../profiles/opening-read.mjs) can propose one exact path up to 4,096 bytes. It cannot approve access. In the synthetic projects all four files are available to the same client tools. The host receives no expected answer, target label, test case or file contents for selection.

## How the native comparison works

Each client gets the same 12 [projects](repairs.json) and [read-only tasks](tasks.json) twice in three setups. The planned comparison contains 144 sessions. Each session has a fresh Git tree, the same project permissions and the same five MCP tools.

1. **Original** keeps the project's existing guidance.
2. **Guide** installs APE's current coding rule and checks it with the normal installer.
3. **First read** uses the identical guide. When selected, the local host asks the client to run its regular `read_file` tool before inference. The first paid call receives the tool output, including its full token cost. The local decision has no provider charge.

The client sees the original request in each setup. A preflight tests both clients in four fresh sessions each. It confirms the original and installed opening messages, one actual native read and three unchanged cases. After an installed trial, the harness undoes setup and checks the original instructions. The [frozen plan](plan.json) specifies versions, tool and model hashes, task order, temperature, context and cache conditions. The second round reverses the project and client order. A block starts cold and can reuse a single cache slot across its 12 sessions.

The grader requires a saved repair that passes two public and eight hidden tests. The client must receive a passing report after the final save and, when requested, a failing report before editing. Document-based answers require a metered receipt of the right source. Extraction uses exact typed JSON, classification an exact label and writing a majority from three blinded AI reviewers on each of four criteria. Each session gets one attempt of up to eight model calls including internal repairs, so first and eventual passes coincide.

The estimator counts each model call once, including failures. Rates in USD per million are $1 fresh input, $0.10 cache reads, $1.25 writes and $4 output. A second comparison treats all input as fresh. Local setup once per 200 uses, tools and the local decision have zero provider fees. Hardware, electricity, labor and offline grading are excluded. Divide all estimated spend by successes. Zero passes or missing charges leave that cost undefined.

The [release check](decision.mjs) enforces the frozen coverage requirement in addition to the numerical comparisons. It also requires a matching read receipt on the first metered call. A later read of identical content can make that timing uncertain. Neither a positive overall average nor passing a subset of workloads can qualify the selector.

Use [summary.mjs](summary.mjs) for the release decision once a complete anonymous evidence file exists. It reconciles all three comparisons at both prices, including both repeats for each workload. The original verifier checks the records and numerical thresholds but can miss a workload with no selections. It also groups the host's initial read with model lookups. The [display calculation](views.mjs) counts successful host reads and model-requested reads or searches separately. Interrupted sessions have no verified tool history. Prior metered charges still count, and the affected spend is a lower bound. Full input pricing uses the same calls and cache history.

## Reproduce the screen

Use Node.js 22 or 24 at the repository root. These commands need no model.

```sh
node eval/agent/opening-read/run.mjs audit
node --test test/first-read.test.mjs test/opening-read.test.mjs test/opening-read-decision.test.mjs test/opening-read-demo.test.mjs
```

To reproduce the native comparison, use the pinned client, Ollama and model versions from the plan in a fresh checkout with Git and Node.js 24.22.3. Run `node eval/agent/opening-read/run.mjs mock` to check tool delivery without inference. The `collect` action repeats those checks and runs local inference. Keep the ignored records private. A start with an unknown charge is never retried. After a complete collection, `node eval/agent/opening-read/evidence.mjs blind` prepares three private review forms. Reviewers fill only the four-bit `checks` field in rubric order. The `replicate` action computes a separate private report without overwriting public evidence.
