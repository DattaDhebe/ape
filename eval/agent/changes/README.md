# Which test broke after the edit?

[Try the reminder exercise](https://dattadhebe.github.io/ape/reporter/changes.html) · [Frozen protocol](https://github.com/DattaDhebe/ape/blob/18ee097d26cf575552a84699c9f121de690c336e/eval/agent/changes/plan.json) · [Local setup](../../../examples/repair-host.md#find-a-new-failure-after-a-save)

**Keep automatic checks and example sharing optional.** In 144 fresh sessions the agents verified seven repairs with the new setup and none with manual checks alone. The seven all passed their public tests on the first save. Neither agent established a 30% reduction in cost per successful task.

## What changed

Claude Code went from 8 to 12 successes in 36 attempts. Across this mix, estimated cost per success fell from $0.01855 to $0.01314 with discounted reads, down **29.2%**. The decrease was 30.2% in the first repeat and 28.1% in the second. Full input pricing gave a 27.2% decrease overall. Total tokens **rose 8.1%**. Four more deliveries had the verification the user requested.

Codex went from 2 to 5 successes in 36 attempts. One provider error on the sound panel repair left the third call without reliable usage. We counted the attempt as failed and kept both earlier charges. The second repeat and pooled Codex comparisons are inconclusive.

Each pair reads from manual checks to case feedback. Estimated USD per pass uses discounted reads. A dash means no successes or an incomplete charge record. We estimate savings separately by workload. Combined results above describe the chosen task mix.

| Agent | Workload | Passes in repeat 1 | Passes in repeat 2 | Both repeats | Cost per pass |
| --- | --- | --- | --- | --- | --- |
| Codex | Repair | 0 → 2 | 0 → 1 | 0 → 3 of 12 | — → — |
| Codex | Extraction | 0 → 0 | 0 → 0 | 0 → 0 of 8 | — → — |
| Codex | Classification | 1 → 1 | 1 → 1 | 2 → 2 of 8 | $0.00341 → $0.00341 |
| Codex | Writing | 0 → 0 | 0 → 0 | 0 → 0 of 8 | — → — |
| Claude Code | Repair | 0 → 2 | 0 → 2 | 0 → 4 of 12 | — → $0.02486 |
| Claude Code | Extraction | 0 → 0 | 0 → 0 | 0 → 0 of 8 | — → — |
| Claude Code | Classification | 2 → 2 | 2 → 2 | 4 → 4 of 8 | $0.00462 → $0.00462 |
| Claude Code | Writing | 2 → 2 | 2 → 2 | 4 → 4 of 8 | $0.00455 → $0.00455 |

No matched first pass was lost. The only workloads with a defined comparison at both prices showed zero savings. Neither client passed any file-dependent read-only task. Three independent AI reviewers agreed on all four criteria for each of 11 distinct writing responses.

### What happened on repairs?

- Both clients verified fixes on only two distinct projects, the nursery mixture and the bead pattern. Without automatic reports Codex saved three working fixes and Claude Code four. Neither satisfied all verification requirements. With feedback each saved four working fixes. The improvement in delivery largely came from seeing test results at the right time.
- Agents received six failure examples on first saves. **None of those sessions passed the complete task.** On the second Codex nursery run, one previously passing public case broke while another was fixed. The agent received that example, edited twice more and saved working code. It never confirmed the final version. One further first save received only counts because an example fell outside the approved format.
- In the feedback setup two Codex repairs and three Claude Code repairs reached the eight-call limit. This includes both Claude Code attempts on the sound panel. The results cannot establish that an example caused a later edit, a failure or a recovery.

### Usage across all 36 attempts per setup

| Agent | Setup | Metered calls | Fresh input | Cache read | Output | Total tokens | Estimated spend |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Manual | 73 | 17,639 | 385,857 | 8,409 | 411,905 | $0.089861 |
| Codex | Feedback | 76 + 1 unknown | 24,482 | 404,360 | 10,073 | ≥438,915 | ≥$0.105210 |
| Claude Code | Manual | 96 | 85,790 | 151,328 | 11,871 | 248,989 | $0.148407 |
| Claude Code | Feedback | 103 | 85,424 | 170,039 | 13,812 | 269,275 | $0.157676 |

There were no reported cache writes. The Codex feedback row lists known counts only. The malformed tool arguments ended the affected session and broke cache continuity. The remaining sessions resumed on a cold server without rerunning the interrupted task.

## Why compare individual cases?

Suppose a reminder fires after 10 minutes and repeats three times. It should fire after 15 minutes. The first edit fixes the interval but also changes the repeat count to two. Both the original and edited versions pass one test out of two. A [local adapter](../../../profiles/check-changes.mjs) can point out the newly broken case using one example that the project owner has already approved for sharing.

In a [retrospective check](prior.mjs) of 432 repairs from seven earlier studies, 140 first saves failed their first recorded check. In 114 of them the number of passing tests matched the starting fixture. Those totals cannot tell us how often a new case failed. Eight of the 140 sessions eventually delivered a verified repair, so stopping at the first failed edit would have discarded good work.

| Earlier repair attempts | Codex | Claude Code |
| --- | ---: | ---: |
| Attempts including interrupted sessions | 216 | 216 |
| Incomplete usage | 8 | 5 |
| First saves with a recorded check before any further save | 121 | 182 |
| First checks that failed | 52 | 88 |
| Failures with unchanged pass count | 38 | 76 |
| Failures with an actual starting run in that session | 25 | 54 |
| Failure received in time to inform the next edit or final answer | 41 | 63 |
| Verified repairs among first checks that failed | 5 | 3 |
| Share of recorded repair spend after those failed checks | 22.8% | 30.1% |

The last row uses discounted cache prices. It includes calls with late or missing receipts. We exclude unreported usage from both amounts and retain all known charges. The percentages describe when money would be spent at these prices. They cannot predict the amount a new intervention would save. The script's `--details` option keeps study, client, setup and repeat separate.

## How the new comparison works

- **Baseline** uses on-demand tests with the standard client instructions. **Case feedback** retains those instructions and adds up to two automatic checks on repairs. The first full read of the target can include starting counts. An earlier manual run or accepted write suppresses that check. The first accepted save gets fresh counts. Later saves need manual verification.
- A failed first save can include at most one public input and expected result. A newly failing case takes priority. A comparison requires a fresh earlier run of the same approved tests. Without one, the host can report a current failure only. Unrecognized examples get counts only. Both setups retain the full manual test output. The study tests this combination and cannot separate the contribution of each part.
- **Matching** uses the same local Qwen3 4B Instruct model, provider version, model settings, five tools, initial Git tree, project instructions and request in each pair. A scripted check compares opening inputs including the role. Live collection checks normalized openings with the standard role and verifies individual reports against actual tool receipts. Each 18-session block begins cold. Within a block, earlier calls can change cache reuse. The second repeat reverses task order and swaps which setup runs first.
- **Repairs** require a correct saved file, two public and eight hidden checks with input preservation, normal delivery and a passing report seen after the last save. Three of six also require a starting failure seen in time to inform the first edit. **Extraction** requires exact JSON values and types. **Classification** needs the literal label. **Writing** requires all four rubric criteria by majority vote from three blinded AI reviewers. Reviewers may share biases. File-dependent tasks require evidence of the correct source in a model call. On read-only controls the adapter stays inactive.
- **Cost** includes every metered call, even for failed sessions. The illustrative USD rates per million tokens are $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. Full input pricing reprices both kinds of cache tokens at $1. Local setup, amortized over 200 uses, and local test runs have zero provider fees. Hardware, energy and evaluation are excluded. Ollama issued no bill.
- **Decision** uses total estimated spend divided by successes. Zero successes or missing charges make that cost undefined. Each session is a single attempt with up to eight calls including internal corrections. No external retries means first and eventual success are equal. The [goal](../../../GOAL.md) requires at least 30% lower cost per success at both prices for each agent and workload, in each repeat and overall. A lost matched pass or fewer working fixes rules out adoption. Each repair repeat also needs a timely starting failure, receipt of a first-save report and receipt of a case detail.

## Reproduce

Run these from the repository root with Node.js 22 or 24 to verify the earlier records, frozen inputs, original failures, [anonymous results](evidence.json) and website data.

```sh
node eval/agent/changes/prior.mjs
node eval/agent/changes/run.mjs audit
node eval/agent/changes/evidence.mjs verify
node scripts/export-changes.mjs
node --test test/check-changes.test.mjs test/change-study.test.mjs test/prior-change.test.mjs test/change-page.test.mjs test/change-evidence.test.mjs
```

For an independent run use the exact [versions and model digest](plan.json), Git and a clean checkout with no `changes-*` files under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` as needed. Use the isolated study server only on the supplied disposable projects.

```sh
node eval/agent/changes/run.mjs mock
node eval/agent/changes/run.mjs collect
node eval/agent/changes/evidence.mjs blind
```

Collection includes the scripted check and can resume only at the end of a complete pair of blocks. Give one private `changes-review-N.local.json` form to each of three independent reviewers. They fill only `checks` with four digits in rubric order, 1 for pass and 0 for fail. Run `node eval/agent/changes/evidence.mjs replicate` to keep the new results local. Keep raw answers, working directories and review forms private.
