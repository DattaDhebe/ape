# Does showing a failed public test help?

**Keep examples and automatic checks opt-in.** Claude Code passed the same six repairs with an example as with a generic reminder, using 60 model calls instead of 68. Estimated cost per correct repair rose 2.8% with discounted cache reads and fell 7.1% at full input prices. Codex passed one more repair with the example setup, but that session never received an example. Missing usage prevents a pooled Codex cost comparison.

[Try the practice edit](https://dattadhebe.github.io/ape/reporter/recovery.html?study=example#practice) · [Compare both agents and change fees](https://dattadhebe.github.io/ape/reporter/recovery.html?study=example) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/0bce88dbe175a07036c2c02cb527adeca0d621a0/eval/agent/example/plan.json) · [Anonymous evidence](evidence.json)

## What changed

The [previous study](../recovery/README.md) found only two verified repairs among 11 sessions that received a reminder. We froze 18 new synthetic projects before measurement. Each client tried each project twice in each of three setups, for 216 fresh sessions.

1. **Original** kept existing project rules and full test reports on demand.
2. **Reminder** added the APE coding guide and a separately authorized test host. The host attached counts on the first successful source read, unless a test or save came first, and after every successful save. When consecutive checks failed and a save left the pass count unchanged or lower, the host suggested comparing a failing case with the request. This happened at most once per session.
3. **Example** replaced just that suggestion with [one approved public input and expected result](../../../profiles/repair-example.mjs). The host used the first failed public case from the same run against the saved version. Choosing the message required no additional test or model call.

All setups kept the user's words, tools, permissions and on-demand reports. Read-only projects had no automatic checks or messages. Both installed setups used `node cli.mjs setup --agent all --yes` followed by `--check`. Regular setup installs only the guide. The host needs separate permission to test and to share examples. [Try it with a local MCP client](../../../examples/repair-host.md#show-a-failing-example).

The evidence keys `baseline`, `counts` and `optimized` correspond to Original, Reminder and Example. Original → Example measures the combined change. Reminder → Example isolates the choice of message on repair projects.

## First attempts and estimated cost per success

The primary comparison is Original → Example. Each session counts as one attempt with up to eight calls including tool use and internal corrections. There were no external retries, so first and eventual passes are identical. The tables count all metered calls and include failures in spending. Negative savings mean higher cost per pass. Full input removes the cache discount.

| Agent | Workload | First passes | Metered calls | Estimated USD per pass | Savings | Full input | 30% goal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 1 → 8 of 12 | 65 → 57 | $0.114177 → Undefined | Undefined | Undefined | Inconclusive |
| Codex | Extraction | 6 → 6 of 8 | 12 → 12 | $0.002179 → $0.002196 | −0.8% | −1.4% | Inconclusive |
| Codex | Classification | 4 → 6 of 8 | 14 → 14 | $0.003134 → $0.002347 | 25.1% | 31.4% | Inconclusive |
| Codex | Writing | 2 → 3 of 8 | 18 → 14 | $0.010851 → $0.006734 | 37.9% | 46.4% | Inconclusive |
| Claude Code | Repair | 7 → 6 of 12 | 65 → 60 | $0.014594 → $0.016365 | −12.1% | −10.6% | Missed |
| Claude Code | Extraction | 6 → 4 of 8 | 16 → 12 | $0.003922 → $0.005201 | −32.6% | −12.6% | Missed |
| Claude Code | Classification | 6 → 6 of 8 | 14 → 14 | $0.003835 → $0.003956 | −3.1% | −3.4% | Missed |
| Claude Code | Writing | 4 → 2 of 8 | 14 → 14 | $0.005477 → $0.011080 | −102.3% | −104.7% | Missed |

**Across all 36 attempts per setup**, Claude Code lost six matched passes and gained one. It lost the archery repair, extraction 03 and writing 01 in both repeats, and gained the skyline repair in repeat one. It used 7.8% fewer tokens yet cost 23.5% more per successful task with discounted cache reads, or 20.2% more at full input prices. Both installed setups passed the same tasks in each repeat.

| Agent | Setup | First passes | Calls with usage | Fresh input | Cache reads | Output | Total tokens | Estimated USD per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Original | 13/36 | 109 | 35,806 | 607,576 | 16,231 | 659,613 | $0.012422 |
| Codex | Reminder | 21/36 | 94 of 95 | 41,499 | 513,132 | 12,007 | ≥566,638 | Undefined |
| Codex | Example | 23/36 | 97 of 98 | 44,108 | 535,644 | 13,272 | ≥593,024 | Undefined |
| Claude Code | Original | 23/36 | 109 | 98,202 | 187,626 | 13,411 | 299,239 | $0.007418 |
| Claude Code | Reminder | 18/36 | 108 | 89,087 | 193,204 | 13,445 | 295,736 | $0.009010 |
| Claude Code | Example | 18/36 | 100 | 89,734 | 171,755 | 14,494 | 275,983 | $0.009160 |

**Two interrupted Codex attempts.** We recorded usage on 617 calls. In Example repeat one the domino repair had seven metered calls before a missing final response (`no-final`). In Reminder repeat two the skyline repair had two before an incomplete tool response (`tool-json`). Each interruption counts as a failed attempt, retains prior charges and adds one unknown charge. All token columns for those setups are lower bounds. There were zero metered cache writes. We restarted the server cold for remaining projects, without retrying either interruption. Changed cache history makes all pooled Codex comparisons inconclusive, including the read-only tasks with complete usage.

### Variation across repeats

We reversed client and project order between repeats. The two outer setups changed places for each client. Reminder stayed in the middle. These are repeated measurements on the same projects.

| Agent | Workload | Passes 1 | Passes 2 | Savings 1 | Savings 2 | Full input 1 | Full input 2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 0 → 4 of 6 | 1 → 4 of 6 | Undefined | 77.3% | Undefined | 78.2% |
| Codex | Extraction | 3 → 3 of 4 | 3 → 3 of 4 | −0.8% | −0.8% | −1.4% | −1.5% |
| Codex | Classification | 2 → 3 of 4 | 2 → 3 of 4 | 25.1% | 25.2% | 31.4% | 31.4% |
| Codex | Writing | 1 → 2 of 4 | 1 → 1 of 4 | 55.3% | 4.6% | 59.9% | 19.3% |
| Claude Code | Repair | 3 → 3 of 6 | 4 → 3 of 6 | 6.4% | −31.3% | 7.3% | −28.9% |
| Claude Code | Extraction | 3 → 2 of 4 | 3 → 2 of 4 | −30.9% | −34.1% | −12.6% | −12.6% |
| Claude Code | Classification | 3 → 3 of 4 | 3 → 3 of 4 | −3.1% | −3.1% | −3.4% | −3.4% |
| Claude Code | Writing | 2 → 1 of 4 | 2 → 1 of 4 | −102.2% | −102.4% | −104.6% | −104.7% |

Codex had zero successful repairs in Original repeat one, so its cost per pass is undefined. The second repeat's 77.3% saving relies on just one Original pass. Writing savings ranged from 4.6% to 55.3%. Neither result supports a general savings claim.

## Did the example itself help?

The first two data columns show Original / Reminder / Example. Prices use discounted cache reads. The last column compares the two installed setups. Changes on read-only tasks cannot be attributed to an example because those projects had no eligible saves.

| Agent | Workload | First passes | Metered calls | Reminder USD per pass | Original → Reminder savings | Reminder → Example savings |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 1/7/8 | 65/53/57 | Undefined | Undefined | Undefined |
| Codex | Extraction | 6/6/6 | 12/12/12 | $0.002197 | −0.8% | 0.0% |
| Codex | Classification | 4/6/6 | 14/14/14 | $0.002347 | 25.1% | 0.0% |
| Codex | Writing | 2/2/3 | 18/15/14 | $0.012456 | −14.8% | 45.9% |
| Claude Code | Repair | 7/6/6 | 65/68/60 | $0.015915 | −9.1% | −2.8% |
| Claude Code | Extraction | 6/4/4 | 16/12/12 | $0.005201 | −32.6% | 0.0% |
| Claude Code | Classification | 6/6/6 | 14/14/14 | $0.003956 | −3.1% | 0.0% |
| Claude Code | Writing | 4/2/2 | 14/14/14 | $0.011080 | −102.3% | 0.0% |

The two additional Codex passes relative to Reminder were writing 04 in repeat one and skyline in repeat two. Neither received an example. The matched skyline session in Reminder was interrupted. Codex received no metered generic reminder in repeat two.

**Why fewer calls can cost more.** For Claude Code repairs, switching from Reminder to Example removed 21,449 cache reads but added 647 fresh input tokens and 1,049 output tokens. At $0.10 per million cache reads and $4 per million output tokens, the extra output alone cost more than the saved reads. At full input prices the example saved $0.016606 across the 12 repairs. The five extra test runs would consume that saving at about $0.00332 each.

**Test fees also affect the primary comparison.** Claude Code used 15 runs in Original and 32 in Example. With cache discounts, the estimated increase per correct repair went from 12.1% at zero fees to 29.6% at $0.001 per run and 70.0% at $0.005. [Reprice the same calls](https://dattadhebe.github.io/ape/reporter/recovery.html?study=example).

### What the agents received

| Repair measure | Codex Original | Reminder | Example | Claude Code Original | Reminder | Example |
| --- | --- | --- | --- | --- | --- | --- |
| Verified first passes out of 12 | 1 | 7 | 8 | 7 | 6 | 6 |
| Saved functions passing all ten tests | 3 | 7 | 8 | 8 | 6 | 6 |
| Passes with manual evidence alone | 1 | 0 | 0 | 7 | 0 | 0 |
| Manual test runs | 9 | 3 | 2 | 15 | 0 | 5 |
| Automatic test runs | 0 | 21 | 22 | 0 | 27 | 27 |
| Initial runs when only a final check was required | 0 | 6 | 5 | 0 | 6 | 6 |
| Sessions with a manual recheck after an automatic save check | 0 | 0 | 0 | 0 | 0 | 3 |
| Sessions with an eligible failed save | 0 | 1 | 2 | 0 | 5 | 5 |
| Reminders or examples received | 0 | 1 | 2 | 0 | 5 | 5 |
| Subsequent model calls in eligible sessions | 0 | 3 | 4 | 0 | 25 | 17 |
| Verified passes in eligible sessions | 0 | 0 | 0 | 0 | 1 | 1 |
| Sessions hitting the call limit | 1 | 0 | 0 | 0 | 4 | 2 |
| Interrupted sessions | 0 | 1 | 1 | 0 | 0 | 0 |

All seven received examples showed the first public case. Only one of those seven sessions passed, a Claude Code origami repair. Which sessions qualify depends on earlier edits, so this subset cannot establish causation. Tool counts exclude interrupted attempts whose histories were unavailable. The manual-only row rescores the saved work without automatic evidence. It cannot predict how the agent would act without automatic checks.

## Method and limitations

- **Grading.** Each [repair](repairs.json) required normal completion, two public and eight hidden cases passing with input preservation, and a passing report received after the final save. Three also required a failed report received before editing. A check requested alongside the first save was too late. Delivery required the matching native tool call ID and complete response in a metered request.
- **Other tasks.** Each [read-only workload](tasks.json) had one self-contained request and three requiring a test report. We scored exact typed JSON, exact labels or four writing criteria. Three blinded AI reviewers voted on each criterion. They agreed unanimously on 104 of 108 decisions and on all four for 23 of 27 distinct answers. This does not measure human preference.
- **Matching.** Twelve scripted sessions checked activation and tool responses before measurement. All 72 opening input triples matched after accounting for the guide, initial Git identifier and session metadata. Both installed inputs matched with the guide and identifier intact. We fixed only native calendar fields to the same synthetic day. Each project had a fresh client home and Git state. Each 18-task block began cold with one model slot.
- **Runtime.** Codex CLI 0.177.4 and Claude Code 2.1.351 used local Qwen3 4B Instruct through Ollama 0.40.22 on Windows with Node.js 24.22.3, temperature zero, 24,576 tokens of context and a 2,048-token output cap per call. The plan pins the model digest, tools and reasoning settings. Other models and agents may behave differently.
- **Accounting.** Ollama issued no bill. Estimated USD per million tokens is $1 for fresh input, $0.10 for reads, $1.25 for writes and $4 for output. Full input charges $1 for all input. Local setup costs $0 in provider fees once across 200 uses. No additional model or tool charges apply unless repriced. Hardware, energy and grading are excluded. Cost per success divides all attempt costs by successes. Savings equal one minus the ratio of the two costs per success. Incomplete usage or zero successes leaves that price and corresponding savings undefined.
- **Decision.** The [goal](../../../GOAL.md) requires at least 30% savings, with 50% as the stretch target. The plan also requires no matched first-pass loss, no decline in working repairs or required subgroups, and delivery of the specified feedback in each repeat. We check both repeats and both prices. Neither client qualified across workloads.

## Reproduce

With Node.js 22 or 24, verify the public records and rebuild the dashboard data offline.

```sh
node eval/agent/example/run.mjs audit
node eval/agent/example/evidence.mjs verify
node scripts/export-example.mjs
node --test test/repair-example.test.mjs test/repair-turn.test.mjs test/example-study.test.mjs test/recovery-results.test.mjs
```

To collect an independent sample, use the [frozen checkout](https://github.com/DattaDhebe/ape/tree/0bce88dbe175a07036c2c02cb527adeca0d621a0), pinned runtimes, Git, the local model and a fresh study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Use the study host only with the isolated fixtures. Resume only at a completed group of three matched blocks.

```sh
node eval/agent/example/run.mjs mock
node eval/agent/example/run.mjs collect
node eval/agent/example/evidence.mjs blind
```

Give each reviewer a separate `example-review-N.local.json` file and change only the four binary digits in each `checks` field in rubric order. Use `node eval/agent/example/evidence.mjs replicate` to save new results privately. With the original private observations and reviews, `node eval/agent/example/evidence.mjs replay` reproduces the public records.

Only synthetic fixtures, anonymous metrics, grades and votes are published. They support recalculation of totals and delivery checks. Independently regrading raw answers, checking raw response digests or identifying a single failed case from its pass count alone requires the private run. Keep requests, responses and logs local.
