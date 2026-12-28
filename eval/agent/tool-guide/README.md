# Does naming the available tools help?

[Explore both clients](https://dattadhebe.github.io/ape/reporter/tool-guide.html#codex-combined) · [Workloads, languages and rounds](results.md) · [Download 180 attempts](../../../docs/reporter/tool-guide.csv) · [Anonymous usage and grades](evidence.json)

**Keep the tool guide off by default.** With the guide and reporter, Codex delivered three more correct repairs across 30 attempts. It used 24.7% more tokens and spent an estimated 30.5% more overall. The extra successes lowered the estimated price per success by 8.7%. Claude Code delivered one more correct writing response. Its original setup had a usage gap, so we cannot determine its savings.

| Client | Setup | First passes | Tokens | Estimated USD | USD per success | Change per success vs original |
|---|---|---:|---:|---:|---:|---:|
| Codex | Original | 7/30 | 517,899 | $0.1168215 | $0.016689 | — |
| Codex | Tool guide | 10/30 | ≥599,954 | ≥$0.1376594 | Undefined | Inconclusive |
| Codex | Guide + reporter | 10/30 | 645,832 | $0.1524397 | $0.015244 | 8.7% lower |
| Claude Code | Original | 12/30 | ≥263,109 | ≥$0.1425504 | Undefined | — |
| Claude Code | Tool guide | 12/30 | 337,098 | $0.1823889 | $0.015199 | Inconclusive |
| Claude Code | Guide + reporter | 13/30 | 313,615 | $0.1779022 | $0.013685 | Inconclusive |

The table uses discounted cache reads. A ≥ marks a known minimum. Of 180 sessions, 155 completed, 22 reached the call limit, one had a failed exit and two had unverified usage. The 598 recorded calls include the known charges from both interruptions. Completion alone does not mean a pass. Three independent reviewers graded 14 distinct writing responses.

## What changed on individual requests

- **Codex** gained four passes and lost one when we added the guide and reporter. Repair deliveries improved from 1 to 4 of 12. Six fixes passed the independent tests, up from five, though three previously working fixes stopped passing. The combined setup used 104 calls, up from 86. Estimated cost per success across all tasks rose 9.6% in round one and fell 25.9% in round two. Charging full price for all input gives an 11.6% pooled reduction. The apparent 67.5% reduction on repairs alone is inconclusive. Just one original repair passed and none passed in the second round.
- **Claude Code** gained two passes and lost one. Repair deliveries stayed at 5 of 12 and writing improved from 3 to 4 of 6. In the fully metered first round both setups passed 6 of 15, with estimated cost per success 25.2% higher for the combination. Against the guide alone, adding the reporter raised cost per success 38.8% in round one and lowered it 43.5% in round two. The pooled 10.0% reduction is inconclusive.
- **Source use** remains a problem. Each client passed all six self-contained requests in each setup. Neither started a document request with a direct read. With the guide and reporter, Codex received the required source in 2 of 12 requests and passed none. Claude Code received it in 4 of 12 and passed two. The guide alone produced the same source counts. The [results](results.md) separate obtaining evidence from answering correctly.

Neither setup met the release criteria. The guide remains an experiment in isolated projects. Installing APE does not enable it.

## What changed in the project

The [protocol commit](https://github.com/DattaDhebe/ape/commit/c26301ac61228936673c0daadfeeb293caf6922b) froze [six synthetic JavaScript repairs](repairs.json), [nine document and self-contained tasks](tasks.json), [the guide](../../../profiles/tool-guide.mjs) and the [decision rule](plan.json) before inference. The subjects differ from the [earlier reminder trial](../after-edit/README.md). Compare setups within this study, even where task IDs repeat across studies.

1. **Original** kept the project rules. On request, Node ran both public suites and returned ordinary test output.
2. **Tool guide** appended four lines to `AGENTS.md` or `CLAUDE.md` inside a disposable project. They tell the client when to answer directly, how to read a named source and how to reproduce, save and check a repair. The requested tests and output stayed the same.
3. **Guide + reporter** kept that guide and installed the [APE regression reporter](../../../profiles/regression-reporter.mjs). It shortened test output and ran the extra suite only after the focused tests passed. Comparing this setup with the guide alone isolates the reporter change.

Every attempt started with a fresh project and client home. Each client saw the same user request, existing project constraints and five restricted repository tools. The model chose whether to call them. The guide names those specific MCP tools and declines a different set. No skill invocation, extra model call or automatic file read was needed. The experiment restored the original project rules after use.

The [adapter](context.mjs) checked the guide and original rules on every turn. The collector compared openings after removing the guide from a comparison copy and normalizing volatile identifiers and times. It matched all three setups on 45 client, task and round combinations. The other 15 were in the second Claude Code round. Its original setup ran before the interruption and the other two ran under a new temporary path. The original in-memory digests were lost. We matched both installed openings with the guide included across all 60 combinations. All tokens actually delivered to the model count toward usage.

### Sessions, scoring and limitations

We ran Codex CLI 0.177.4 and Claude Code 2.1.351 with the same local Qwen3 4B Instruct model, Ollama 0.40.22 and Node.js 24.22.3. The [plan](plan.json) fixes digests, tool definitions, a temperature of zero, 24,576 context tokens, up to eight model calls per session and up to 2,048 generated tokens per call. Neither client used its hosted model.

Each round included two repairs and one task each for extraction, classification and writing in each of English, Spanish and French. One task per non-code workload was self-contained. The other two required a document. Subjects differ across languages. The same 15 requests ran twice per setup and client. Round two reversed task and client order. Each 15-session block started cold and shared a cache internally. The guide alone always ran in the middle. Two rounds on a small repeated set cannot establish a population effect.

- **Repairs** had to pass five public and eight independent executable cases without mutating inputs. Delivery also required a completed session and a passing test result that reached the model after its final save. Three projects required a failing check before the first edit. A successful tool call alone cannot establish receipt.
- **Extraction and classification** required exact typed JSON or the exact label. For every document task the required source had to reach a model request.
- **Writing** required a majority on each of four criteria. Three blinded AI reviewers worked independently. Identical responses to the same task shared votes.

Each session got one attempt, including its internal corrections. First and eventual pass counts therefore match. No failed attempt was replaced. A missing usage record fails delivery, leaves any code grade unknown and invalidates the affected cost per success. The [supplement](SUPPLEMENT.md) records the stop at attempt 105 and the accounting rules [committed before the remaining 75 sessions](https://github.com/DattaDhebe/ape/commit/69454e4527a1a74c19114436447dd0689adf7efa). The report flags comparisons with interrupted cache history or unmatched openings, including pooled numbers.

### How to read the prices

Ollama issued no bill. The discounted estimate applies $1 per million fresh input tokens, $0.10 for cache reads, $1.25 for writes and $4 for output. The full-price view charges all input at $1 on the same calls. Input already includes tool results delivered to the model. Local tools and one setup spread over 200 uses cost zero provider dollars. The estimates exclude electricity, hardware and offline grading.

Cost per success divides all charges, including failures and internal corrections, by successful deliveries. Savings equal one minus the ratio of new to original cost per success. Zero successes or missing usage leave that side’s cost per success and the comparison undefined. Known charges still count toward the reported minimum spend.

The [30% target](../../../GOAL.md) must hold per client, workload and overall, in each round and pooled, at both prices. The study also requires complete usage, zero lost first passes and no drop in working repairs. The combined setup must pass against both the original and the guide alone. The stretch goal is 50%.

## Check the published numbers

Run these commands from the repository root. They use the public observations and require no model or account.

```sh
node eval/agent/tool-guide/run.mjs audit
node eval/agent/tool-guide/summary.mjs
node --test test/tool-guide.test.mjs test/tool-guide-supplement.test.mjs test/tool-guide-demo.test.mjs test/tool-guide-results.test.mjs
node scripts/export-tool-guide.mjs
```

The [CSV](../../../docs/reporter/tool-guide.csv) contains one row per attempt. Blank tool fields on interrupted sessions indicate unknown activity. The [observations](evidence.json) let readers check timing, grades, vote aggregation and charges. Regrading raw responses requires the private records. Client conversations, raw responses and review forms stay local.

### Collect a separate replication

1. Use a trusted checkout of this publication with an empty private trial directory. Put the pinned clients, Git, Node.js and Ollama on your path, with the exact model available locally. You can also set `APE_CLAUDE_BIN` to the Claude Code executable.
2. Run `node eval/agent/tool-guide/run.mjs mock` to check matching openings, a failure, a save and a passing check in both clients with scripted replies. The [separate submission hook check](hook-delivery.md) tests whether a stopped request can deliver exact JSON. Neither scripted check measures model accuracy.
3. Run `node eval/agent/tool-guide/run.mjs collect` for 180 local sessions. The collector rejects mismatched versions and refuses to overwrite attempts. It can resume only after a complete group of three setups.
4. Run `node eval/agent/tool-guide/publication.mjs blind`. Give each of three independent reviewers one private form. Have each reviewer fill only the four binary `checks` per response, in rubric order.
5. Preserve the published evidence under another name in that separate checkout. Run `node eval/agent/tool-guide/publication.mjs record` to create a new evidence file only if absent, then `node eval/agent/tool-guide/publication.mjs replay` to compare it with the matching private collection and forms. Use `node eval/agent/tool-guide/summary.mjs` to summarize the replication. The website exporter accepts only the original published evidence digest.
