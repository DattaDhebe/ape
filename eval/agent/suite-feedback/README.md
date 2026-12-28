# Does shorter test feedback help coding agents?

[Interactive comparison](https://dattadhebe.github.io/ape/reporter/feedback.html) · [Workload and repeat tables](results.md) · [Attempt CSV](../../../docs/reporter/feedback.csv) · [Anonymized evidence](evidence.json) · [Frozen protocol](plan.json)

**Neither client met the target.** Across 180 sessions and 638 local model calls, estimated total spend fell 24.7% in Claude Code and rose 0.9% in Codex when we added the guide and reporter. The number of correct deliveries fell in both clients. All 21 sessions that hit the eight-call limit count as failures. All calls had usage records.

| Client | Setup | First passes | Total tokens | Estimated spend | Cost per success | Working repairs → delivered |
|---|---|---:|---:|---:|---:|---:|
| Codex | Original | 3/30 | 581,783 | $0.146895 | $0.048965 | 0 → 0 |
| Codex | Guide only | 1/30 | 656,338 | $0.165140 | $0.165140 | 5 → 1 |
| Codex | Guide + reporter | 2/30 | 612,376 | $0.148169 | $0.074085 | 2 → 2 |
| Claude Code | Original | 8/30 | 395,786 | $0.240103 | $0.030013 | 2 → 2 |
| Claude Code | Guide only | 2/30 | 366,029 | $0.207265 | $0.103632 | 1 → 0 |
| Claude Code | Guide + reporter | 4/30 | 324,926 | $0.180758 | $0.045189 | 4 → 2 |

### Why did lower spend buy fewer correct answers?

Claude Code used 17.9% fewer tokens. Counting failed tasks, its estimated spend fell from $0.2401034 to $0.1807577. Dividing by eight and four successes respectively gives a **50.6% increase** per success. It gained two repairs and lost two others, two extractions and two classifications. Cost per success rose in both rounds, by 45.0% and 56.4%.

Codex used 5.3% more tokens. It gained two verified repairs and lost three extractions. Cost per success rose **51.3%** overall. It fell 1.0% in the first round and rose 105.0% in the second. Without a cache discount, cost per success rose 57.5% for Codex and 56.2% for Claude Code.

### What does the reporter add to the guide?

Compared with the guide alone, the reporter reduced returned test output from 28,883 to 9,645 bytes in Codex and from 31,073 to 15,042 bytes in Claude Code. Test frequency also changed in Codex, from 15 to 11 runs. The estimates per success fell 55.1% and 56.4% respectively from these much weaker starting points. Codex had three fewer working repairs and its guide-only comparison had a round with zero successes. Both clients failed all classification and writing tasks with the reporter. These results support keeping it optional.

No setup passed a writing task. The three blind reviewers rated 13 distinct responses. A writing failure could reflect the rubric, missing source evidence or an incomplete session. The exact failures and matched gains matter more than a pooled percentage when a single changed answer can move the result this much.

## What changed between setups?

| Setup | Existing project rules | APE coding guide | Public test feedback |
|---|---|---|---|
| Original | Kept | No | Both suites together, Node spec |
| Guide only | Kept | Yes | Both suites together, Node spec |
| Guide + reporter | Kept | Yes | Focused suite first, then extra on a complete pass, with compact output |

The primary comparison starts from the original project. Comparing the two installed setups isolates the change in how tests run and how results reach the agent. Each had the **same five public repair examples**. When the focused run failed, only the staged version held back the regression examples. That can shorten output and also hide a useful clue.

The agent chose when to run tests with the same five project tools in all three setups. The test tool used the [actual reporter installation](../../reporter/regression/README.md#use-it-locally) in the staged setup. The normal script still works for any agent that runs `npm test`. This experiment measured agents using an isolated test tool, so it cannot establish how often they would invoke a shell command.

## What counts as correct?

- **Repairs.** Each session began with one faulty JavaScript function, one failed focused case and one failed regression case. A saved function had to pass both focused examples, three public regressions and eight independent tests, including input preservation. A delivery also required a passing test report after the last save. Three tasks explicitly required seeing a failure before editing. A parallel test requested alongside an edit cannot prove that. A passing file without the required feedback is a failed delivery.
- **Extraction and classification.** Grade the exact typed JSON or literal label. Where a request needs project data, credit a read or search only when the relevant content reached a subsequent model input. A correct guess alone fails.
- **Writing.** Require a majority of three independent AI reviewers on each of four predeclared criteria. Reviewers see the synthetic request, rubric and answer without agent, setup or cost. Identical answers for one task share a grade. AI review can be wrong.
- **All tasks.** Each attempt is one fresh session with up to eight model calls, including corrections. The agent must finish successfully. There is no second attempt, so first and eventual accuracy coincide. The test tool verifies receipt by matching returned content with a later metered call. It never counts a model's statement that tests passed as test evidence.

Each Node test run uses a separate trusted fixture and returns real spec or installed reporter output. It includes two ordinary smoke checks in each suite. Public case assertions consume scores from the [isolated function grader](../code-grade.mjs). Generated code never runs as an imported project test. Private answer files, provider logs and individual review forms stay local. Public tool byte counts measure returned text before client formatting. Inputs already include any test output seen by the model, so we do not add a separate token charge for it.

## Cost and limits

Each client used local Qwen3 4B Instruct on the same 15 projects twice per setup. Each round interleaved six repairs, three extractions, three classifications and three writing tasks across English, Spanish and French. The second round reversed task and client order. The guide-only setup was always in the middle. Each block began with a cold server, then reused the model cache within that block. Every session checked the original request, project rules and tools. The two installed setups required identical opening inputs. The original allowed just the setup difference after normalizing native session details.

The test uses Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.22 and Node 24.22.3. The local model issued no bill. Prices are illustrative USD per million tokens at $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. The second price view charges both cache categories at $1. We count setup once at 200 uses. It required no inference, and local tools incurred no provider charges. Electricity, hardware, labor and offline grading are excluded.

Cost per successful task divides the estimated spend across all attempts, including failed ones, by correct deliveries. Savings compare that ratio with the matching original. Missing usage or zero successes leave cost per success undefined. The same price and scoring rules apply to both clients. Small repeated samples cannot establish a general effect. A language slice also changes the projects, so it cannot isolate an effect of language.

## Verify the results

The [measurement commit](https://github.com/DattaDhebe/ape/commit/83639a41439e6ecfa73bf6888db069a479ebd6fa) froze the [repair projects](repairs.json), [other workloads](tasks.json), public test implementation, grader and schedule before inference. In a trusted checkout, these commands require no model or network connection.

```sh
node eval/agent/suite-feedback/run.mjs audit
node eval/agent/suite-feedback/summary.mjs
node --test test/suite-feedback-*.test.mjs
```

Use the public CSV to reprice each session, counting it only once. The task ID identifies a synthetic request across clients, setups and repeats. A blank repair field means that the check was inapplicable or unknown. A status flag records missing charges. The anonymized ledger lets readers recalculate costs, check tool timing and recompute votes. Private model outputs are needed to regrade the underlying answers.

For an independent collection use a separate checkout of this release with the pinned local runtime and empty private study ledgers. Run `node eval/agent/suite-feedback/run.mjs mock` to verify scripted tool delivery before running `node eval/agent/suite-feedback/run.mjs collect`. Collection runs 180 fresh sessions, uses local compute and refuses to overwrite earlier attempts. `publication.mjs blind` creates three local review forms. Fill only their four-bit rubric checks independently. `publication.mjs record` requires an absent evidence output and writes new anonymized data once. `publication.mjs replay` compares a local collection and reviews to the corresponding public file. Keep new results separate from the recorded study. The website exporter checks the published evidence digest.
