# Can a shorter role and a save reminder lower cost per correct task?

**Codex met the 50% stretch goal for extraction and writing on this local model. Neither client qualified across all four workloads.** The regular installer leaves these experimental changes off.

[Explore both clients and change prices](https://dattadhebe.github.io/ape/reporter/?study=status#tasks) · [Frozen plan](plan.json) · [Anonymous results](evidence.json) · [Matched comparisons](matched.mjs)

## Results from 144 sessions

Each arrow goes from Standard to Reminders. Counts are first passes and eventual passes out of the attempts **per setup**. Costs are estimated USD per correct completion at the observed cache discount. Full input charges all input at the fresh rate. Negative savings mean a higher cost.

| Client | Workload | Attempts | Passes | Estimated cost per pass | Savings | Full input |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 12 | 2 → 5 | $0.040239 → $0.012217 | 69.6% | 77.5% |
| Codex | extraction | 8 | 4 → 6 | $0.003735 → $0.000895 | 76.0% | 76.8% |
| Codex | classification | 8 | 0 → 0 | undefined → undefined | undefined | undefined |
| Codex | writing | 8 | 6 → 6 | $0.003367 → $0.001269 | 62.3% | 64.6% |
| Claude Code | repairs | 12 | 6 → 7 | $0.015072 → undefined | undefined | undefined |
| Claude Code | extraction | 8 | 6 → 4 | $0.003199 → $0.002628 | 17.8% | 20.7% |
| Claude Code | classification | 8 | 4 → 2 | $0.004869 → $0.005355 | −10.0% | −6.7% |
| Claude Code | writing | 8 | 6 → 6 | $0.003685 → $0.001989 | 46.0% | 35.5% |

**All pooled Claude Code comparisons are inconclusive.** One repair in the second Reminders block for Claude Code reached a provider timeout after five measured calls. The incomplete call had no final usage record. That attempt failed and was never retried. A fresh process for the remaining tasks changed cache history. The affected repair cost is undefined. The other price estimates describe the recorded usage only. Among all clients, 439 calls had verified usage and one had unknown usage. Five separate repairs reached the call limit. Two used Codex with Reminders, two used Claude Code with Reminders and one used Claude Code with Standard.

## What changed

- **Codex extraction and writing** each used 14 calls per setup. Extraction gained two passes on a single project with a six-test report. Writing passed exactly the same six cases. First-pass accuracy rose from 50% to 75% for extraction and held at 75% for writing. Total input including cache reads fell from 79,609 to 27,132 tokens for extraction and from 79,418 to 27,000 for writing. Neither workload used the save reminder. Each workload contains just four different tasks.
- **Codex repairs** improved by four matched passes and lost one. Cases naming a file fell from 1/6 to 0/6. Cases without a file name rose from 1/6 to 5/6. Eight solutions per setup passed all ten executable tests. Received passing checks after saving increased from four to seven. All 16 successful saves in Reminders reached metered follow-ups. Calls rose from 55 to 69. The second repeat lost working repairs, so the lower cost per pass fails the accuracy requirement. Neither setup passed a Codex classification.
- **Claude Code** lost two extraction and two classification passes on the self-contained requests. Both setups passed the same six writing cases. Repair passes rose by one, yet verified working repairs fell from ten to nine. The interrupted repair has no tool ledger. Ten of 11 recorded successful saves in Reminders delivered a note.
- **Writing review** covered 23 distinct responses. All three blinded AI reviewers agreed on every four-item score. Repeated outputs shared a grade. This agreement does not establish human preference.

### Input and calls

Opening input is the sum of all first-call input, including cache reads. It is already part of the usage totals. The decline was 64.9% on Codex and 47.7% on Claude Code. Both clients made more calls. Shorter opening context alone cannot establish a saving per correct task.

| Client | Setup | Opening input | Fresh input | Cache reads | Output | Metered calls | Known spend |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Standard | 191,718 | 34,086 | 507,839 | 10,688 | 95 | $0.1276219 |
| Codex | Reminders | 67,230 | 16,267 | 227,775 | 10,656 | 111 | $0.0816685 |
| Claude Code | Standard | 74,946 | 88,019 | 204,630 | 10,684 | 109 | $0.1512180 |
| Claude Code | Reminders | 39,212 | 41,275 | 138,919 | 15,730 | 124 | ≥ $0.1180869 |

No cache writes or extra fees were recorded. The final row includes all known charges from the interrupted attempt.

## Repeat variation

Each repeat includes six repairs and four tasks in each other workload per setup. Savings show discounted reads / full input. The second Claude Code repeat is inconclusive for every workload.

| Client | Workload | First passes, repeat 1 | Savings, repeat 1 | First passes, repeat 2 | Savings, repeat 2 |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 1 → 2 | 60.0% / 71.9% | 1 → 3 | 75.9% / 81.2% |
| Codex | extraction | 2 → 3 | 76.0% / 76.8% | 2 → 3 | 76.1% / 76.8% |
| Codex | classification | 0 → 0 | undefined / undefined | 0 → 0 | undefined / undefined |
| Codex | writing | 3 → 3 | 61.2% / 64.6% | 3 → 3 | 63.0% / 64.6% |
| Claude Code | repairs | 3 → 3 | 22.5% / 29.2% | 3 → 4 | undefined / undefined |
| Claude Code | extraction | 3 → 2 | 18.9% / 20.7% | 3 → 2 | 16.6% / 20.7% |
| Claude Code | classification | 2 → 1 | −7.8% / −6.5% | 2 → 1 | −12.6% / −7.0% |
| Claude Code | writing | 3 → 3 | 44.7% / 35.5% | 3 → 3 | 47.1% / 35.4% |

As a secondary sensitivity check we removed both repeats of each project in turn and recomputed the ratios from the remaining calls. Codex extraction savings ranged from 65.8% to 82.8% with discounted reads and 65.5% to 82.7% at full input. Writing ranged from 60.0% to 63.7% and 63.9% to 64.9%, respectively. The extraction accuracy gain disappears when the six-test project is omitted. These are descriptive ranges from the same calls, with the original cache history. They leave the frozen decision unchanged. No smaller selection resolves the interrupted Claude Code comparison.

## What the client received

We [checked prompt delivery](../render/README.md) using 42 metered local calls before collecting these results. Eight scripted native sessions then exercised the actual tool paths with a mock provider. Those diagnostics are separate from the measured attempts.

- Standard used the normal client role and full Node test reports. Reminders used [one fixed role](../../../profiles/project-status.mjs), a conditional verification reminder and the [compact reporter](../../reporter/README.md). Both ran tests on demand. The host made no routing, prompt rewriting or extra verification calls.
- The host matched successful writes by tool name, ID and the exact receipt. A reminder counts once per distinct save that reached a metered follow-up, even when the client later resubmitted the same history. No reminder grants a permission or counts as proof of a check. Local tests and model calls can still fail.
- The original request, project instructions, permissions and five project tools were fixed. Each matched first request was checked outside the role, changing metadata and the clean Git status block Claude Code omits with a custom role. We priced all tokens actually used, including instructions and tool history. The comparison measures the combined setup. It cannot separate individual effects.
- The shorter role replaces the built-in client role in a disposable host. This can change behavior beyond token counts. Keep it out of normal projects. The installer leaves the client role unchanged. For an experiment, remove the custom role, restore normal save receipts and select full reports to undo all three changes.

## How we scored and priced each attempt

We published the [protocol, projects and decision rules](https://github.com/DattaDhebe/ape/tree/70c1456a6efd01b83d516fc0136b6c539ced81d8/eval/agent/status) before measurement. Eighteen synthetic projects were each run twice per setup and client. We reversed project order on repeat two and balanced which setup ran first. Each block started with a cold process and one model slot shared across its 18 sessions.

- Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct on Ollama 0.40.22 with Node 24.22.3. Each session allowed eight calls, up to 2,048 output tokens per call, temperature zero and a 24,576-token context. We counted internal retries, invalid tool calls, failures and incomplete attempts. There was no external retry, so first-pass and eventual success rates are equal.
- Repairs required two public tests and eight hidden tests, preserved inputs and a received passing report after the last save. Three projects also required a received failure from before the first save. The first three named the file. Order reflects when tests ran, even when a client delivered several results together. Ambiguous report delivery received no credit.
- Each remaining workload included one self-contained request plus three requesting test results. The suites had six passes, 55 passes, or 55 passes and one failure. A received failure was valid evidence. Extraction required exact JSON values and types. Classification required the exact label. Writing required a majority of three blinded AI reviewers on each of four criteria.
- Each estimate uses USD per million tokens. Fresh input cost $1, cache reads $0.10, cache writes $1.25 and output $4. Full input reprices all three input categories at $1 using the same sessions. Setup once over 200 uses and local tool calls incurred zero provider fees. Hardware, energy and offline grading are excluded. Ollama issued no bill.
- Divide total spend, including failed attempts, by correct tasks. Savings equal one minus Reminders cost per correct task divided by Standard cost per correct task. Zero successes or unverified spend leave the affected cost undefined. Each client and workload needs at least 30% savings overall and on both repeats under both prices, with 50% as the stretch goal. First passes must hold for every subgroup, working repairs must hold and required tool exposure must be present. The demo can reprice calls and checks without changing these decisions.

## Reproduce

Verify the public results without running a model.

```sh
node eval/agent/status/run.mjs audit
node eval/agent/status/evidence.mjs verify
node eval/agent/status/matched.mjs
node --test test/status-policy.test.mjs test/status-evidence.test.mjs test/status-view.test.mjs
node scripts/export-status.mjs
```

For a new comparison, use the versions and model digest in the [plan](plan.json) with Git, a fresh private trial directory and the supplied fixtures. Set `APE_CLAUDE_BIN` if needed. Resume collection only after a matched pair of complete blocks.

```sh
node eval/agent/status/run.mjs mock
node eval/agent/status/run.mjs collect
node eval/agent/status/evidence.mjs blind
```

Assign each `status-review-N.local.json` under `.agent-local/trials/` to a separate reviewer. Change only `checks` to four binary digits in rubric order. Run `node eval/agent/status/evidence.mjs replicate` to generate a private replay. Keep all requests, responses, review forms and logs local. The [published ledger](evidence.json) contains only synthetic task IDs, measurements, outcome flags, votes and grades.
