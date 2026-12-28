# Can a local first read save a model call?

[Explore both rounds](https://dattadhebe.github.io/ape/opening-read/#sessions) · [Workload tables](results.md) · [Anonymous evidence](evidence.json) · [CSV](../../../docs/opening-read/attempts.csv) · [Protocol](plan.json)

**Keep automatic reads off.** Claude Code used 29.5% fewer tokens, spent an estimated 22.3% less and completed four more tasks correctly. Its estimated cost per success fell 50.6%. But only two Spanish tasks gained passes, writing became more expensive and fewer repairs passed independent tests. Codex gained two passes with higher token use and incomplete billing data. These results use local Qwen3 4B Instruct and illustrative prices. Ollama issued no bill.

## What changed across 144 attempts?

Each client used the same 12 projects twice per setup. Each session had one attempt, including any correction within the session. First and eventual success counts are equal. The calls column counts metered model calls, excluding the host's local decision. The ≥ symbol marks a lower bound.

| Client | Setup | First passes | Calls | Tokens | Estimated USD | USD per pass |
|---|---|---:|---:|---:|---:|---:|
| Codex | Original | 4/24 | 50 | 290,403 | $0.0700620 | $0.017516 |
| Codex | APE guide | 4/24 | 60 | 365,029 | $0.0864781 | $0.021620 |
| Codex | First read | 6/24 | ≥56 | ≥335,723 | ≥$0.0785291 | Unknown |
| Claude Code | Original | 7/24 | 63 | 184,762 | $0.1117051 | $0.015958 |
| Claude Code | APE guide | 7/24 | 57 | 169,872 | $0.1194141 | $0.017059 |
| Claude Code | First read | 11/24 | 51 | 130,188 | $0.0867489 | $0.007886 |

The guide alone increased estimated cost per success by 23.4% for Codex and 6.9% for Claude Code. Adding the early read to that guide lowered Claude Code's estimate by 53.8%. Compared with the original project, Claude Code saved 42.3% per pass in round one and 58.7% in round two. The first Codex round saved 29.2%. The second Codex round cannot establish a percentage.

**The pause matters.** Of 144 attempts, 137 completed normally, six reached the eight-call limit and one Codex repair was interrupted. All 337 known charges count. The [continuation](continuation.md) preserved the interrupted repair's three known charges and graded it as a failure. The 32 untouched sessions ran separately. Four opening comparisons used reconstructed messages. Codex round two and pooled comparisons involving First read are inconclusive. At six passes the 30% target would allow $0.0735651 in total. The known charges already exceed that budget.

## Did a saved call explain the extra passes?

All 12 fewer Claude Code calls came from repairs (41 → 29). Repairs used 56,603 fewer tokens, while the other three workloads combined used 2,029 more. Fewer calls on repairs did not improve the number of verified fixes, and one fewer saved solution passed the independent tests. The total 54,574-token reduction alone gives an incomplete picture.

The requests that gained passes used **one model call per attempt in every setup**. In Original and Guide the model answered without the required source and got the answer wrong. First read put the source in that same call. Both the answer and its supporting evidence improved. Codex received the same early source on the Spanish extraction but still gave the wrong answer twice.

## How often did a passing test mean the repair worked?

Across both clients, the three setups and two rounds there were 36 repair attempts on three distinct projects. Thirty-two saved a file that could be graded. Three closed without a save, and the interrupted attempt had no final grade. We checked each saved file independently of the agent's report.

| Requirement | Known successes |
|---|---:|
| Saved a gradeable file | 32 |
| Passed both visible cases | 21 |
| Passed the function check and all ten cases | 5 |
| Also provided all required test reports | 3 |

**16 of the 21 fixes that passed the visible cases failed independent checks.** Those checks require a runnable `solve` function, the two public and eight hidden cases, and preservation of the input. Two working files lacked a required test receipt. The cost calculation credits only the three fully delivered repairs. These are repeated attempts on a small set of projects.

The [CSV](../../../docs/opening-read/attempts.csv) leaves repair fields blank for other workloads and interrupted attempts. A missing save leaves the visible-test result blank. Zero means an observed failure. The [interactive comparison](https://dattadhebe.github.io/ape/opening-read/#sessions) shows each stage by client and setup.

## Where did accuracy change?

Each cell shows correct deliveries with Original → First read out of eight attempts for that language. No previously passing delivery was lost. A working repair can still fail delivery if a required test report is missing.

| Client | English | Spanish | French |
|---|---:|---:|---:|
| Codex | 0 → 0 | 2 → 4 | 2 → 2 |
| Claude Code | 3 → 3 | 2 → 6 | 2 → 2 |

Both clients gained the Spanish classification twice. Claude Code also gained the Spanish extraction twice. Each client received the selected source on its first metered call in all eight selected sessions. The gains involve only two distinct requests. Language and task difficulty vary together here, so the results cannot establish an advantage for Spanish in general.

Claude Code's extraction and classification passed the numerical checks against both other setups. Its writing cost per pass rose 4.0% against Original. It delivered one verified repair in each setup, while repairs passing the independent tests fell from two to one against Original. Codex delivered no verified repair and no successful extraction under Original or First read. Codex writing cost per pass rose 34.7% on the recorded calls. All three blinded AI reviewers agreed on all four criteria for each of 17 distinct writing responses.

The experiment missed both writing sources. Both agents fail the [release decision](decision.mjs). Users of normal project setup keep the original behavior.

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

Each client gets the same 12 [projects](repairs.json) and [read-only tasks](tasks.json) twice in three setups. The comparison covers 144 scheduled sessions. Each session has a fresh Git tree, the same project permissions and the same five MCP tools.

1. **Original** keeps the project's existing guidance.
2. **Guide** installs APE's current coding rule and checks it with the normal installer.
3. **First read** uses the identical guide. When selected, the local host asks the client to run its regular `read_file` tool before inference. The first paid call receives the tool output, including its full token cost. The local decision has no provider charge.

The client sees the original request in each setup. A preflight tests both clients in four fresh sessions each. It confirms the original and installed opening messages, one actual native read and three unchanged cases. After an installed trial, the harness undoes setup and checks the original instructions. The [frozen plan](plan.json) specifies versions, tool and model hashes, task order, temperature, context and cache conditions. The second round reverses the project and client order. A block starts cold and can reuse a single cache slot across its 12 sessions.

The grader requires a saved repair that passes two public and eight hidden tests. The client must receive a passing report after the final save and, when requested, a failing report before editing. Document-based answers require a metered receipt of the right source. Extraction uses exact typed JSON, classification an exact label and writing a majority from three blinded AI reviewers on each of four criteria. Each session gets one attempt of up to eight model calls including internal repairs, so first and eventual passes coincide.

The estimator counts each model call once, including failures. Rates in USD per million are $1 fresh input, $0.10 cache reads, $1.25 writes and $4 output. A second comparison treats all input as fresh. Local setup once per 200 uses, tools and the local decision have zero provider fees. Hardware, electricity, labor and offline grading are excluded. Divide all estimated spend by successes. Zero passes or missing charges leave that cost undefined.

The [release check](decision.mjs) enforces the frozen coverage requirement in addition to the numerical comparisons. It also requires a matching read receipt on the first metered call. A later read of identical content can make that timing uncertain. Neither a positive overall average nor passing a subset of workloads can qualify the selector.

Use [summary.mjs](summary.mjs) for the release decision on the public observations. It reconciles all three comparisons at both prices, including both repeats for each workload. The original verifier checks the records and numerical thresholds but can miss a workload with no selections. It also groups the host's initial read with model lookups. The [display calculation](views.mjs) counts successful host reads and model-requested reads or searches separately. Interrupted sessions have no verified tool history. Prior metered charges still count, and the affected spend is a lower bound. Full input pricing uses the same calls and cache history.

## Reproduce the calculations

Use Node.js 22 or 24 at the repository root. These commands need no model.

```sh
node eval/agent/opening-read/run.mjs audit
node eval/agent/opening-read/summary.mjs
node --test test/first-read.test.mjs "test/opening-read*.test.mjs"
```

The published run used [the continuation adapter](publication.mjs) to combine the preserved records for grading. The adapter's replay reproduced the anonymized observations. Private logs and responses are excluded. Use the public evidence to check costs, results and votes. Regrading generated text requires a new run.

To reproduce the native comparison, use the pinned client, Ollama and model versions from the plan in a fresh checkout with Git and Node.js 24.22.3. Run `node eval/agent/opening-read/run.mjs mock` to check tool delivery without inference. The `collect` action repeats those checks and runs local inference. Keep the ignored records private. A start with an unknown charge is never retried. After a complete collection, `node eval/agent/opening-read/evidence.mjs blind` prepares three private review forms. Reviewers fill only the four-bit `checks` field in rubric order. The `replicate` action computes a separate private report without overwriting public evidence.
