# What happens after a failed edit?

**Keep automatic checks and the recovery reminder opt-in.** In 216 local sessions, the APE guide with automatic feedback doubled verified Codex repairs from 4 to 8 of 12. Estimated cost per correct repair fell 48.0%. Claude Code stayed at 4 of 12 and cost 21.0% more per correct repair. Three missing usage records in the separate counts-only setup leave the reminder’s own effect unresolved.

[Compare the three setups and change test fees](https://dattadhebe.github.io/ape/reporter/recovery.html) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/0d1a1cb2c99821a6beefa038a9909792e1341229/eval/agent/recovery/plan.json) · [Anonymous evidence](evidence.json) · [Practice exercise](../../../examples/repair-host.md#try-a-recovery-reminder)

## What changed

We tested a finding from the [earlier study](../readback/README.md) on 18 new synthetic projects. Repeated edits after a failed check had used many calls without a successful repair. We compared three setups on every project, in fresh Codex and Claude Code sessions.

1. **Original** kept the project rule and ran tests on demand.
2. **Counts** added the APE coding guide with `node cli.mjs setup --agent all --yes` and verified it with `--check`. A separately authorized [tool host](tools.mjs) attached test counts to the first successful read of the editable source unless the agent had already checked or saved. It also tested every successful save.
3. **Recovery** kept Counts and enabled [one optional reminder](../../../profiles/repair-feedback.mjs). If a test run after saving failed, the preceding run failed too and the pass count stayed flat or fell, the host suggested comparing a failing case with the request. It gave no proposed fix, made no model call and left retries available.

Ordinary project setup installs only the guide. All three setups retained the original request, existing conventions, five tool definitions, permissions and full test reports on demand. Read-only tasks had no automatic tests or reminders. Original → Recovery measures the combined change. Counts → Recovery isolates the reminder where usage and cache conditions permit.

## First attempts and price per success

Each fresh session was one attempt, including up to eight model calls for tools and corrections. There were no external retries. First and eventual passes are equal. The complete primary comparison covers 144 sessions and 466 calls. Costs include failed attempts. Negative savings mean a higher price per correct task.

| Agent | Workload | First passes | Calls | Estimated USD per pass | Savings | Full input | 30% goal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 4 → 8 of 12 | 66 → 70 | $0.027050 → $0.014064 | 48.0% | 45.8% | Met |
| Codex | Extraction | 2 → 2 of 8 | 16 → 21 | $0.007571 → $0.010030 | −32.5% | −34.6% | Missed |
| Codex | Classification | 4 → 2 of 8 | 13 → 13 | $0.003102 → $0.006211 | −100.2% | −102.6% | Missed |
| Codex | Writing | 2 → 4 of 8 | 17 → 14 | $0.010494 → $0.005037 | 52.0% | 57.5% | Met |
| Claude Code | Repair | 4 → 4 of 12 | 71 → 80 | $0.024151 → $0.029233 | −21.0% | −21.4% | Missed |
| Claude Code | Extraction | 2 → 2 of 8 | 15 → 14 | $0.012287 → $0.012309 | −0.2% | 3.9% | Missed |
| Claude Code | Classification | 4 → 4 of 8 | 14 → 14 | $0.005340 → $0.005500 | −3.0% | −3.4% | Missed |
| Claude Code | Writing | 4 → 4 of 8 | 14 → 14 | $0.005594 → $0.005801 | −3.7% | −3.9% | Missed |

Codex gained the floor display and tab expansion repairs in both repeats, with no lost repair passes. It also gained the writing task about splitting reviews of passing tests. It lost the queue classification task in both repeats, even with a received report. Claude Code had the same set of correct projects in Original and Recovery. Neither client met the [goal](../../../GOAL.md) across workloads.

**Why cost per pass and token use moved in different directions.** Codex used 417,882 → 454,938 tokens on repairs. Estimated repair spending rose 4.0%, from $0.108199 to $0.112511. Twice as many correct repairs brought the cost per pass down. For the whole 36-attempt mix per setup, Codex used 675,469 → 730,237 tokens and passed 12 → 16. Its cost per pass fell 21.0% with the cache discount or 19.1% at full input prices. Claude Code used 323,788 → 363,829 tokens and passed 14 in both setups. Its cost per pass rose 13.2% or 15.2% respectively.

### Variation across repeats

The order of projects, clients and the two outer setups reversed. Counts stayed in the middle. The same projects appeared in each repeat, so a repeated gain can reflect the same underlying case.

| Agent | Workload | Passes 1 | Passes 2 | Savings 1 | Savings 2 | Full input 1 | Full input 2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 2 → 4 of 6 | 2 → 4 of 6 | 53.9% | 40.2% | 47.5% | 43.9% |
| Codex | Extraction | 1 → 1 of 4 | 1 → 1 of 4 | −36.4% | −28.6% | −40.9% | −28.3% |
| Codex | Classification | 2 → 1 of 4 | 2 → 1 of 4 | −99.6% | −100.8% | −102.5% | −102.7% |
| Codex | Writing | 1 → 2 of 4 | 1 → 2 of 4 | 55.0% | 49.97% | 59.9% | 54.8% |
| Claude Code | Repair | 2 → 2 of 6 | 2 → 2 of 6 | −36.7% | −6.3% | −36.9% | −8.3% |
| Claude Code | Extraction | 1 → 1 of 4 | 1 → 1 of 4 | −1.9% | 1.5% | −2.6% | 9.6% |
| Claude Code | Classification | 2 → 2 of 4 | 2 → 2 of 4 | −2.9% | −3.1% | −3.4% | −3.4% |
| Claude Code | Writing | 2 → 2 of 4 | 2 → 2 of 4 | −3.8% | −3.6% | −4.0% | −3.8% |

The 30% threshold held for Codex repairs and writing in both repeats at both prices. The 52.0% pooled writing saving exceeded the stretch target. Its second repeat fell just below 50% with the cache discount. Writing used read-only projects, so the guide and the surrounding cache history matter here. A reminder could never fire on these tasks.

## What happened after a failed save?

| Repair measure | Codex Original | Counts | Recovery | Claude Code Original | Counts | Recovery |
| --- | --- | --- | --- | --- | --- | --- |
| Verified first passes out of 12 | 4 | 6 | 8 | 4 | 4 | 4 |
| Saved functions passing all ten tests | 5 | 6 | 8 | 5 | 4 | 6 |
| Passes with manual evidence alone | 4 | 0 | 0 | 4 | 0 | 0 |
| Known manual test runs | 11 | 5 | 6 | 15 | 3 | 6 |
| Automatic test runs | 0 | 16 | 25 | 0 | 26 | 34 |
| Initial runs when only a final check was required | 0 | 5 | 6 | 0 | 6 | 6 |
| Sessions with a manual recheck after an automatic save check | 0 | 0 | 0 | 0 | 0 | 2 |
| Sessions with an eligible failed save | 0 | 2 | 4 | 0 | 6 | 7 |
| Reminders delivered to the model | 0 | 0 | 4 | 0 | 0 | 7 |
| Subsequent model calls in eligible sessions | 0 | 7 | 16 | 0 | 22 | 26 |
| Verified passes in eligible sessions | 0 | 0 | 2 | 0 | 0 | 0 |
| Sessions hitting the call limit | 1 | 2 | 3 | 2 | 7 | 8 |
| Interrupted sessions | 0 | 2 | 0 | 0 | 1 | 0 |

All 11 reminders reached a later metered call. Two Codex sessions with reminders passed, both on the same tab expansion task. No Claude Code session with a reminder passed. Eligibility depends on what the agent did before the reminder, and the eligible projects differ by setup. Comparing only these sessions cannot establish a causal effect.

We then tested a [specific failing example in place of the reminder](../example/README.md) on 18 new projects. Claude Code passed the same six repairs in both setups. Two incomplete Codex calls prevent an overall cost comparison in that study.

The manual-only row rescored the same saved work with automatic reports excluded. It shows that every successful repair with APE relied on automatic evidence to meet the requested verification steps. It cannot predict what an agent would have done without automatic checks. For example, two Claude Code repairs in Recovery passed the executable tests but hit the call limit.

**Test fees matter.** Each request ran a suite once. Codex used 11 → 31 runs and Claude Code 15 → 40 in the primary repair comparison. At $0.001 per run, estimated savings with the cache discount became 39.8% for Codex and −40.6% for Claude Code. At $0.005 they became 18.0% and −84.7%. [Reprice the same calls](https://dattadhebe.github.io/ape/reporter/recovery.html) to see the sensitivity to test fees.

### Why Counts is inconclusive

All three calls without verified final usage occurred in Counts. Each affected attempt failed and retained all prior usage. The missing call was never retried. The host started a fresh local server for the remaining tasks in that block. Interrupted attempts have no recorded tool history, so Counts activity above covers only available histories.

| Client | Repeat | Project | Known calls before the missing charge |
| --- | --- | --- | --- |
| Claude Code | 1 | Floor display | 6 |
| Codex | 2 | Change highlighter | 6 |
| Codex | 2 | Quiet hours | 3 |

Below, first passes and metered calls follow Original / Counts / Recovery. The **entire** study includes 693 metered calls plus three with unknown charges. We withhold prices and savings on incomplete bills. Both pooled comparisons involving Counts are inconclusive for all workloads because interruptions changed cache history. Read-only tasks also had no opportunity for a reminder.

| Agent | Workload | First passes | Metered calls | Counts USD per pass | Original → Counts savings | Counts → Recovery savings |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 4/6/8 | 66/63/70 | Undefined | Undefined | Undefined |
| Codex | Extraction | 2/2/2 | 16/17/21 | $0.008715 | −15.1% | −15.1% |
| Codex | Classification | 4/2/2 | 13/13/13 | $0.006211 | −100.2% | 0.0% |
| Codex | Writing | 2/4/4 | 17/14/14 | $0.007436 | 29.1% | 32.3% |
| Claude Code | Repair | 4/4/4 | 71/78/80 | Undefined | Undefined | Undefined |
| Claude Code | Extraction | 2/2/2 | 15/14/14 | $0.012319 | −0.3% | 0.1% |
| Claude Code | Classification | 4/4/4 | 14/14/14 | $0.005500 | −3.0% | 0.0% |
| Claude Code | Writing | 4/4/4 | 14/14/14 | $0.006203 | −10.9% | 6.5% |

## What the measurement covers

- **Projects and grading.** Each [repair](repairs.json) had two public and eight hidden cases with input preservation. A correct task required a normal finish, working saved code and a received passing report after the final save. Three projects also required a received failure before the first successful edit. A check proposed alongside the first save came too late. A tool response counted only with its native call ID and matching full response in a metered request.
- **Other requests.** Each of the [other workloads](tasks.json) included one self-contained request and three requiring a received test report. We graded exact typed JSON, exact labels and four writing criteria. Three independent blinded AI reviewers agreed on every criterion for all 19 distinct writing responses. These grades do not measure human preference.
- **Setup and matching.** We froze the plan and inputs before measurement. Twelve scripted sessions verified actual CLI activation and response timing. All 72 sets of opening inputs matched apart from the installed guide, the initial Git commit identifier and session metadata. Both installed setups also matched with the guide and commit preserved. Only native date fields used a fixed synthetic day. The runner used disposable projects and client homes, one model slot, a cold start per 18-task block and a fresh start after each interruption.
- **Runtime.** Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct through Ollama 0.40.22 on Windows with Node.js 24.22.3. Each call used temperature zero, a 24,576-token context and a 2,048-token output limit. The plan pins the model digest and fingerprints the tools and reasoning settings. These are small local samples. Other models, agents, projects, hosted services and suite costs may behave differently.
- **Accounting.** Ollama issued no invoice. Illustrative rates per million tokens are $1 for fresh input, $4 for output, $0.10 for cache reads and $1.25 for cache writes. Full input prices all input at $1. Model and tool fees are zero unless explicitly repriced. Local setup adds zero provider charges once across 200 uses. Energy, hardware and offline grading are excluded. Divide total spend across attempts by successes. Savings equal one minus the ratio of the two costs per pass. Missing usage or zero successes leaves the affected cost per pass and savings undefined.
- **Decision.** Require 30% savings, no matched first-pass losses, no loss of working repairs or required subgroup accuracy, and the specified report and reminder delivery in both repeats under both prices. A positive result in one workload cannot enable a default for all projects.

## Reproduce

Verify the published evidence offline with Node.js 22 or 24.

```sh
node eval/agent/recovery/run.mjs audit
node eval/agent/recovery/evidence.mjs verify
node scripts/export-recovery.mjs
node --test "test/recovery*.test.mjs"
```

To collect a new sample, use the [frozen checkout](https://github.com/DattaDhebe/ape/tree/0d1a1cb2c99821a6beefa038a9909792e1341229), pinned versions, Git, local model and a fresh study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. The study host is for these isolated fixtures only. Resume only after three complete matched blocks.

```sh
node eval/agent/recovery/run.mjs mock
node eval/agent/recovery/run.mjs collect
node eval/agent/recovery/evidence.mjs blind
```

Assign each reviewer a separate `recovery-review-N.local.json` file. Change only the four digits in each `checks` field in rubric order. Run `node eval/agent/recovery/evidence.mjs replicate` to save a new comparison privately. The original private observations and reviews reproduce the published evidence with `node eval/agent/recovery/evidence.mjs replay`. Only synthetic fixtures, anonymous counts, grades and votes are public. Keep private requests, replies and logs local.
