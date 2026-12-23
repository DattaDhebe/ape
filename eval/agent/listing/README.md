# Can a first file preview save a model call?

[Try the lookup and compare 216 sessions](https://dattadhebe.github.io/ape/listing/) · [Frozen plan](plan.json) · [Anonymous evidence](evidence.json) · [Practice server](../../../examples/repair-host.md#try-a-file-preview)

**Keep previews optional.** With the APE guide already installed, Claude Code completed 4 of 12 repairs with a preview and 2 without. It made 68 model calls instead of 84. Estimated spend on repairs fell 17.4%, and cost per verified repair fell **58.7%** at discounted cache prices. That met the local stretch target for this one comparison. One project accounted for both extra passes. Claude Code also lost both correct extractions.

Across all four workloads, Claude Code passed **8 of 36** with either version of the guide. Adding previews lowered estimated cost per success by 13.2% with the cache discount and 19.2% at full input prices. Codex went from 6 to 7 passes with one lost repair and an incomplete charge in Guide. Five interruptions across the study left the primary comparison against the original project inconclusive for both agents. No setup qualified across workloads.

## What the host added

In [three earlier studies](opportunity.mjs), 156 of 187 repairs with recorded tool histories began with a file listing alone, followed by a call requesting only the target file or a range of it. That happened in 78 of 92 Codex sessions and 78 of 95 Claude Code sessions. Five interrupted repairs lacked tool histories. These second calls accounted for 8.7% and 5.0% of recorded repair spend respectively with the cache discount, or 13.4% and 9.4% at full input prices. Removing a call can change the rest of the session. Those percentages describe earlier behavior and cannot predict savings.

We froze [18 different projects](plan.json) before collecting the new sample. Each agent tried each project once per setup in two repeats. The same request, starting files, project rules, client tools and permissions applied to each matched set.

- **Original** used the existing project rules alone.
- **Guide** ran `node cli.mjs setup --agent all --yes` in a disposable project and checked the installation. The [coding rule](../../../profiles/coding.md) loaded automatically. The internal label `counts` identifies this setup in the data.
- **Preview** used that same guide. If the first tool action was a successful `list_files`, the [host](policy.mjs) could append one JSON record with the path and exact text of a file approved in advance. The original list stayed intact. All later listings used names only. A full read was still required before replacing part of a file. Checking, saving, searching and reading stayed available under the same rules.

The [preview helper](../../../profiles/listing.mjs) takes a trusted host decision. The study used the single writable repair target or the only approved `public/*.txt` in a read-only fixture. Fifteen files qualified. The three self-contained tasks had no approved source. Text was limited to 1,024 bytes. The selector had no access to the request, answers or hidden tests. A real host needs equivalent authorization to disclose the contents to the configured model. A file name alone grants no such permission.

Only **Guide → Preview** isolates the effect of including the file. Original → Preview measures the combined change. Comparing only sessions that received a preview would select for how the agent chose to start.

## First attempts and cost per success

Triples use **Original / Guide / Preview** throughout. Each line gives attempts per setup. Gains and losses compare the same task and repeat, here from Original to Preview. Dollar amounts use the cache discount. Every pair of savings percentages shows **discounted / full input**. Negative savings mean higher cost. A missing charge or zero successes gives an undefined price, shown as n/a.

| Workload | Attempts | First passes | Gained/lost | Original | Guide | Preview | Original → Preview savings | Decision |
| --- | ---: | --- | --- | ---: | ---: | ---: | --- | --- |
| Codex repair | 12 | 1/2/3 | 3/1 | n/a | n/a | $0.034740 | n/a / n/a | Inconclusive |
| Codex extraction | 8 | 0/0/0 | 0/0 | n/a | n/a | n/a | n/a / n/a | Inconclusive |
| Codex classification | 8 | 2/2/2 | 0/0 | $0.003104 | $0.003053 | $0.003053 | 1.6% / -1.1% | Inconclusive |
| Codex writing | 8 | 2/2/2 | 0/0 | $0.007029 | $0.007206 | $0.009144 | -30.1% / -24.5% | Inconclusive |
| Claude Code repair | 12 | 1/2/4 | 3/0 | n/a | $0.078007 | $0.032226 | n/a / n/a | Inconclusive |
| Claude Code extraction | 8 | 2/2/0 | 0/2 | $0.010239 | $0.013196 | n/a | n/a / n/a | Inconclusive |
| Claude Code classification | 8 | 2/2/2 | 0/0 | $0.008461 | $0.009136 | $0.009136 | -8.0% / -7.9% | Inconclusive |
| Claude Code writing | 8 | 2/2/2 | 0/0 | $0.010052 | $0.010372 | $0.009759 | 2.9% / 15.6% | Inconclusive |

### Variation across repeats

Each repeat had six repairs and four requests per other workload in each setup. Call counts include every metered call, including calls from failed attempts.

| Workload | First passes 1 | Calls 1 | Original → Preview savings 1 | First passes 2 | Calls 2 | Original → Preview savings 2 |
| --- | --- | --- | --- | --- | --- | --- |
| Codex repair | 0/0/1 | 28/35/33 | n/a / n/a | 1/2/2 | 37/37/32 | n/a / n/a |
| Codex extraction | 0/0/0 | 5/5/5 | n/a / n/a | 0/0/0 | 5/5/5 | n/a / n/a |
| Codex classification | 1/1/1 | 4/4/4 | 3.0% / -0.9% | 1/1/1 | 4/4/4 | 0.2% / -1.3% |
| Codex writing | 1/1/1 | 6/6/5 | 14.2% / 15.4% | 1/1/1 | 6/6/9 | -52.2% / -64.5% |
| Claude Code repair | 1/1/2 | 39/42/34 | n/a / n/a | 0/1/2 | 39/42/34 | n/a / n/a |
| Claude Code extraction | 1/1/0 | 6/11/10 | n/a / n/a | 1/1/0 | 6/11/10 | n/a / n/a |
| Claude Code classification | 1/1/1 | 4/4/4 | -8.0% / -7.9% | 1/1/1 | 4/4/4 | -8.0% / -7.9% |
| Claude Code writing | 1/1/1 | 6/6/5 | 3.0% / 15.6% | 1/1/1 | 6/6/5 | 2.8% / 15.5% |

### What changed with the guide and with the preview?

| Workload | Guide gained/lost vs Original | Savings | Decision | Preview gained/lost vs Guide | Savings | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Codex repair | 1/0 | n/a / n/a | Inconclusive | 2/1 | n/a / n/a | Inconclusive |
| Codex extraction | 0/0 | n/a / n/a | Inconclusive | 0/0 | n/a / n/a | Inconclusive |
| Codex classification | 0/0 | 1.6% / -1.1% | Inconclusive | 0/0 | 0.0% / 0.0% | Inconclusive |
| Codex writing | 0/0 | -2.5% / -1.9% | Inconclusive | 0/0 | -26.9% / -22.2% | Inconclusive |
| Claude Code repair | 1/0 | n/a / n/a | Inconclusive | 2/0 | 58.7% / 60.9% | Met |
| Claude Code extraction | 0/0 | -28.9% / -99.1% | Inconclusive | 0/2 | n/a / n/a | Inconclusive |
| Claude Code classification | 0/0 | -8.0% / -7.9% | Inconclusive | 0/0 | 0.0% / 0.0% | Inconclusive |
| Claude Code writing | 0/0 | -3.2% / -3.4% | Inconclusive | 0/0 | 5.9% / 18.4% | Missed |

- **Claude Code extraction.** On project 02 the guide alone led to an explicit read and the exact answer in both repeats. The preview delivered the source in the first listing and the agent answered in two calls instead of three. Both replies failed the exact-answer check.
- **Codex repairs.** Adding previews gained project 04 in the first repeat and 06 in the second, while losing 04 in the second. More total passes concealed a matched loss. On writing, costs per pass rose 26.9% with discounted cache reads.
- **Classification.** Neither client received a preview. Neither consulted the source on any of the six document attempts per setup. The two self-contained attempts accounted for every classification pass.

## How much did one repair matter?

In the only comparison that cleared both price tests, Claude Code with the guide passed repair 06 on both attempts. With previews it also passed 01 twice. Without a preview on 01, the agent saved working code on the eighth call both times and reached the limit before confirming that final edit. With a preview it listed the files, checked the initial failure, saved the edit, confirmed the tests and finished on call five. Repair 05 also produced working code with previews but missed the required early check both times.

| Claude Code repairs | Passes, Guide → Preview | Per pass, discount | Savings, discount | Per pass, full | Savings, full |
| --- | --- | --- | ---: | --- | ---: |
| Repeat 1 | 1 → 2 of 6 | $0.078015 → $0.031487 | 59.6% | $0.183837 → $0.070430 | 61.7% |
| Repeat 2 | 1 → 2 of 6 | $0.077999 → $0.032965 | 57.7% | $0.182836 → $0.072957 | 60.1% |
| Both | 2 → 4 of 12 | $0.078007 → $0.032226 | 58.7% | $0.183337 → $0.071694 | 60.9% |

After grading, we [recalculated the same bills](sensitivity.mjs) with one repair omitted from both repeats. This leaves all other calls and cache usage as recorded. It does not change the original decision.

| Omitted repair | Guide passes | Preview passes | Savings, discount | Savings, full |
| --- | ---: | ---: | ---: | ---: |
| 01 | 2/10 | 2/10 | 3.1% | 9.5% |
| 02 | 2/10 | 4/10 | 63.1% | 65.9% |
| 03 | 2/10 | 4/10 | 53.2% | 56.2% |
| 04 | 2/10 | 4/10 | 62.4% | 62.8% |
| 05 | 2/10 | 4/10 | 60.9% | 64.3% |
| 06 | 0/10 | 2/10 | n/a | n/a |

### What if reading an extra file costs money?

We added a hypothetical host fee per attached preview. The token estimate already includes the agent processing that text. Claude Code received all 12 repair previews and four more on other tasks. With four passing repairs, each $0.001 fee adds $0.003 per verified repair. Original has missing usage for both clients and Codex Guide has one missing charge, so their overall savings remain undefined at every fee.

| Extra fee | Claude Code repair savings, discount / full | All Claude Code tasks, discount / full |
| ---: | --- | --- |
| $0 | 58.7% / 60.9% | 13.2% / 19.2% |
| $0.001 | 54.8% / 59.3% | 6.0% / 15.8% |
| $0.005 | 39.5% / 52.7% | -22.9% / 2.2% |

## What reached the agent

A first listing is a session whose first successful tool event was a listing with no earlier tool actions. Explicit lookups count successful target reads and searches returning target text. A later lookup after a received preview counts once per session, even if no further model call saw its result. Source receipt counts sessions where a metered call saw the full qualifying tool response. Added bytes include the JSON wrapper.

| Workload | First listings | Attached/received | Later lookup | Explicit lookups | Source receipt | Model calls | Added bytes |
| --- | --- | --- | ---: | --- | --- | --- | ---: |
| Codex repair | 10/9/10 | 10/10 | 3 | 10/10/5 | 10/10/10 | 65/72/65 | 2498 |
| Codex extraction | 0/0/0 | 0/0 | 0 | 2/2/2 | 2/2/2 | 10/10/10 | 0 |
| Codex classification | 0/0/0 | 0/0 | 0 | 0/0/0 | 0/0/0 | 8/8/8 | 0 |
| Codex writing | 2/2/2 | 2/2 | 1 | 2/2/1 | 2/2/2 | 12/12/14 | 534 |
| Claude Code repair | 10/12/12 | 12/12 | 5 | 13/14/5 | 10/12/12 | 78/84/68 | 3032 |
| Claude Code extraction | 2/4/4 | 2/2 | 0 | 2/2/0 | 2/2/2 | 12/22/20 | 542 |
| Claude Code classification | 0/0/0 | 0/0 | 0 | 0/0/0 | 0/0/0 | 8/8/8 | 0 |
| Claude Code writing | 2/2/2 | 2/2 | 0 | 2/2/0 | 2/2/2 | 12/12/10 | 534 |

Working repairs passed the executable grader. Delivery also required finishing and seeing the requested reports. Early failures count only the six attempts requiring them. A final passing public report can still accompany incorrect code on hidden tests.

| Agent | First passes | Working repairs | Early failures seen | Final passes seen | Checks run | Reports received |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | 1/2/3 | 2/2/4 | 2/2/1 | 3/3/4 | 12/16/12 | 10/10/12 |
| Claude Code | 1/2/4 | 1/4/6 | 0/0/2 | 2/2/8 | 16/17/16 | 10/17/16 |

## Usage and interruptions

There were **636 metered calls** and five with unknown usage. The most generated tokens recorded on a call was 2,048. The largest total input and output was 10,398. Totals include the 18 metered calls preceding the interruptions. Spend is estimated with the cache discount. Combined costs are descriptive and cannot override workload-level losses.

| Setup | First and eventual | Metered calls | Unknown | Fresh input | Reads | Writes | Output | Spend | Per pass | Per pass, full |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 5/36 | 95 | 2 | 40304 | 523134 | 0 | 16024 | at least $0.156713 | n/a | n/a |
| Codex Guide | 6/36 | 102 | 1 | 37530 | 593586 | 0 | 15365 | at least $0.158349 | n/a | n/a |
| Codex Preview | 7/36 | 97 | 0 | 27573 | 554842 | 0 | 13424 | $0.136753 | $0.019536 | $0.090873 |
| Claude Code Original | 7/36 | 110 | 2 | 94911 | 211421 | 0 | 22941 | at least $0.207817 | n/a | n/a |
| Claude Code Guide | 8/36 | 126 | 0 | 97936 | 276399 | 0 | 23962 | $0.221424 | $0.027678 | $0.058773 |
| Claude Code Preview | 8/36 | 106 | 0 | 96475 | 208713 | 0 | 18713 | $0.192198 | $0.024025 | $0.047505 |

| Setup | Normal finish | Limit | Exit | Interrupted |
| --- | ---: | ---: | ---: | ---: |
| Codex Original | 33 | 1 | 0 | 2 |
| Codex Guide | 31 | 4 | 0 | 1 |
| Codex Preview | 34 | 2 | 0 | 0 |
| Claude Code Original | 31 | 3 | 0 | 2 |
| Claude Code Guide | 29 | 7 | 0 | 0 |
| Claude Code Preview | 36 | 0 | 0 | 0 |

All five interruptions occurred on repair 01. Codex Original had a provider error involving tool arguments on repeat one and no verified final event on repeat two. Codex Guide had no final event on repeat one. Claude Code Original had no final event in either repeat. Both Claude Code Guide and Preview had complete usage in each repeat.

The three reviewers agreed on every one of the 84 judgments across 21 distinct writing responses. Three distinct responses satisfied all four criteria. An answer still needed to meet the source and completion requirements on its own attempt.

## How we ran and graded the tasks

- **Runtime.** Codex CLI 0.177.4 and Claude Code 2.1.351 used the same local Qwen3 4B Instruct model on Ollama 0.40.22, Node.js 24.22.3 and Windows. The [plan](plan.json) pins the model digest, tool definitions, reasoning settings, sources and installer. Dates in client context were fixed to 2026-12-22. No manual skill invocation or prompt template was required.
- **Matching.** The runner used fresh Git projects and client homes at the same paths. Twelve scripted sessions checked both installed openings, repeated listings, an explicit read, a rejected edit, two valid edits and two checks. The runner compared 72 sets of three opening inputs, allowing for the expected guide, Git and session metadata. It checked the two installed versions against one another with the guide intact.
- **Order and reuse.** Each 18-session block started with a cold local server and reused one model slot. The second repeat reversed the task, agent and setup order. Guide was always in the middle. With only two repeats per project, a single changed answer can move the percentages substantially.
- **One attempt.** Each session allowed eight provider calls, up to 2,048 generated tokens per call and a context limit of 24,576. Internal corrections counted toward the same attempt. A normal finish was required. There were no external retries, so eventual and first-attempt accuracy are identical. An interruption failed the task, retained all earlier charges and started a new cold segment for the remaining projects only. Tool counts omit interrupted sessions.
- **Repairs.** Each [repair](repairs.json) required saved code passing two public and eight hidden cases with input preservation. A passing public report had to reach a later model call after the last save. Odd-numbered repairs also required a failed report by the call proposing the first save. A check proposed alongside that save was too late. Three requests named the file. Public checks included extra regression cases, giving eight or 57 tests.
- **Other [requests](tasks.json).** Each workload had one self-contained task, one with a named document and two referring to a document indirectly. The nine document tasks required a received preview, target read or search result containing target text. Grading used exact typed JSON for extraction, one exact label for classification and majority votes on all four rubric criteria for writing. Three independent AI reviewers saw the writing prompts, rubrics and distinct answers without setup or agent labels.
- **Receipt.** The [matcher](receipt.mjs) required the full response and corresponding native tool identifier in a later metered call. A successful host operation alone gave no credit.
- **Cost.** Ollama issued no bill. Estimated USD per million tokens is $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full input prices all input at $1 per million, using the same calls. The local installation cost $0 in provider fees once over 200 uses. There were no extra model or tool fees. Energy, hardware and offline grading are excluded. Cost per success divides all spending, including failures, by successes. Savings equal one minus the ratio of the two costs per success. Missing usage or zero successes leaves the corresponding unit cost and savings undefined.
- **Decision.** The [goal](../../../GOAL.md) requires at least 30% savings, with 50% the stretch target. For each workload the plan requires no lost matched first passes and no decline in the count of working repairs. Both repeats and pooled results must pass at both prices. Comparisons involving Preview also require at least one received preview per workload in each repeat. A provider interruption makes comparisons involving that setup inconclusive across the client's affected repeat and pooled results because the cache history changed.

## Reproduce

Verify the fixtures, recompute the public comparisons and rebuild the dashboard with Node.js 22 or 24.

```sh
node eval/agent/listing/opportunity.mjs
node eval/agent/listing/run.mjs audit
node eval/agent/listing/evidence.mjs verify
node eval/agent/listing/sensitivity.mjs
node scripts/export-listing.mjs
node --test "test/listing*.test.mjs"
```

For a new sample, use the [frozen checkout](https://github.com/DattaDhebe/ape/tree/a8ccfa7cdb9c31e8dd4bf8324787f22dd27ef3e4), pinned runtimes, Git, the specified local model and a fresh study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Use only the isolated fixtures. Resume only after three matched blocks have finished.

```sh
node eval/agent/listing/run.mjs mock
node eval/agent/listing/run.mjs collect
node eval/agent/listing/evidence.mjs blind
```

Give each reviewer a separate `listing-review-N.local.json` file. Fill only the `checks` field with four binary digits in rubric order. Run `node eval/agent/listing/evidence.mjs replicate` to save the new comparison privately. With the original local observations and reviews, `node eval/agent/listing/evidence.mjs replay` reconstructs the [published data](evidence.json).

Only synthetic fixtures, anonymous measurements, grades and votes are public. These allow checks of the arithmetic, coverage and recorded tool order. Verifying raw responses, regrading saved code and rechecking exact receipt content require the original private run. Keep requests, outputs and logs local.
