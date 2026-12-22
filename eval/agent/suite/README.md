# Does shorter test output make correct agent work cheaper?

**Keep the reporter optional.** With discounted cache reads, Claude Code saved an estimated 14.4% to 25.7% per correct task across the four workloads. First-pass counts held in each. Codex saved 29.4% on classification but completed fewer writing requests. No client and workload met the 30% target.

[Compare tasks in your browser](https://dattadhebe.github.io/ape/reporter/#tasks) · [Read the frozen plan](https://github.com/DattaDhebe/ape/blob/283d7dc100488385003b0a3a009454b116340efd/eval/agent/suite/plan.json) · [Inspect the anonymous evidence](evidence.json) · [Try or undo the reporter](../../reporter/README.md)

In the [previous comparison](../compact/README.md#where-the-tokens-went), shorter instructions reduced cache reuse in Codex. Here we kept the agent's instructions intact. **Full** returned the standard Node.js `spec` report. **Compact** used the [APE reporter](../../../reporter.mjs) to omit ordinary passing test lines. Both ran tests only when the agent asked. Neither setup rewrote the user request, changed the tool list, made an extra model call or edited the reply.

## Cost per correct task

Each arrow goes from Full to Compact. Attempts are per setup. Each session allowed one attempt, including internal retries, so first and eventual passes are equal. Estimated USD per pass and savings use a 90% discount for cache reads. The final column reprices all input at the fresh rate on the same calls. Negative savings mean higher cost.

| Client | Workload | Attempts | Passes | Cost per pass | Savings | Full-price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 12 | 2 → 2 | $0.029280 → $0.030086 | −2.8% | −8.6% |
| Codex | extraction | 8 | 4 → 4 | $0.002655 → $0.002151 | 19.0% | 3.0% |
| Codex | classification | 8 | 2 → 2 | $0.007273 → $0.005136 | 29.4% | 5.3% |
| Codex | writing | 8 | 6 → 4 | $0.003535 → $0.004832 | −36.7% | −47.3% |
| Claude Code | repairs | 12 | 6 → 6 | $0.015742 → $0.013476 | 14.4% | 11.9% |
| Claude Code | extraction | 8 | 8 → 8 | $0.002381 → $0.001896 | 20.4% | 11.1% |
| Claude Code | classification | 8 | 4 → 4 | $0.003820 → $0.002839 | 25.7% | 11.4% |
| Claude Code | writing | 8 | 8 → 8 | $0.002242 → $0.001743 | 22.3% | 11.3% |

**Why the different outcomes?**

- **Claude Code** used 100 calls per setup. Fresh input fell from 83,096 to 61,936 tokens. The agent completed 26 of 36 tasks in each setup, including six of 12 repairs. It saw more test reports with Compact, 32 instead of 30.
- **Codex repairs** exposed a limit of the approach. In each setup the model saw a report in only two of 12 repair sessions. Four full-report fixes and six compact-report fixes passed all ten executable tests. Just two in each setup also met the explicit verification requirements. Shortening a report cannot help the agent when it never runs the tests.
- **Codex writing** lost one pass per repeat on the same six-test project. In both Compact attempts, reviewers agreed that the answer missed the requested calculation of how many additional passing tests would bring the total to ten. The lower input cost could not offset these failures.
- **Codex classification** came closest to the goal at the discounted price. Only two of eight tasks passed with each setup. Repricing cache reads at full cost reduced the saving to 5.3%. Neither result supports a general recommendation.

## How much did the model see?

A report counts only if a subsequent metered model call contained the corresponding tool result. Across all 144 sessions the model received 94 reports in 88 sessions. Failed checks could still provide the correct evidence for a status request. For each arm the table sums the text of all delivered reports, including repeated checks.

| Client | Setup | Calls | Reports | Report bytes | Fresh input | Cached input | Output |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Full | 88 | 16 | 56,902 | 28,512 | 462,319 | 7,548 |
| Codex | Compact | 92 | 16 | 4,732 | 18,939 | 486,368 | 7,700 |
| Claude Code | Full | 100 | 30 | 124,878 | 83,096 | 185,920 | 11,257 |
| Claude Code | Compact | 100 | 32 | 14,080 | 61,936 | 173,462 | 10,510 |

The totals cover different execution paths. Tool bytes describe what the agent read. The provider meter already includes this text in input tokens. The separate [output measurement](../../reporter/README.md#what-changed) compares the exact same tests with both renderings.

## Variation between repeats

Each savings cell gives discounted / full input pricing. Each repeat contained six repairs and four tasks per other workload per setup.

| Client | Workload | Repeat 1 passes | Savings | Repeat 2 passes | Savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 1 → 1 | −0.3% / −8.1% | 1 → 1 | −5.7% / −9.2% |
| Codex | extraction | 2 → 2 | 19.0% / 3.0% | 2 → 2 | 19.0% / 3.0% |
| Codex | classification | 1 → 1 | 29.3% / 5.3% | 1 → 1 | 29.4% / 5.3% |
| Codex | writing | 3 → 2 | −29.4% / −46.7% | 3 → 2 | −41.3% / −47.9% |
| Claude Code | repairs | 3 → 3 | 15.0% / 12.1% | 3 → 3 | 13.8% / 11.6% |
| Claude Code | extraction | 4 → 4 | 18.9% / 11.1% | 4 → 4 | 22.2% / 11.1% |
| Claude Code | classification | 2 → 2 | 23.3% / 11.4% | 2 → 2 | 28.5% / 11.4% |
| Claude Code | writing | 4 → 4 | 27.0% / 11.3% | 4 → 4 | 18.9% / 11.2% |

## Method and limitations

- The [six repair projects](repairs.json) and [12 other requests](tasks.json) were independently authored and frozen before inference. Each non-code workload included one self-contained control and three requests to run the suite. The controls remained in every cost and accuracy calculation.
- For each repair, the original function failed the first public example and passed the second. Each reference passed the two public and eight hidden examples with input preservation. The saved function had to pass all ten. Every repair required a passing test result after the final save. Odd-numbered repairs also required a failing result before the first successful save. Execution order determines when a test ran. Receipt was required for both checks.
- Each [test tool call](render.mjs) ran the existing six- or 55-test companion suite on Node.js 24.22.3. The mixed suite added one intentional failure. Repairs added two public cases graded on the current function in the [isolated grader](../code-grade.mjs). The companion tests were independent of that function. Both reporters saw the same events on each call. The host rejected differences outside ordinary pass lines, and normalized local paths and timings for both. The benchmark exercised the reporter through a controlled tool. It did not run arbitrary project scripts or evaluate the separate npm setup command.
- [Delivery checks](receipt.mjs) matched tool calls and result text in metered client messages. Ambiguous duplicates received no credit. Missing reports could not earn credit on tasks that required them. Extraction required exact typed JSON and classification the exact label. Writing required a majority on each of four rubric items. Three blinded AI reviewers agreed on all criteria for all 17 distinct responses.
- Eight scripted sessions verified delivery, failed and successful checks, a rejected edit and a successful repair before measurement. The 72 measured pairs matched on the complete initial input after dropping session identifiers and metadata. Both clients used fresh disposable Git projects and isolated homes. The second repeat reversed project, setup and client order. Each 18-session block used a cold Ollama start and one warm model slot.
- Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct on Ollama 0.40.22 at temperature zero with a 24,576-token context. Each attempt allowed eight provider calls and up to 2,048 generated tokens per call. All 380 calls had verified usage. No session hit the limit.
- Prices per million tokens were $1 fresh, $0.10 cache reads, $1.25 cache writes and $4 output. There were no cache writes. Local tools and the one-time setup over 200 uses had no provider fees. Hardware, electricity and offline grading were excluded. These are estimates on one local model and a small synthetic workload. There was no provider bill.
- Cost per success divides total spend, including failed attempts, by correct completions. Savings equal one minus the ratio of Compact to Full cost per success. The decision required at least 30% savings, with 50% as the stretch goal, at both prices and in each repeat as well as overall. First passes had to hold for every subgroup, working fixes could not decline and both arms had to deliver requested reports.

## Reproduce

From a trusted checkout, recompute the published results and check the dashboard offline.

```sh
node eval/agent/suite/run.mjs audit
node eval/agent/suite/evidence.mjs verify
node --test test/suite-protocol.test.mjs test/suite-evidence.test.mjs test/suite-view.test.mjs
node scripts/export-suite.mjs
```

To collect new data, use the pinned runtime, Node.js, Git and client versions in the [plan](plan.json). Set `APE_CLAUDE_BIN` when needed. Use a fresh private trial directory and only the supplied disposable fixtures. The first command checks the clients without inference. Collection can resume only from a complete pair of blocks.

```sh
node eval/agent/suite/run.mjs mock
node eval/agent/suite/run.mjs collect
node eval/agent/suite/evidence.mjs blind
```

Give each of three independent reviewers one `suite-review-N.local.json` under `.agent-local/trials/`. Fill only `checks` with four binary digits in rubric order. Run `node eval/agent/suite/evidence.mjs replicate` for a new private report. Keep raw prompts, logs, answers and reviews local. The public record contains only anonymous IDs, run metadata, disjoint token counts, tool measurements, rubric votes and grades.
