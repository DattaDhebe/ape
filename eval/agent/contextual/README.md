# Can an agent use the right document?

[Try the selector](https://dattadhebe.github.io/ape/contextual/) · [Inspect 216 sessions](https://dattadhebe.github.io/ape/contextual/#results) · [Study plan](plan.json) · [Anonymous evidence](evidence.json)

**Leave automatic document selection off.** Providing the right document helped on a few requests. Codex went from 0 to 4 passes on 18 document tasks. Claude Code went from 0 to 1. Both had zero document passes with the original project and with APE alone. A separate control exposed a reason to keep the feature disabled. The selector attached a document for a future task when the user only wanted a reminder today.

Across the whole task mix, Claude Code with APE and a reference cost **40.3% more per success** than the original project at discounted cache prices. It lost five previously passing repairs. Two interrupted Codex sessions leave its overall cost comparison undefined. Neither client established the [30% goal](../../../GOAL.md).

## What the experiment changed

The [first screen](../inline/README.md) stopped before inference. This [new screen](DESIGN.md) used independent [projects](tasks.json), [repairs](repairs.json) and [controls](controls.json). Every project contained two short text files approved by the synthetic host in advance, including distractors. A file name or title in a user message does not establish permission to read or share it.

- **Original** kept the existing project instruction to follow conventions and leave unrelated files alone.
- **APE** kept it and installed the [released coding rule](../../../profiles/coding.md).
- **APE + file** used the same installation. The [selector](../../../profiles/contextual.mjs) received only the normal request and the two approved text snapshots. When it matched one path or title, it put that document in a labeled JSON data block before the original request. Otherwise the client got exactly the APE input. No model call was needed for selection. No project rules, tools or user constraints were replaced.

The selector had no access to answer keys, grader labels, hidden tests or the file system. The host checked the proposed attachment against the fixture before delivery. A mismatch would have stopped the study. The browser demo uses two fictional examples and runs the same selection logic offline.

### Independent selection check

| Sample | Requested | Correct selections | Missed | Wrong source | Unwanted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Paths | 12 | 7 | 5 | 0 | — |
| Titles | 12 | 9 | 3 | 0 | — |
| Negative controls | 0 | 0 | 0 | 0 | 1/48 |
| Study projects | 9 | 3 | 6 | 0 | 0/9 |

On the independent controls, case 70 triggered the unwanted selection. Two conservative controls concerned a near-match to a title and cancellation of a lookup. Neither triggered a selection. The [frozen criteria](https://github.com/DattaDhebe/ape/tree/ba2807e15626bffee5d8b6a4531afa7ac1148057/eval/agent/contextual) allowed measurement on the authorized synthetic projects even though the independent error ruled out deployment.

An independent review before inference clarified the order of completed runs for extraction 04 and made the two-sentence requirement explicit for writing 03. No source choice, expected answer or rubric changed. The [measurement checkout](https://github.com/DattaDhebe/ape/tree/513db625a695186614257dea2a08353396864acf/eval/agent/contextual) pins those clarifications and the runner. Neither selector was tuned on its held-out requests.

## Did the extra data help?

The same three projects matched in both repeats. Each added reference reached the opening request and remained in the metered context. None of these sessions needed a second source lookup. Each of the three setups used 22 model calls for the 18 document attempts per client, so automatic selection saved no calls on this subset.

| Project | Matched by | Added bytes | Codex passes with file | Claude Code passes with file |
| --- | --- | ---: | ---: | ---: |
| Extraction 02 | Path | 373 | 2/2 | 0/2 |
| Classification 02 | Path | 308 | 2/2 | 1/2 |
| Classification 04 | Title | 356 | 0/2 | 0/2 |

The remaining six document projects per client and repeat received no automatic attachment. Only writing 02 had a verified tool lookup in every setup. No writing response satisfied all four rubric criteria. With zero successes, cost per successful writing task is undefined.

The next table covers 18 document-dependent attempts, six self-contained requests and 12 repairs for each client and setup. The first seven numeric columns refer only to document attempts. Correct counts answers passing the answer check before the source requirement. Matched passes are among the six attempts the selector would affect in any setup. Working repairs passed executable tests. A verified repair also required normal completion and all requested checks.

| Setup | Supplied | Lookup | Both | Correct | Correct without receipt | Passed | Matched passes | Self-contained passes | Working fixes | Verified repairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 2 | 6 | 1 |
| Codex APE | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 2 | 3 | 2 |
| Codex APE + file | 6 | 2 | 0 | 4 | 0 | 4 | 4 | 2 | 6 | 1 |
| Claude Code Original | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 4 | 5 | 5 |
| Claude Code APE | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 4 | 7 | 2 |
| Claude Code APE + file | 6 | 2 | 0 | 1 | 0 | 1 | 1 | 4 | 7 | 2 |

The selector never activated on repairs or writing. Changes on those tasks cannot be credited to document delivery. For example, Claude Code passed the same two repairs with and without the selector after APE installation. Against Original, each installed setup gained two repairs and lost five. Codex had different repair results even where both installed setups sent the same opening text.

## First-attempt accuracy and cost per success

Triples are **Original / APE / APE + file**. Attempts are per setup. First and eventual passes are identical. Savings and gained/lost passes in this table compare Original → APE + file, matching the same project in the same repeat. Dollar costs per pass use discounted cache prices. Savings show **discounted / full input**. Negative savings indicate a cost increase. A missing charge or zero successes gives **n/a**.

| Workload | Attempts | First passes | Gained/lost | Original | APE | APE + file | Savings | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Codex repair | 12 | 1/2/1 | 1/1 | n/a | $0.056062 | n/a | n/a / n/a | Inconclusive |
| Codex extraction | 8 | 0/0/2 | 2/0 | n/a | n/a | $0.005930 | n/a / n/a | Inconclusive |
| Codex classification | 8 | 2/2/4 | 2/0 | $0.002974 | $0.003082 | $0.001430 | 51.9% / 49.6% | Inconclusive |
| Codex writing | 8 | 0/0/0 | 0/0 | n/a | n/a | n/a | n/a / n/a | Inconclusive |
| Claude Code repair | 12 | 5/2/2 | 2/5 | $0.023923 | $0.070059 | $0.070059 | -192.9% / -192.3% | Inconclusive |
| Claude Code extraction | 8 | 2/2/2 | 0/0 | $0.009356 | $0.009697 | $0.008824 | 5.7% / -2.9% | Missed |
| Claude Code classification | 8 | 2/2/3 | 1/0 | $0.009076 | $0.009588 | $0.004518 | 50.2% / 32.6% | Inconclusive |
| Claude Code writing | 8 | 0/0/0 | 0/0 | n/a | n/a | n/a | n/a / n/a | Inconclusive |

### Repeat variation

Each repeat had six repair attempts and four attempts per other workload for each setup. Calls include all metered corrections. Claude Code classification savings at discounted prices fell from 67.1% to 16.4%. Its single added pass did not repeat. The Codex classification estimates exceed 30% but both repeats suffered cache interruptions in the combined comparison.

| Workload | Passes 1 | Calls 1 | Savings 1 | Passes 2 | Calls 2 | Savings 2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex repair | 0/0/1 | 29/32/34 | n/a / n/a | 1/2/0 | 30/36/36 | n/a / n/a |
| Codex extraction | 0/0/1 | 4/4/4 | n/a / n/a | 0/0/1 | 4/4/4 | n/a / n/a |
| Codex classification | 1/1/2 | 4/4/4 | 51.3% / 49.4% | 1/1/2 | 4/4/4 | 52.6% / 49.7% |
| Codex writing | 0/0/0 | 6/6/6 | n/a / n/a | 0/0/0 | 6/6/6 | n/a / n/a |
| Claude Code repair | 2/1/1 | 36/39/39 | -136.4% / -134.9% | 3/1/1 | 36/39/39 | -248.2% / -249.2% |
| Claude Code extraction | 1/1/1 | 4/4/4 | -2.7% / -2.7% | 1/1/1 | 4/4/4 | 14.1% / -3.0% |
| Claude Code classification | 1/1/2 | 4/4/4 | 67.1% / 49.5% | 1/1/1 | 4/4/4 | 16.4% / -1.3% |
| Claude Code writing | 0/0/0 | 6/6/6 | n/a / n/a | 0/0/0 | 6/6/6 | n/a / n/a |

### Separating installation and document selection

| Workload | Original → APE gained/lost | Savings | Decision | APE → APE + file gained/lost | Savings | Decision |
| --- | ---: | ---: | --- | ---: | ---: | --- |
| Codex repair | 2/1 | n/a / n/a | Inconclusive | 1/2 | n/a / n/a | Inconclusive |
| Codex extraction | 0/0 | n/a / n/a | Inconclusive | 2/0 | n/a / n/a | Inconclusive |
| Codex classification | 0/0 | -3.6% / -1.9% | Inconclusive | 2/0 | 53.6% / 50.5% | Inconclusive |
| Codex writing | 0/0 | n/a / n/a | Inconclusive | 0/0 | n/a / n/a | Inconclusive |
| Claude Code repair | 2/5 | -192.9% / -192.3% | Missed | 0/0 | 0.0% / 0.0% | Inconclusive |
| Claude Code extraction | 0/0 | -3.6% / -3.6% | Missed | 0/0 | 9.0% / 0.7% | Missed |
| Claude Code classification | 0/0 | -5.6% / -5.6% | Missed | 1/0 | 52.9% / 36.1% | Inconclusive |
| Claude Code writing | 0/0 | n/a / n/a | Inconclusive | 0/0 | n/a / n/a | Inconclusive |

Decisions reflect both price schedules and repeats. Missing usage, zero passes, variation in threshold decisions, interrupted cache history or no exposure to a tested reference can leave a comparison inconclusive. The separate control failure vetoes adoption regardless of arithmetic.

## Cost of the complete mix

Each row includes all 36 attempts. Spend and unit costs are estimates in USD. Full per pass uses the same calls without a cache discount. For a comparison limited to the automatic attachments, select **Matched documents** on the [results page](https://dattadhebe.github.io/ape/contextual/#results).

| Setup | First passes | Metered calls | Unknown calls | Fresh input | Cache reads | Writes | Output | Spend | Per pass | Full per pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 3/36 | 87 | 1 | 27032 | 466049 | 0 | 11323 | at least $0.118929 | n/a | n/a |
| Codex APE | 4/36 | 96 | 0 | 27330 | 547601 | 0 | 14362 | $0.139538 | $0.034885 | $0.158095 |
| Codex APE + file | 7/36 | 98 | 1 | 38521 | 565671 | 0 | 15137 | at least $0.155636 | n/a | n/a |
| Claude Code Original | 9/36 | 100 | 0 | 100221 | 187657 | 0 | 14487 | $0.176935 | $0.019659 | $0.038425 |
| Claude Code APE | 6/36 | 106 | 0 | 96567 | 217880 | 0 | 20546 | $0.200539 | $0.033423 | $0.066105 |
| Claude Code APE + file | 7/36 | 106 | 0 | 89919 | 225004 | 0 | 20162 | $0.193067 | $0.027581 | $0.056510 |

| Client | Input price | Original → APE + file | Original → APE | APE → APE + file |
| --- | --- | ---: | ---: | ---: |
| Codex | Discount | n/a | n/a | n/a |
| Codex | Full | n/a | n/a | n/a |
| Claude Code | Discount | -40.3% | -70.0% | 17.5% |
| Claude Code | Full | -47.1% | -72.0% | 14.5% |

Compared with APE alone, Claude Code with references passed one additional task and cost 17.5% less per success at discounted rates. That saving was 27.8% in repeat one and 3.7% in repeat two. The full installation still cost more than Original. Codex first passes across the mix were 1/1/4 in repeat one and 2/3/3 in repeat two. Claude Code passes were 4/3/4 and 5/3/3 respectively.

### Interruptions and token counts

All 216 attempts count. We recorded 593 metered calls and two invalid tool responses with unknown charges. Both interruptions were Codex repairs. APE + file on repair 04 in repeat one retained two earlier charges. Original on repair 01 in repeat two retained three. Each failed without a retry. The server restarted cold for the remaining projects. This changed the cache history for those setups across workloads, so the affected comparisons are inconclusive even for tasks with known usage.

Opening input is included once in total tokens. Normal completions include incorrect answers. Unknown charges are omitted only from minimum known totals.

| Setup | Normal | Limit | Client exit | Missing usage | Metered openings | Opening input | Known tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 34 | 1 | 0 | 1 | 36 | 191606 | 504404 |
| Codex APE | 35 | 1 | 0 | 0 | 36 | 194630 | 589293 |
| Codex APE + file | 33 | 2 | 0 | 1 | 36 | 195102 | 619329 |
| Claude Code Original | 36 | 0 | 0 | 0 | 36 | 74734 | 302365 |
| Claude Code APE | 32 | 4 | 0 | 0 | 36 | 77754 | 334993 |
| Claude Code APE + file | 32 | 4 | 0 | 0 | 36 | 78230 | 335085 |

## Measurement and grading

- Codex CLI 0.177.4 and Claude Code 2.1.351 ran Qwen3 4B Instruct locally on Ollama 0.40.22 under Windows and Node.js 24.22.3. Temperature was zero, with 24,576 context tokens and up to 2,048 generated tokens per call. Every session was one attempt with up to eight model calls including corrections. No model routing, feedback training or external retries were used.
- Eighteen scripted sessions verified named documents, titles and refusals with both clients. They checked that the requested document counted and a distractor did not. The runner compared 72 triples of opening inputs, including tool schemas, reasoning settings, existing project rules and unaltered request text. Only expected changes to the guide, document data, client session metadata, Git identity and a three-character Claude attribution field were ignored in comparison copies. All model inputs retained their actual attribution. The native environment date was fixed to 2026-12-22.
- Each block started cold and reused a single model slot across 18 interleaved tasks. The second repeat reversed project order, client order and setup order. APE always ran in the middle. The temporary installer checked the files and verified restoration on undo. Two repeats and one small local model cannot establish performance on other agents or hosted models.
- Repairs required a saved JavaScript fix passing two public and eight hidden cases with input preservation. Public reports included additional regression tests. The model had to receive a passing report after the final save. Odd repairs also required a failure report received by the call proposing the first save. A check proposed alongside the save was too late.
- Non-code tasks required exact typed JSON, one exact label or a majority on each of four writing criteria. Three blinded AI reviewers evaluated 25 distinct replies. They agreed on all four criteria for 23 replies and 98 of 100 individual decisions. Document tasks required the full data block in the metered opening or a [verified read or search](receipts.mjs) of the right file on a later metered call.
- Setup was charged once at zero provider fees over 200 uses. Tool calls had no extra fees. The local model issued no bill. Rates per million tokens were $1 for fresh input, $0.10 for reads, $1.25 for writes and $4 for output. Full pricing charges $1 for all input. Hardware, energy and offline grading are excluded. Cost per success divides all attempt spending by passes. Savings equal one minus the ratio of new to prior cost per success.
- The target is 30%, with a 50% stretch goal, no matched first-pass losses and no decrease in working repairs. Every workload must qualify against both comparison setups for each client, at both prices, in both repeats and combined. No savings claim follows from a subset alone.

## Reproduce

From the repository root with Node.js 22 or 24, check both screens, the frozen sources and the anonymous evidence. Rebuild the interactive demo and compare it with the scorer.

```sh
node eval/agent/inline/audit.mjs
node eval/agent/contextual/audit.mjs
node eval/agent/contextual/run.mjs audit
node eval/agent/contextual/evidence.mjs verify
node scripts/export-context-demo.mjs
node scripts/export-contextual.mjs
node --test "test/context*.test.mjs" test/reference.test.mjs
```

For a fresh sample use the [measurement checkout](https://github.com/DattaDhebe/ape/tree/513db625a695186614257dea2a08353396864acf), pinned versions, Git, the specified local model and a fresh private study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Only use the isolated synthetic fixtures. Resume only at complete three-block boundaries.

```sh
node eval/agent/contextual/run.mjs mock
node eval/agent/contextual/run.mjs collect
node eval/agent/contextual/evidence.mjs blind
```

Give independent reviewers one `contextual-review-N.local.json` each. Change only `checks` to four binary digits in rubric order. Run `node eval/agent/contextual/evidence.mjs replicate` to keep the new sample local. With the original private records, `node eval/agent/contextual/evidence.mjs replay` reconstructs the public data. Counts and votes permit public verification of arithmetic and recorded outcomes. Regrading the original answers, retesting the edits and checking the exact model inputs require the private records. Keep those files local.
