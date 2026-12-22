# Test counts on first read and after each save

**Automatic checks stay off in project setup.** Across 144 local sessions, Codex saved fewer working repairs and its estimated cost per correct repair rose 92.7% with automatic feedback. Claude Code completed 5 of 12 repairs in either setup. Its estimated cost per correct repair fell 22.8% with discounted cache reads, but the gain in the first repeat reversed in the second. Neither agent met the [30% cost and accuracy goal](../../../GOAL.md).

[Explore results and test prices](https://dattadhebe.github.io/ape/reporter/?study=readback#tasks) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/566e3a2e9c482396f87fe7839dfba0659d32e8bd/eval/agent/readback/plan.json) · [Anonymous observations](evidence.json) · [Try the in-memory practice server](../../../examples/repair-host.md)

## What changed

The [previous study](../volume/README.md) found that working repairs often missed a requested check. We tested one change on 18 new projects. The user request, project rule, five tool definitions, client role, permissions, model and manual test format stayed the same. Neither setup installed the separate APE coding guide.

- **On demand** ran the full Node.js spec report whenever the agent requested tests.
- **Automatic** kept that behavior and added [a local helper](../../../profiles/repair-checks.mjs) to the tool host. On the first successful read of the single editable source file it ran the approved suite and appended counts and status to the read result. A previous manual run or save suppressed that initial check. Every successful save received a fresh check. The host made no model calls.

All 72 paired opening inputs matched after excluding client metadata and session identifiers. All 96 non-code sessions ran in read-only projects without an authorized target. They received no automatic checks. Differences there cannot establish an effect of the helper. These results cover the host policy in isolated projects. The separate [MCP adapter](../../../profiles/repair-feedback.mjs) and practice exercise have scripted integration tests only.

## First attempts and cost per success

Arrows go from On demand to Automatic. Each fresh session allowed up to eight model calls, including corrections. There were no external retries, so eventual successes equalled first-attempt successes. The cost of every attempt, including failures, enters the numerator. A setup with zero successes failed and has undefined cost per success. Negative savings mean higher cost.

| Client | Task | First passes | Model calls | Estimated USD per pass | Savings | Full input | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 3 → 2 of 12 | 54 → 73 | $0.029093 → $0.056050 | −92.7% | −105.1% | Missed |
| Codex | Extraction | 0 → 2 of 8 | 12 → 12 | Undefined → $0.006280 | Undefined | Undefined | Inconclusive |
| Codex | Classification | 0 → 0 of 8 | 14 → 14 | Undefined → Undefined | Undefined | Undefined | Inconclusive |
| Codex | Writing | 4 → 4 of 8 | 14 → 14 | $0.004905 → $0.004905 | 0.0% | 0.0% | Missed |
| Claude Code | Repair | 5 → 5 of 12 | 84 → 80 | $0.024325 → $0.018789 | 22.8% | 19.1% | Inconclusive |
| Claude Code | Extraction | 0 → 0 of 8 | 14 → 14 | Undefined → Undefined | Undefined | Undefined | Inconclusive |
| Claude Code | Classification | 2 → 2 of 8 | 14 → 14 | $0.011498 → $0.011498 | 0.0% | 0.0% | Missed |
| Claude Code | Writing | 4 → 4 of 8 | 14 → 14 | $0.005950 → $0.005950 | 0.0% | 0.0% | Missed |

The first savings column discounts cache reads. Full input charges every input token at the fresh rate. The exact same calls are priced both ways. The [interactive table](https://dattadhebe.github.io/ape/reporter/?study=readback#tasks) can also charge for each model call and test request.

**Claude Code was sensitive to test prices.** It made four fewer model calls on repairs but requested 23 more test runs. With discounted cache reads its saving fell from 22.8% at zero test fees to 3.4% at $0.001 per request. At $0.005 the cost per correct repair rose 42.3%. The fee applies to both setups once per test request, including automatic runs. All recorded check requests ran the suite. A suite of 57 tests counts once.

## When verification helped and where repairs failed

A repair needed a normal finish, a saved function that passed two public and eight hidden tests with input preservation, and a passing report after the final save. Three of six projects in each repeat also required seeing a failure **before editing**. We required that result in the input to the call proposing the first successful write or earlier. A test requested in the same response as the edit could not satisfy this requirement.

| Client and setup | Code passed ten tests | Missed early check¹ | Missed only final check¹ | Complete | Hit call limit | Test requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex on demand | 8 | 4 | 1 | 3 | 1 | 8 |
| Codex automatic | 2 | 0 | 0 | 2 | 6 | 31 |
| Claude Code on demand | 5 | 0 | 0 | 5 | 3 | 17 |
| Claude Code automatic | 5 | 0 | 0 | 5 | 7 | 40 |

¹ Count only finished sessions with working code. If both checks were missing, count the early one. In this study all saves passing ten tests at the end of a session also finished normally.

- Codex gained both attempts on the cinema repair but lost all three previously passing repairs. The six tasks requiring early validation went from 0 to 2 completions. Those asking only for final validation went from 3 to 0.
- Claude Code gained the cafe repair in repeat one and lost the mosaic repair in repeat two. Among tasks requiring both checks it fell from 3 to 2 passes. Final-only tasks rose from 2 to 3.
- Without credit for automatic checks, none of the seven successful automatic repairs would qualify. This secondary calculation holds the sessions fixed. It cannot predict how the agents would act without the helper.

### Repeated saves

| Client and setup | Sessions with multiple saves | Of those, completed correctly | Hit call limit | Calls in those sessions |
| --- | ---: | ---: | ---: | ---: |
| Codex on demand | 2 | 0 | 1 | 15 |
| Codex automatic | 4 | 0 | 3 | 31 |
| Claude Code on demand | 6 | 1 | 3 | 48 |
| Claude Code automatic | 7 | 0 | 7 | 56 |

This descriptive check counts two or more accepted writes to the target. The 11 automatic sessions used 87 model calls and completed no repairs. The projects may have been harder to begin with. The successful multi-save repair on demand also shows why a fixed stop after one edit could discard working solutions.

### When could a recovery reminder help?

**No agent received a reminder in this study.** We replayed all 24 automatic repair histories through the [optional adapter](../../../profiles/repair-feedback.mjs). The detector and the [independent timing calculation](opportunity.mjs) agreed on which save would trigger a reminder. We kept the original actions, token counts, outcomes and grades fixed.

We compared two possible times to intervene. **No gain** marks the first save where tests still failed and the number passing stayed flat or fell compared with the previous check of that same suite. A manual check can supply that comparison. **Two failed saves** waits for checks to fail on two consecutive saves.

| Client | Timing | Affected | Unconfirmed results¹ | Later model calls | Later tests | Share of spend, discounted / full |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | No gain | 5/12 | 2 | 24/73 | 11 | 35.1% / 35.6% |
| Codex | Two failed saves | 4/12 | 2 | 10/73 | 7 | 18.2% / 16.6% |
| Claude Code | No gain | 7/12 | 5 | 28/80 | 16 | 32.4% / 41.0% |
| Claude Code | Two failed saves | 7/12 | 7 | 9/80 | 9 | 13.3% / 15.1% |

¹ The host ran the test but the original study could not verify receipt of the triggering result. Repeated counts can refer to different failures.

The denominator is spending on **all automatic repairs for that client**. We counted only calls and test runs after the model response that proposed the edit. Both timings can cover the same session. None of the affected repairs finished correctly or passed all ten tests. The shares show how much later work occurred. They cannot tell us how an agent would respond or what a reminder would save.

The [dashboard](https://dattadhebe.github.io/ape/reporter/?study=readback#tasks) shows each repeat and recalculates these shares at your prices. The [practice server](../../../examples/repair-host.md#try-a-recovery-reminder) can try the earlier reminder once. It never stops a retry. A [follow-up with 18 new projects](../recovery/README.md) measured the full setup with one reminder. Its effect in isolation remains inconclusive.

### Test delivery

| Client | Automatic checks on read / save | Received on read / save | Extra initial runs on final-only tasks | Sessions with a manual recheck after automatic save |
| --- | --- | --- | ---: | ---: |
| Codex | 10 / 18 | 10 / 11 | 4 | 0 |
| Claude Code | 10 / 28 | 10 / 9 | 6 | 0 |

A [receipt](receipt.mjs) requires a native tool call and result sharing an ID in a metered model request, plus the corresponding tool type and complete normalized response digest from the host. These identifiers remain private. Multiple saves can yield identical counts even when the underlying bugs differ. All copies must be accounted for, using the latest first receipt. Seven Codex and 19 Claude Code automatic save results received no credit. All shared their counts with another save in the same session. We cannot tell which individual copies the model saw.

One on-demand Claude Code check reached the model too late for early credit. The [frozen scorer](report.mjs) therefore reports 16 timing-eligible receipts on repairs. The [dashboard breakdown](breakdown.mjs) counts all 17 receipts and labels the late one separately. This changes neither grades nor charges.

## Variation between repeats

Each repeat contained six repairs and four projects per other workload per setup. The first percentage uses discounted reads and the second uses full input prices. Two repeats of the same projects give limited evidence about unseen tasks.

| Client | Task | Passes 1 | Savings 1 | Passes 2 | Savings 2 |
| --- | --- | --- | --- | --- | --- |
| Codex | Repair | 1 → 1 | −35.5% / −47.8% | 2 → 1 | −142.6% / −153.6% |
| Codex | Extraction | 0 → 1 | Undefined / Undefined | 0 → 1 | Undefined / Undefined |
| Codex | Classification | 0 → 0 | Undefined / Undefined | 0 → 0 | Undefined / Undefined |
| Codex | Writing | 2 → 2 | 0.0% / 0.0% | 2 → 2 | 0.0% / 0.0% |
| Claude Code | Repair | 2 → 3 | 49.1% / 47.2% | 3 → 2 | −17.1% / −23.8% |
| Claude Code | Extraction | 0 → 0 | Undefined / Undefined | 0 → 0 | Undefined / Undefined |
| Claude Code | Classification | 1 → 1 | 0.0% / 0.0% | 1 → 1 | 0.0% / 0.0% |
| Claude Code | Writing | 2 → 2 | 0.0% / 0.0% | 2 → 2 | 0.0% / 0.0% |

## All attempts and pricing

| Client and setup | Passes | Calls | Fresh input | Cache reads | Output | Total tokens | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex on demand | 7/36 | 94 | 35,011 | 512,261 | 11,465 | 558,737 | 0.1320971 |
| Codex automatic | 8/36 | 113 | 34,456 | 632,735 | 14,830 | 682,021 | 0.1570495 |
| Claude Code on demand | 11/36 | 126 | 109,127 | 246,741 | 14,633 | 370,501 | 0.1923331 |
| Claude Code automatic | 11/36 | 122 | 96,075 | 211,868 | 11,848 | 319,791 | 0.1646538 |

Across this task mix, Codex used 22.1% more tokens. Estimated cost per success rose 4.0% with discounted reads and 7.2% at full price. Claude Code used 13.7% fewer tokens. Its cost per success fell 14.4% and 14.3%, respectively. The gains on two read-only Codex extractions cannot offset the repair regression for the purpose of the release decision.

- **Setup.** Codex CLI 0.177.4 and Claude Code 2.1.351 ran local Qwen3 4B Instruct with Ollama 0.40.22, Node 24.22.3, temperature zero, a 24,576-token context and up to 2,048 output tokens per call. Each session used a disposable Git project and fresh client home. Each 18-session block used a cold start with one warm model slot thereafter. Repeat two reversed project and setup order. Eight scripted preflight sessions verified the expected tool responses before inference.
- **Tasks.** The [repairs](repairs.json) used 6 or 55 companion tests plus two public cases. The [other projects](tasks.json) each required exact typed JSON, an exact label, or a four-part writing rubric. Each workload had one self-contained control and three projects requiring a test receipt. Three independent blinded AI reviewers agreed on every item for all nine distinct writing replies. Each rubric item required a majority. Human preference remains unmeasured.
- **Cost.** All 455 model calls had metered usage. The local provider issued no bill. Illustrative USD rates per million were $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. There were no cache writes or additional tool charges. Setup cost zero provider dollars once over 200 expected uses. The estimates exclude hardware, energy, elapsed time and offline grading.
- **Decision.** Savings are one minus the ratio of Automatic to On demand cost per pass. The frozen plan requires at least 30% savings with 50% as a stretch goal, no matched pass losses, no subgroup or working-code declines and the required metered receipts. It applies these checks to pooled results and each repeat at both prices. A zero-success comparison or inconsistent decision is inconclusive.

## Reproduce

Verify the published results in a trusted checkout with Node.js 22 or 24.

```sh
node eval/agent/readback/run.mjs audit
node eval/agent/readback/evidence.mjs verify
node eval/agent/readback/breakdown.mjs
node eval/agent/readback/opportunity.mjs
node scripts/export-readback.mjs
node --test "test/readback-*.test.mjs" "test/recovery*.test.mjs" test/repair-checks.test.mjs test/repair-feedback.test.mjs test/repair-practice.test.mjs
```

For a new run use the [pinned versions and model digest](plan.json), Git, the supplied synthetic fixtures and an empty local study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Resume only after a full pair of blocks. The fixture server is for these isolated test projects only.

```sh
node eval/agent/readback/run.mjs mock
node eval/agent/readback/run.mjs collect
node eval/agent/readback/evidence.mjs blind
```

Give each independent reviewer one `readback-review-N.local.json` form. Fill only the four binary digits in each `checks` field in rubric order. Then run `node eval/agent/readback/evidence.mjs replicate` to store the new results privately. The original observations and forms reproduced the public ledger with `node eval/agent/readback/evidence.mjs replay`. Keep private prompts, replies and logs local. Only synthetic fixtures, anonymous measurements, timing flags, votes and grades are public.
