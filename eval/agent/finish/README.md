# Can a verified repair skip the final model call?

[Compare all three setups](https://dattadhebe.github.io/ape/reporter/finish.html#comparison) · [Download CSV](https://dattadhebe.github.io/ape/reporter/finish.csv) · [Try the stopping rule](https://dattadhebe.github.io/ape/reporter/finish.html#example)

**Claude Code used 11.5% fewer tokens and delivered 12 of 24 requests correctly, up from 7. Codex used 4.7% more tokens and went from 0 to 7 correct deliveries.** This comparison covers 144 matched sessions on the same local Qwen3 4B Instruct model. The extra host behavior stays off in normal APE setup.

## Before and after

Both clients received the same user requests with the same tools and project guidance in three setups. **Receipts** supplies missing test results. **Local finish** also lets the host deliver counts directly when they answer the whole request. Each setup includes 12 repair attempts and 12 read-only attempts per client.

### Codex

| Both rounds | Agent alone | Receipts | Local finish |
|---|---:|---:|---:|
| First passes | 0/24 (0.0%) | 4/24 (16.7%) | 7/24 (29.2%) |
| Working repairs | 7 | 9 | 9 |
| Model calls | 67 | 69 | 69 |
| Local replies | 0 | 0 | 3 |
| Metered tokens | 388,225 | 398,646 | 406,329 |
| Estimated spend | $0.092166 | $0.091632 | $0.096278 |
| Cost per success | No passes | $0.022908 | $0.013754 |
| Spend at full input price | $0.414847 | $0.423231 | $0.433293 |
| Cost per success at full input price | No passes | $0.105808 | $0.061899 |

### Claude Code

| Both rounds | Agent alone | Receipts | Local finish |
|---|---:|---:|---:|
| First passes | 7/24 (29.2%) | 12/24 (50.0%) | 12/24 (50.0%) |
| Working repairs | 11 | 11 | 11 |
| Model calls | 88 | 88 | 80 |
| Local replies | 0 | 0 | 8 |
| Metered tokens | 282,844 | 282,844 | 250,191 |
| Estimated spend | $0.148675 | $0.148675 | $0.134525 |
| Cost per success | $0.021239 | $0.012390 | $0.011210 |
| Spend at full input price | $0.324607 | $0.324607 | $0.286932 |
| Cost per success at full input price | $0.046372 | $0.027051 | $0.023911 |

## Which change helped?

**Claude Code.** All 12 final repair files matched across the three setups in the private replay. Six automatic test runs supplied missing evidence. With those results, verified repairs rose from 5 to 10 out of 12 while working files stayed at 11. With receipts alone, cost per successful task on the full mix fell 41.7% at the example prices even though total spend was unchanged.

Adding direct replies kept 12 first passes and cut estimated spend another 9.5% relative to receipts. For all eight direct replies, the earlier calls had the same recorded token counts as their paired receipts runs. The eight omitted last calls accounted for 32,653 tokens. **One direct reply reported passing project tests on a file that failed independent tests.** The same file also failed with ordinary continuation. The grader rejected it in every setup.

Against the agent alone, the combined setup cut estimated cost per success by 47.2% at discounted prices and 48.4% at full input prices. Discounted savings were 39.9% and 54.6% in the two rounds. This meets the 30% target on this local mix. The 50% stretch did not hold in both rounds. Repair-only cost per successful delivery fell 55.8% pooled at discounted prices. Direct delivery alone did not reach 30%.

**Codex.** Seven baseline files worked but no task met all delivery requirements. A percentage reduction from the baseline cost per success is undefined. With both changes, 9 of 12 files worked and 7 met delivery requirements. One previously working file regressed. Estimated total spend rose 4.5%.

Comparing receipts with local finish, the two setups each produced nine working repairs. Two previously working files regressed and two others improved. One delivered pass was lost and four gained. Only one of three direct replies had exactly the same earlier token counts as its paired run. Both setups made 69 model calls overall. The 40.0% pooled drop in estimated cost per success against receipts fails the paired comparison and cannot be attributed to skipping a final call.

**Other workloads.** Neither client passed an extraction or classification request in any setup. Codex passed no writing requests. Claude Code passed two of four each time. No read-only task ran a check or received a local reply. Every session ended with metered usage. The [CSV](../../../docs/reporter/finish.csv) separates both rounds, each workload, each agent and every pair of setups.

## Where could the host answer?

These rows compare **receipts → local finish** at the discounted input prices. Groups use the original permissions, including every failure and every request on which the host left the ordinary model call in place. The last column counts replies that passed independent grading out of those delivered locally. The groups provide context for the frozen comparison.

| Client | Request | First passes | Working fixes | Calls | Metered tokens | Est. spend | Correct local replies |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Counts accepted | 3/8 → 6/8 | 5 → 6 | 37 → 38 | 215,272 → 228,937 | $0.049783 → $0.055540 | 3/3 |
| Codex | Explanation required | 1/4 → 1/4 | 4 → 3 | 20 → 19 | 118,882 → 112,900 | $0.027270 → $0.026159 | None issued |
| Codex | Read-only | 0/12 → 0/12 | — | 12 → 12 | 64,492 → 64,492 | $0.014579 → $0.014579 | None issued |
| Claude Code | Counts accepted | 7/8 → 7/8 | 7 → 7 | 45 → 37 | 133,965 → 101,312 | $0.067105 → $0.052955 | 7/8 |
| Claude Code | Explanation required | 3/4 → 3/4 | 4 → 4 | 31 → 31 | 123,417 → 123,417 | $0.054557 → $0.054557 | None issued |
| Claude Code | Read-only | 2/12 → 2/12 | — | 12 → 12 | 25,462 → 25,462 | $0.027013 → $0.027013 | None issued |

A user who needs an explanation must still receive one. The host left the model call in place on every such request. Local check results alone cannot establish whether the code implements the whole requirement.

## Grading checks

Three reviewers scored 35 distinct anonymous assignments. Their votes differed on one assignment. While models were still running, an interim check counted four working Claude Code files in the second local-finish round. The completed grading pass, anonymized review export, standalone rerun of the repair tests and replay of the full evidence each counted six. The two provisional failures did not reproduce. The [grader](../code-grade.mjs) can return false on worker errors and timeouts as well as wrong outputs. The interim check did not preserve the cause. The published totals use the post-collection grading specified in the plan.

## Earlier interruption

The first Codex collection stopped by request. Its baseline block completed 12 sessions. The receipts block completed eight, then stopped during the ninth. A later attempt to resume failed the opening-input check before inference. We preserved these ledgers and collected a fresh matched set from the beginning using the unchanged protocol.

| Separate collection | Recorded calls | Fresh input | Cache reads | Cache writes | Output | Estimated spend | Full input price |
|---|---:|---:|---:|---:|---:|---:|---:|
| Agent alone | 37 | 11,358 | 201,319 | 0 | 4,912 | $0.0511379 | $0.232325 |
| Receipts, interrupted | 25 | 8,607 | 131,704 | 0 | 2,726 | ≥$0.0326814 | ≥$0.151215 |

These 62 calls add at least 360,626 tokens and $0.0838193 at the discounted rates to the research effort. A generation in progress at cancellation could add more. The interrupted set has no local-finish arm. Combining its results with the matched set would give two setups extra attempts. No cost-per-success claim includes this unpaired set.

## How to read the comparison

[Plan and source hashes](plan.json) · [Approval and stopping rules](DESIGN.md) · [Public evidence](evidence.json) · [Example integration](../../../examples/finish.md)

We froze the protocol in [b62f3e7](https://github.com/DattaDhebe/ape/commit/b62f3e7102da9e3178e6371c9df19f9670d5298c) before starting inference. The [earlier analysis](opportunity.mjs) located 24 successful test runs followed by a model response without tools. The new tasks test whether a host can avoid that response while still delivering what the user asked for.

- **Agent alone** delivers the model reply and any available manual test results.
- **Receipts** also runs a missing test just before the first save and a missing final check on normal completion. The model still gets its usual turns.
- **Local finish** adds permission for a trusted host to answer with counts after a passing agent-requested check. A real failure before the edit, changed revision, matching current test result and one final check with no pending work are required. The client must end normally with the exact counts once. Only four of six repairs allow this. Two also need an explanation.

The same 12 independently prepared requests run twice per setup in each native client. Codex CLI 0.177.4 and Claude Code 2.1.351 use the same local Qwen3 4B Instruct model on Ollama 0.40.22. Each block starts with a cold cache, then allows reuse across its 12 fresh sessions. Round two reverses task and setup order. Tool definitions, original request, client roles, project contents and initial input hashes match within each comparison. Cache hits later in an attempt can differ. Temperature is zero, context is 24,576 tokens, and each attempt allows up to eight requests with up to 2,048 output tokens per generation.

**Accuracy** counts successful first attempts. Eventual accuracy is identical because the study has no external retries. Failed sessions and every correction within a session count toward spend. A working file passes two project cases and eight independent cases without changing the input. A delivered repair additionally needs the actual before and after test results and a truthful reply, including the requested explanation when applicable. Two extraction and two classification tasks need exact answers. Two writing tasks need the requested word range and four rubric passes. Each read-only workload has one task that needs a confirmed file read.

Three blinded AI reviewers score the writing and check otherwise qualifying repair replies against anonymous execution facts. Each required criterion needs a majority. Identical assignments share votes. The votes allow replay of the grade but cannot substitute for independent human review.

**Cost** uses the measured token counts and example USD rates per million of $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The second calculation prices all input at $1. The local model issued no bill. Local setup amortized over 200 uses, project tools and locally returned counts have zero provider fees. Hardware, power, labor and evaluation overhead are excluded. Set a fee per test suite in the interactive report to check how that affects each comparison.

We divide total spend by successes. Zero passes leave cost per success undefined. The 30% goal and 50% stretch require complete charges for the client, no lost paired passes or working files, actual use of the intervention, and the specified savings at both prices in each round and overall. A single round or workload cannot establish a general saving. The small sample, synthetic tasks and local model limit generalization to hosted models or different projects.

This experiment uses a serialized host for fixed projects. It knows which checks and answer formats are allowed. It cannot infer approval from the request. The fixture adapter relies on native clients to finish pending work and provide well-formed events. External hosts must track pending calls and correlate the exact call ID themselves. The [callback](../../../profiles/finish-repair.mjs) returns `null` to leave the next turn alone when its conditions fail.

## Reproduce the results

From the repository root with Node.js 22 or 24, run these offline checks.

```sh
node eval/agent/finish/run.mjs audit
node eval/agent/finish/evidence.mjs verify
node eval/agent/finish/tables.mjs markdown
node eval/agent/finish/breakdown.mjs
node --test "test/finish-*.test.mjs"
```

Omit `markdown` to print the CSV. Each pair has its own `from` and `to` setups. `baseline` means agent alone, `receipts` includes automatic checks and `optimized` adds the local reply. Positive savings mean lower cost per success. Positive spend or token changes mean increases. Blank fields indicate undefined comparisons. The CSV covers both input prices and zero test fees. Tests rebuild the browser data, tables and CSV from the public evidence.

In [evidence.json](evidence.json), each charge lists fresh input, cache reads, cache writes and output. Each tool event lists the operation, turn and success. Completed checks add the passed count and the turn where the model saw the result, if any. `host` lists additional tests. `user` records the initial and final results supplied to the user. A `finish` flag records a local reply. The last check of such a reply has no billed model observation.

For a new run use a separate clean checkout, the exact executables, model digest and settings from the plan, and only these synthetic projects. Run `node eval/agent/finish/run.mjs mock` for fresh client activation checks. Change `mock` to `collect` for real local inference. Resume only at complete block boundaries with matching opening hashes. A different temporary workspace can change an opening. If the runner rejects it, preserve the prior ledgers and start a separate matched collection. Never use the synthetic test server on an external project.

Run `node eval/agent/finish/evidence.mjs panel` and give the anonymous panel alone to three independent reviewers. In the ignored `.agent-local/trials` folder, save `finish-votes-1.json` through `finish-votes-3.json` as mappings from review ID to the ordered string of one or four binary votes. Change `panel` to `export` to generate the aggregate files in that folder. Use `replay` on the original run to check agreement with published data. Keep raw ledgers, answers, edits and individual review files private.
