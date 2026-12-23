# Does a shorter project rule help?

[Explore all 216 sessions](https://dattadhebe.github.io/ape/grounded/) · [Frozen plan](plan.json) · [Anonymous evidence](evidence.json)

**Keep the current setup unchanged.** Neither coding agent reached the [30% target](../../../GOAL.md) on any workload under the full decision rule. The candidate raised Codex repair passes from 3 to 5 of 12 and left Claude Code at 3 of 12 against the original project. Each client lost one previously passing repair.

For the entire mix at discounted cache prices, the shorter rule cost **0.1% more per success in Codex** and **5.9% less in Claude Code** than the original instructions. The current APE rule cost 36.3% more and 9.0% more respectively. These are estimates for a small local model. They cannot predict a hosted bill.

## What changed

The [previous study](../listing/README.md) showed that a preview cannot help if the agent never requests a listing. We tested whether a portable instruction could prompt a direct lookup without an extra tool or model call at setup.

Each project kept its existing instruction to follow conventions and leave unrelated files alone. We changed one paragraph and left the user request intact.

| Setup | What loaded automatically |
| --- | --- |
| Original | Existing project instructions only |
| Current | Existing instructions plus the [released rule](../../../profiles/coding.md), 431 bytes |
| Short | Existing instructions plus the [candidate](../../../profiles/grounded.md), 308 bytes |

Sizes exclude the trailing newline. Short asks the agent to read the source for project facts, open a named file directly and test edits. The rules differ in wording and length. This comparison cannot isolate the effect of length.

## First-attempt accuracy and cost

Read triples in **Original / Current / Short** order. Attempts are per setup. First and eventual success counts are identical because each session had one attempt. Gains and losses compare the same project in the same repeat. All dollar amounts in this table are estimated costs per success at discounted cache prices. Savings compare **Original → Short** at **discounted / full** input prices. Negative savings mean higher cost.

| Workload | Attempts | First passes | Gained/lost | Original | Current | Short | Savings | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Codex repair | 12 | 3/3/5 | 3/1 | $0.032546 | $0.047451 | $0.025451 | 21.8% / 25.8% | Inconclusive |
| Codex extraction | 8 | 2/2/2 | 0/0 | $0.003331 | $0.004223 | $0.003161 | 5.1% / -0.3% | Missed |
| Codex classification | 8 | 2/2/2 | 0/0 | $0.003169 | $0.003125 | $0.002959 | 6.6% / -0.1% | Missed |
| Codex writing | 8 | 2/2/2 | 0/0 | $0.007012 | $0.006415 | $0.006500 | 7.3% / 8.8% | Missed |
| Claude Code repair | 12 | 3/2/3 | 1/1 | $0.042161 | $0.055850 | $0.037498 | 11.1% / 11.6% | Missed |
| Claude Code extraction | 8 | 2/2/2 | 0/0 | $0.009567 | $0.013594 | $0.010865 | -13.6% / -54.7% | Missed |
| Claude Code classification | 8 | 2/2/2 | 0/0 | $0.009038 | $0.009541 | $0.009143 | -1.2% / -1.2% | Missed |
| Claude Code writing | 8 | 2/2/2 | 0/0 | $0.010102 | $0.010133 | $0.010246 | -1.4% / 5.3% | Missed |

Codex needed 74 repair calls with Short, up from 64. Both setups saved seven working fixes. More of them met the verification requirements with Short. Claude Code used four fewer calls and saved one fewer working fix. A comparison of total passes alone would miss the Claude Code regression on repair 04 in repeat two.

### Variation across repeats

Each repeat had six repair attempts and four attempts per other workload for each setup. Calls include failed attempts and all internal corrections. Savings again compare Original → Short.

| Workload | Passes 1 | Calls 1 | Savings 1 | Passes 2 | Calls 2 | Savings 2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex repair | 1/2/2 | 30/37/37 | 29.1% / 32.2% | 2/1/3 | 34/43/37 | 20.0% / 24.2% |
| Codex extraction | 1/1/1 | 4/4/4 | 4.7% / -0.4% | 1/1/1 | 4/6/4 | 5.5% / -0.2% |
| Codex classification | 1/1/1 | 4/4/4 | 9.4% / 0.3% | 1/1/1 | 4/4/4 | 3.6% / -0.6% |
| Codex writing | 1/1/1 | 6/5/5 | 17.3% / 16.3% | 1/1/1 | 5/5/5 | 1.7% / -0.3% |
| Claude Code repair | 1/1/1 | 38/33/33 | 17.1% / 21.1% | 2/1/2 | 34/36/35 | 4.2% / 0.3% |
| Claude Code extraction | 1/1/1 | 4/9/6 | -13.6% / -54.7% | 1/1/1 | 4/9/6 | -13.6% / -54.7% |
| Claude Code classification | 1/1/1 | 4/4/4 | -1.2% / -1.2% | 1/1/1 | 4/4/4 | -1.2% / -1.2% |
| Claude Code writing | 1/1/1 | 6/6/6 | -5.5% / -4.9% | 1/1/1 | 6/4/5 | 2.6% / 15.5% |

The 32.2% Codex repair saving at full input price in repeat one fell to 24.2% in repeat two. The first repeat also lost a pass on repair 04. The scorer flags inconsistent threshold decisions across repeats as inconclusive. A pooled gain cannot override a lost pass.

### How did the released rule compare?

| Workload | Original → Current gained/lost | Savings | Decision | Current → Short gained/lost | Savings | Decision |
| --- | ---: | ---: | --- | ---: | ---: | --- |
| Codex repair | 3/3 | -45.8% / -35.7% | Inconclusive | 3/1 | 46.4% / 45.3% | Inconclusive |
| Codex extraction | 0/0 | -26.8% / -27.6% | Missed | 0/0 | 25.1% / 21.4% | Inconclusive |
| Codex classification | 0/0 | 1.4% / -1.2% | Missed | 0/0 | 5.3% / 1.0% | Missed |
| Codex writing | 0/0 | 8.5% / 8.8% | Missed | 0/0 | -1.3% / -0.004% | Missed |
| Claude Code repair | 1/2 | -32.5% / -37.3% | Missed | 2/1 | 32.9% / 35.6% | Inconclusive |
| Claude Code extraction | 0/0 | -42.1% / -154.9% | Missed | 0/0 | 20.1% / 39.3% | Missed |
| Claude Code classification | 0/0 | -5.6% / -5.5% | Missed | 0/0 | 4.2% / 4.1% | Missed |
| Claude Code writing | 0/0 | -0.3% / 12.8% | Inconclusive | 0/0 | -1.1% / -8.6% | Missed |

Comparing Short only with Current would overstate the case for switching. At discounted prices Codex repair savings against Current varied from 8.9% to 70.8% and Claude Code savings from −8.1% to 52.8%. Both clients lost a first pass in repeat one. The [interactive tables](https://dattadhebe.github.io/ape/grounded/) show the individual results, both prices, costs per pass, token counts and calls for any repeat.

## Did the agent use the right source?

All 36 self-contained attempts passed. **None of the 108 document-dependent attempts passed.** Cost per correct document task and savings for that subset are undefined. Counting just the self-contained requests would hide every document failure.

- In 92 attempts the agent used no tools. Two more attempts lacked a receipt for the required source. None of these 94 answers passed the answer check on its own.
- In the remaining 14 attempts the model received relevant source text but still failed the answer check. Naming a path coincided with more receipts, 12 of 36 compared with 2 of 72 for indirect references. The underlying projects differ.
- Each client received the required text twice in 18 attempts with Original, three times with Current and twice with Short. No classification attempt involving a document produced a receipt.

The first project in each non-code workload contained all facts in the request. The other three required the right document. Only project 02 gave its path. Each row below has two self-contained and six document attempts per setup. The last five columns cover document tasks. Correct counts answer grades separately from receipt. First read counts a successful direct target read as the first tool action.

| Workload | Self-contained passes | Document passes | Correct | Correct without receipt | Received source | First read |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex extraction | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 0/1/0 | 0/0/0 |
| Codex classification | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 0/0/0 | 0/0/0 |
| Codex writing | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 2/2/2 | 1/2/2 |
| Claude Code extraction | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 0/2/2 | 0/0/0 |
| Claude Code classification | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 0/0/0 | 0/0/0 |
| Claude Code writing | 2/2/2 | 0/0/0 | 0/0/0 | 0/0/0 | 2/1/0 | 0/0/0 |

## Which repairs counted?

Of 72 attempts, 38 produced working code and 19 met all requirements. One working repair, Codex Short on repair 03 in repeat two, reached the call limit. A working save alone did not earn a pass.

| Client | Passed | Working | First read | Received source | Before | After | Checks | Reports received |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 3/3/5 | 7/5/7 | 0/0/0 | 12/12/12 | 0/2/4 | 4/4/6 | 7/16/16 | 7/13/16 |
| Claude Code | 3/2/3 | 7/6/6 | 0/0/0 | 12/12/12 | 2/0/1 | 7/9/8 | 15/13/13 | 15/13/13 |

Each setup had 12 attempts. **Before** counts the six attempts requiring an observed failure before the first save. **After** counts attempts where the model received a passing public report after the final save. Checks and reports count events, so a single attempt can contribute several. A public pass can still fail a hidden test.

## Usage and prices

All 603 model calls had verified usage. The largest output was 1,637 tokens. The largest input plus output was 11,411. There were 13 sessions that hit the call limit. All counted as failures with their full spend.

| Setup | First passes | Calls | Unmetered | Fresh input | Cache reads | Writes | Output | Spend | Per pass | Full per pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 9/36 | 91 | 0 | 25458 | 501596 | 0 | 12262 | $0.124666 | $0.013852 | $0.064011 |
| Codex Current | 9/36 | 108 | 0 | 34841 | 628338 | 0 | 18051 | $0.169879 | $0.018875 | $0.081709 |
| Codex Short | 11/36 | 100 | 0 | 35630 | 576553 | 0 | 14803 | $0.152497 | $0.013863 | $0.061036 |
| Claude Code Original | 9/36 | 100 | 0 | 95229 | 176620 | 0 | 17751 | $0.183895 | $0.020433 | $0.038095 |
| Claude Code Current | 8/36 | 105 | 0 | 93221 | 187096 | 0 | 16576 | $0.178235 | $0.022279 | $0.043328 |
| Claude Code Short | 9/36 | 99 | 0 | 92432 | 163208 | 0 | 16062 | $0.173001 | $0.019222 | $0.035543 |

Spend and per pass use the cache discount. Full per pass reprices the same input, including cached tokens, at the full rate. The following totals include opening input exactly once per session. Normal completion includes wrong answers.

| Setup | Normal | Limit | Client exit | Missing usage | Metered openings | Opening input | All tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Original | 35 | 1 | 0 | 0 | 36 | 191418 | 539316 |
| Codex Current | 32 | 4 | 0 | 0 | 36 | 194442 | 681230 |
| Codex Short | 34 | 2 | 0 | 0 | 36 | 193758 | 626986 |
| Claude Code Original | 33 | 3 | 0 | 0 | 36 | 74556 | 289600 |
| Claude Code Current | 34 | 2 | 0 | 0 | 36 | 77586 | 296893 |
| Claude Code Short | 35 | 1 | 0 | 0 | 36 | 76888 | 271702 |

Across 36 attempts per setup the candidate reduced opening input relative to Current by 684 tokens in Codex and 698 in Claude Code. Compared with Original it added 2,340 and 2,332 opening tokens respectively. The full task mix below includes the larger cost of repairs and every failed attempt. The per-workload decisions above determine adoption.

| Client | Input price | Original → Short | Original → Current | Current → Short |
| --- | --- | ---: | ---: | ---: |
| Codex | Discount | -0.1% | -36.3% | 26.6% |
| Codex | Full | 4.6% | -27.6% | 25.3% |
| Claude Code | Discount | 5.9% | -9.0% | 13.7% |
| Claude Code | Full | 6.7% | -13.7% | 18.0% |

## Method

- Codex CLI 0.177.4 and Claude Code 2.1.351 ran local Qwen3 4B Instruct on Ollama 0.40.22 with Node.js 24.22.3 on Windows. The plan pins the model digest, tool schemas and source files. Temperature was zero. Each session allowed eight calls, at most 2,048 generated tokens per call and 24,576 context tokens. Each client kept its own reasoning settings and tools across all setups.
- Each [fresh fixture](client.mjs) used isolated client homes and the same project paths. Both installation variants used the same installer in a temporary copy with the selected rule, ran setup and verification, then checked undo. No previews, automatic tests, prompt rewrites or routing were enabled. The user did not invoke a skill.
- Twelve scripted sessions checked setup, matched inputs, manual tools and restoration before inference. The runner compared 72 triples of opening inputs allowing for the installed paragraph, Git identity and session metadata. Client context dates were fixed to 2026-12-22. Each block started with a cold server and reused one slot across 18 interleaved projects. The second repeat reversed project, client and setup order. Current always ran in the middle. Two repeats cannot establish the size or reliability of effects in other settings.
- [Repairs](repairs.json) required a saved JavaScript fix, input preservation and two public plus eight hidden cases. Public reports also included regression tests for a total of eight or 57. The agent had to receive a passing report after the final save. Odd repairs required a failing report by the call proposing the first save. A check proposed alongside that save was too late. Projects 01–03 named the file.
- [Other requests](tasks.json) required exact typed JSON, an exact case-sensitive label or a majority on each of four writing criteria. Three independent AI reviewers saw each distinct writing response and its request and rubric without client, setup or cost labels. They agreed on all 140 criterion decisions for 35 distinct responses. These are AI judgments. A [receipt](../listing/receipt.mjs) requires the full tool response and matching call identifier in a later metered call. A target read or a search returning target text can qualify.
- Ollama issued no invoice. We estimated USD per million tokens at $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full price charges $1 for all input. Local setup cost $0 in provider fees once over 200 uses. There were no extra tool or model fees. Hardware, energy and offline grading are excluded. Cost per success divides all attempt costs by successes. Savings equal one minus the ratio of new to prior cost per success. Missing usage or zero successes makes that cost per success undefined.
- The [scorer](report.mjs) requires at least 30% savings per workload, with 50% as the stretch goal, no lost matched first passes and no decrease in working repairs. Both repeats and the combined result must qualify at both prices. Switching to Short requires success against both Original and Current for both clients on all workloads.

## Interrupted run

An earlier collection stopped during the 33rd session when the runner exited. It had no completed group of three matched blocks, so it could not resume under the plan. We preserved its records privately and ran a fresh comparison from the start with the same frozen files. No earlier session was substituted into the 216 matched sessions.

| Earlier Codex block | Starts | Finished | Metered calls | Fresh input | Cache reads | Cache writes | Output | Discounted spend | Full spend |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 18 | 18 | 45 | 14,311 | 253,182 | 0 | 6,624 | $0.0661252 | $0.293989 |
| Current | 15 | 14 | 49 | 18,410 | 286,290 | 0 | 7,388 | ≥$0.0765910 | ≥$0.334252 |

The earlier run cost at least $0.1427162 at discounted rates or $0.6282410 at full rates. Its last session has incomplete usage and no final grade. A comparison including that run is inconclusive. We cannot assign it a cost per success or claim a saving across both collections.

## Reproduce

With Node.js 22 or 24, run the following from the repository root to check fixture and source hashes, verify the public totals and rebuild the dashboard.

```sh
node eval/agent/grounded/run.mjs audit
node eval/agent/grounded/evidence.mjs verify
node scripts/export-grounded.mjs
node --test "test/grounded*.test.mjs"
```

For an independent sample start with the [frozen checkout](https://github.com/DattaDhebe/ape/tree/c41aa71e74806c431a0a5e76edd7d44800848d25), pinned runtimes, Git and a local copy of the specified model. Use a fresh private study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if necessary. Use only the isolated fixtures. Collection includes the preflight check and can resume only after complete groups of three matched blocks.

```sh
node eval/agent/grounded/run.mjs mock
node eval/agent/grounded/run.mjs collect
node eval/agent/grounded/evidence.mjs blind
```

Give each independent reviewer a separate `grounded-review-N.local.json` file. Fill only `checks` with four binary digits in rubric order. Use `node eval/agent/grounded/evidence.mjs replicate` to store an independent result privately. With the original local records and reviews, `node eval/agent/grounded/evidence.mjs replay` reconstructs the anonymous evidence.

Public data permits checks of costs, recorded tool order, outcomes and votes. Regrading answers, running saved code and verifying the original receipt contents require private records. Keep prompts, responses, edited files and logs local.
