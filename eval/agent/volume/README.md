# Coding setup with shorter test reports

**Keep the reporter optional.** In 144 local sessions, Codex used 3.4% fewer total tokens and Claude Code used 2.3% fewer. Codex lost two verified repairs and gained two writing passes. Claude Code lost three classifications. The combined setup failed the [release criteria](../../../GOAL.md) for both clients.

[Compare costs, calls and correct answers](https://dattadhebe.github.io/ape/reporter/?study=volume#tasks) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/a42e3ca7681a5a8b11dc8b5d3af333b71ce3666e/eval/agent/volume/plan.json) · [Anonymous ledger](evidence.json) · [Collection and scoring note](collection.md)

## What the comparison covers

In the [earlier test-output study](../suite/README.md) Codex lost a writing pass in each repeat on a small project. For this new comparison we kept small reports intact and included the actual coding setup in the cost.

- **Standard** kept the existing project rule and returned the default Node.js spec report.
- **APE** ran `ape setup --agent all --yes` and `ape setup --agent all --check` on top of the same rule. Its [experimental reporter](../../../profiles/sample-reporter.mjs) showed the first 12 ordinary passes, included one notice when hiding more and kept every failure, diagnostic and total. Six-test projects kept their full report. Large projects had 144 companion tests. Repairs added two public examples. Mixed runs added one failing case.

The agent chose when to read, edit and run tests. No prompt template, manual skill, extra model call or automatic test invocation was required. The comparison measures both changes together, so it cannot attribute a change to the reporter alone. The separate [optional npm installation](../../reporter/README.md#keep-small-reports-intact) affects anyone running the changed test script. The experiment used an isolated tool to run the reporter. It never executed arbitrary project commands.

## Results by workload

Arrows go from Standard to APE. Each session included one attempt with up to eight model calls, including internal corrections. There were no external retries, so eventual success equalled first-pass success. Cost per pass divides all applicable spend, including failed attempts, by passes. A negative saving means higher cost. Zero passes are a failure and leave cost per pass undefined.

| Agent | Task | First passes | Calls | USD per pass | Savings | Full input | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 2 → 0 of 12 | 61 → 61 | 0.046281 → Undefined | Undefined | Undefined | Inconclusive |
| Codex | Extraction | 4 → 4 of 8 | 14 → 14 | 0.005026 → 0.003011 | 40.1% | 8.1% | Missed |
| Codex | Classification | 4 → 4 of 8 | 14 → 14 | 0.004980 → 0.002920 | 41.4% | 8.3% | Missed |
| Codex | Writing | 2 → 4 of 8 | 12 → 12 | 0.009981 → 0.003844 | 61.5% | 52.6% | Met |
| Claude Code | Repair | 4 → 4 of 12 | 66 → 65 | 0.025815 → 0.022000 | 14.8% | 4.9% | Missed |
| Claude Code | Extraction | 4 → 4 of 8 | 14 → 14 | 0.006135 → 0.004374 | 28.7% | 15.7% | Inconclusive |
| Claude Code | Classification | 5 → 2 of 8 | 14 → 22 | 0.005079 → 0.014073 | −177.1% | −299.1% | Missed |
| Claude Code | Writing | 4 → 4 of 8 | 14 → 14 | 0.006348 → 0.004468 | 29.6% | 16.5% | Inconclusive |

**Only Codex writing reached both targets at both prices in both repeats.** One project accounted for both gains. Removing both repeats of that project from the recorded totals leaves just 8.5% savings with discounted cache reads. Four of eight writing attempts with APE still failed. This sensitivity check cannot predict what a fresh run without that project would cost.

**Codex extraction and classification** saved more than 40% per pass with discounted reads. At full input prices those savings fell below 9%. Claude Code extraction and writing crossed 30% with discounted reads only in the second repeat. Claude Code classification took eight additional calls. The three lost classifications came from the self-contained task and the small test suite, where the reporter omitted no pass lines.

## Working code and completed repairs

Each repair required a saved function that passed two public and eight hidden executable tests, including input preservation. The agent had to receive a passing check after its last save. Three of six projects per repeat explicitly required running the tests before editing, too. Credit for this step required a received failing test result from before the first accepted write.

| Agent | Setup | Saved code passed tests | Finished with working code | Missed first required check¹ | Missed only final check¹ | Fully complete |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Standard | 9 | 9 | 5 | 2 | 2 |
| Codex | APE | 11 | 10 | 6 | 4 | 0 |
| Claude Code | Standard | 10 | 10 | 6 | 0 | 4 |
| Claude Code | APE | 10 | 10 | 6 | 0 | 4 |

¹ Among normally completed sessions with working code, count missing early verification first. A missing early check cannot be recovered by running tests later. The two columns count disjoint groups.

One Codex APE repair hit the eight-call limit with working code. The other three limit exits had failing code. All four count as failed attempts. The same repair, `volume-code-04`, hit the limit in the first Codex APE session and both Claude Code APE sessions. Claude Code completed that project in both Standard sessions, but neither saved solution passed all ten tests.

## What reached each model

| Client and setup | Tasks passed | Model calls | Fresh input | Cache reads | Output | All tokens | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex Standard | 12/36 | 101 | 54,819 | 545,729 | 10,788 | 611,336 | 0.1525439 |
| Codex APE | 12/36 | 101 | 25,769 | 554,127 | 10,663 | 590,559 | 0.1238337 |
| Claude Code Standard | 17/36 | 108 | 112,241 | 190,391 | 11,826 | 314,458 | 0.1785841 |
| Claude Code APE | 14/36 | 115 | 73,453 | 219,875 | 14,018 | 307,346 | 0.1515125 |

For this exact task mix, estimated cost per correct task fell **18.8%** for Codex with discounted reads and **3.3%** at full input prices. For Claude Code, total spend fell 15.2% with discounted reads while cost per correct task **rose 3.0%**. Full input prices put the increase at 21.2%. Pooled results can hide losses within workloads.

| Client and setup | Checks run | Matched reports | Of those, clipped by client | Ordinary pass lines omitted by reporter in matched reports |
| --- | --- | --- | --- | --- |
| Codex Standard | 22 | 22 | 15 | 0 |
| Codex APE | 24 | 23 | 0 | 1,588 |
| Claude Code Standard | 32 | 32 | 6 | 0 |
| Claude Code APE | 33 | 27 | 0 | 2,522 |

A check earned credit only when the tool call ID and report matched a subsequent metered request. Both clients sometimes shortened long tool results themselves. The [receipt check](receipt.mjs) accepts a clipped version only if the visible text matches exactly apart from the defined client marker and every affected line is an ordinary pass. A missing failure, diagnostic or total invalidates that match. Ambiguous repeated reports receive no credit. Counts of omitted lines cannot be converted directly into saved tokens.

## Variation and method

Each repeat has six repairs and four tasks per other workload per setup. The following savings use discounted cache reads followed by full-price input. Repeats share the same projects and do not measure variation across unseen repositories.

| Agent | Task | Passes 1 | Savings 1 | Passes 2 | Savings 2 |
| --- | --- | --- | --- | --- | --- |
| Codex | Repair | 2 → 0 | Undefined / Undefined | 0 → 0 | Undefined / Undefined |
| Codex | Extraction | 2 → 2 | 40.1% / 8.1% | 2 → 2 | 40.1% / 8.1% |
| Codex | Classification | 2 → 2 | 40.7% / 8.1% | 2 → 2 | 42.1% / 8.6% |
| Codex | Writing | 1 → 2 | 64.8% / 52.5% | 1 → 2 | 59.4% / 52.7% |
| Claude Code | Repair | 2 → 2 | 15.1% / 4.1% | 2 → 2 | 14.5% / 5.7% |
| Claude Code | Extraction | 2 → 2 | 26.7% / 15.7% | 2 → 2 | 30.9% / 15.7% |
| Claude Code | Classification | 3 → 1 | −225.3% / −373.0% | 2 → 1 | −125.4% / −223.2% |
| Claude Code | Writing | 2 → 2 | 27.8% / 16.6% | 2 → 2 | 31.7% / 16.4% |

- **Environment.** Codex CLI 0.177.4 and Claude Code 2.1.351 used local Qwen3 4B Instruct on Ollama 0.40.22. Both kept native roles, temperature zero, a 24,576-token context and up to 2,048 output tokens per call. Five tools let them list, search, read, save and check disposable projects.
- **Pairing.** Each client ran both setups on all 18 new synthetic projects twice in fresh client homes. The second repeat reversed the project order and which setup went first. Each 18-session block started cold with a single warm slot thereafter. All 72 opening pairs matched after excluding session identifiers, the added rule and the clean fixture commit ID in audit copies. Actual usage includes the rule and every provider call. Eight scripted preflight sessions verified installation and delivery without inference.
- **Grading.** Extraction required exact keys, types and values. Classification required the exact label. Three independent blinded AI reviewers agreed on every rubric item for all 20 distinct writing responses. Four checks had to pass by majority. Human preference remains unmeasured. Tasks requiring a report also needed a matched receipt.
- **Pricing.** The local provider issued no bill. Illustrative rates in USD per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The second price charges $1 for all input. No cache writes or extra tool fees occurred. Count setup once over 200 requests at zero provider cost. Hardware, electricity, wall time and offline grading are excluded. The demo lets you price model and test calls separately.
- **Decision.** Savings equal one minus the ratio of APE to Standard cost per pass. The [plan](plan.json) requires at least 30% savings, with 50% as the stretch goal, no matched pass loss, no subgroup or working-code decline and a delivered large report in both setups. Apply these checks overall and in each repeat at both prices. A missing cost or inconsistent decision is inconclusive. Neither client qualifies across all four workloads.

## Verify offline

Run these commands from a full checkout with Node.js 22 or 24.

```sh
node eval/agent/volume/run.mjs audit
node eval/agent/volume/evidence.mjs verify
node eval/agent/volume/breakdown.mjs
node scripts/export-volume.mjs
node --test "test/volume-*.test.mjs"
```

The secondary breakdown groups projects by their preassigned suite size and removes one project at a time with both repeats. It does not change the frozen decision. The [collection instructions](collection.md) cover a fresh run and the separate reader used to restore verified client and setup labels before grading. Replaying the original private observations reproduced the published ledger. Only aggregate results, anonymous task IDs, measurements, check flags and rubric votes are public.
