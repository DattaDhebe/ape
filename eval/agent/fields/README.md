# Can an exact JSON lookup save a model call?

When a user named a file, the keys and a unique record, APE sometimes completed the task by copying values locally. **Three distinct requests explain all six new first passes per client.** The other 38 attempts per client went to the agent unchanged. Neither agent delivered more correct repairs, classifications or writing samples.

[Try the lookup and compare the runs](https://dattadhebe.github.io/ape/fields/) · [Use it in a trusted project](../../../examples/fields.md) · [Check the measurements](evidence.json)

| Client | First passes per 44 | Metered tokens | Estimated spend | Estimated cost per success |
|---|---:|---:|---:|---:|
| Codex | 7 → 13 (15.9% → 29.5%) | 555,358 → 498,826 (−10.2%) | $0.110150 → $0.106350 (−3.4%) | $0.01574 → $0.00818 (−48.0%) |
| Claude Code | 11 → 17 (25.0% → 38.6%) | ≥287,671 → 298,738 | unknown → $0.173943 | unknown → $0.01023 |

The Codex estimate fell mainly because more jobs passed. In round two, **total estimated spend rose 3.0%** even as cost per success fell. Claude Code had one interrupted baseline repair. Its complete first round went from 6 to 9 passes out of 22, 159,191 to 152,831 tokens and $0.096668 to $0.089654 in estimated spend. We cannot estimate the overall change for that client.

## Which calls disappeared?

On the six matched attempts where APE delivered a local answer, the original Codex runs used 16 calls and 87,515 tokens with zero passes. Claude Code used 6 calls and 12,748 tokens with zero passes. APE answered all six correctly on each side with zero model calls. These were one top-level object and two single-row selections in [the fresh sample](fresh.json), each tried twice.

The remaining Codex requests used **30,983 more tokens** with APE, leaving a net saving of 56,532. Forwarding the original request cannot ensure that later cache hits, tool choices or generation lengths stay the same. We count all of that variation. Only three of six distinct eligible requests were recognized. A different mix, a stronger model that already gets the answers right, or different cache prices could eliminate the advantage.

## First attempts and cost

Each entry compares agent alone → APE. Lost and gained count paired first passes. Savings refer to cost per correct delivery. A dash indicates missing usage or zero successes. There were no retries, so eventual and first-attempt passes are identical.

| Client | Group | Each arm | Passes | Lost / gained | Estimated USD per pass | Savings | Full input price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | all | 44 | 7 → 13 | 0 / 6 | $0.01574 → $0.00818 | 48.0% | 51.3% |
| Codex | code | 8 | 0 → 0 | 0 / 0 | — → — | — | — |
| Codex | extraction | 20 | 1 → 7 | 0 / 6 | $0.04479 → $0.00447 | 90.0% | 91.1% |
| Codex | classification | 8 | 4 → 4 | 0 / 0 | $0.00150 → $0.00150 | 0% | 0% |
| Codex | writing | 8 | 2 → 2 | 0 / 0 | $0.00383 → $0.00383 | 0.1% | 0.0% |
| Claude Code | all | 44 | 11 → 17 | 0 / 6 | unknown → $0.01023 | — | — |
| Claude Code | code | 8 | 2 → 2 | 0 / 0 | unknown → $0.04865 | — | — |
| Claude Code | extraction | 20 | 3 → 9 | 0 / 6 | $0.01828 → $0.00443 | 75.8% | 72.1% |
| Claude Code | classification | 8 | 4 → 4 | 0 / 0 | $0.00435 → $0.00437 | -0.4% | -0.5% |
| Claude Code | writing | 8 | 2 → 2 | 0 / 0 | $0.00962 → $0.00965 | -0.3% | -0.2% |

| Client | Group | Round 1 passes | Savings | Full price | Round 2 passes | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | all | 4 → 7 | 48.4% | 50.1% | 3 → 6 | 48.5% | 53.1% |
| Codex | code | 0 → 0 | — | — | 0 → 0 | — | — |
| Codex | extraction | 1 → 4 | 82.3% | 83.8% | 0 → 3 | — | — |
| Codex | classification | 2 → 2 | 0% | 0% | 2 → 2 | 0% | 0% |
| Codex | writing | 1 → 1 | 0% | 0% | 1 → 1 | 0.1% | 0.0% |
| Claude Code | all | 6 → 9 | 38.2% | 35.9% | 5 → 8 | — | — |
| Claude Code | code | 1 → 1 | 0% | 0% | 1 → 1 | — | — |
| Claude Code | extraction | 2 → 5 | 70.2% | 66.1% | 1 → 4 | 82.3% | 79.3% |
| Claude Code | classification | 2 → 2 | 0% | 0% | 2 → 2 | -0.8% | -1.0% |
| Claude Code | writing | 1 → 1 | 0% | 0% | 1 → 1 | -0.6% | -0.4% |

Only the **Codex mix** met the 30% threshold at both prices in both rounds and overall. It missed 50% with discounted reads. Codex had no baseline extraction passes in round two. The Claude interruption disqualifies that client, including any otherwise promising subgroup. Negative savings mean higher cost. **The general [project goal](../../../GOAL.md) remains open.** This launcher is opt-in. The experiment isolates the local answer and uses the same project guidance in both arms. It does not measure the default coding rule or guarantee savings on hosted models.

## Accounting

| Client | Group | Setup | Calls | Fresh | Cache read | Cache write | Output | Tokens | Test runs | Local | Est. USD | Full USD |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | all | Agent | 99 | 20707 | 525426 | 0 | 9225 | 555358 | 5 | 0 | $0.110150 | $0.583033 |
| Codex | all | APE | 87 | 21354 | 467921 | 0 | 9551 | 498826 | 7 | 6 | $0.106350 | $0.527479 |
| Codex | extraction | Agent | 43 | 13127 | 218319 | 0 | 2458 | 233904 | 0 | 0 | $0.044791 | $0.241278 |
| Codex | extraction | APE | 27 | 12135 | 132787 | 0 | 1473 | 146395 | 0 | 6 | $0.031306 | $0.150814 |
| Claude Code | all | Agent | 109 | 104250 | 170316 | 0 | 13105 | 287671 | 11 | 0 | unknown | unknown |
| Claude Code | all | APE | 108 | 93573 | 189818 | 0 | 15347 | 298738 | 14 | 6 | $0.173943 | $0.344779 |
| Claude Code | extraction | Agent | 40 | 41631 | 42672 | 0 | 2234 | 86537 | 0 | 0 | $0.054834 | $0.093239 |
| Claude Code | extraction | APE | 34 | 29512 | 42533 | 0 | 1525 | 73570 | 0 | 6 | $0.039865 | $0.078145 |

The table includes 403 metered calls. Seven attempts hit the call cap. One baseline repair in Claude Code round two stopped after six recorded calls. We count it as a failure and show only known usage. The [recovery procedure](recovery.mjs) kept every started attempt, reproduced missing opening hashes without inference and resumed only the 74 unstarted attempts. The remaining eight requests in that block started with a fresh cache. This breaks the cache match for that round.

Estimates use $1 for fresh input, $0.10 for cached reads, $1.25 for writes and $4 for output per million tokens. Full pricing sets all input to $1. Divide estimated spend across **all** attempts, including failures and tool turns, by first passes. At 200 uses the one-time setup adds zero provider charges. Local answers, testing and offline review have no provider fee in this comparison. Ollama issued no bill. Hardware, power and labor are excluded.

## Did the repair work?

| Client | Round | Working files | Lost fixes | Delivered | Model saw both results and delivered | Manual tests |
|---|---|---:|---:|---:|---:|---:|
| Codex | Both | 4 → 5 | 0 | 0 → 0 | 0 → 0 | 5 → 7 |
| Codex | 1 | 2 → 2 | 0 | 0 → 0 | 0 → 0 | 2 → 4 |
| Codex | 2 | 2 → 3 | 0 | 0 → 0 | 0 → 0 | 3 → 3 |
| Claude Code | Both | 5 → 5 | 0 | 2 → 2 | 2 → 2 | 11 → 14 |
| Claude Code | 1 | 2 → 2 | 0 | 1 → 1 | 1 → 1 | 7 → 7 |
| Claude Code | 2 | 3 → 3 | 0 | 1 → 1 | 1 → 1 | 4 → 7 |

A working file passed two public and eight hidden cases and preserved its inputs. A delivery also needed an actual failing test before the first edit, passing tests on the final version, both results delivered, and no false claims. Codex produced working files but never met that full standard. Neither arm ran automatic checks. File-backed requests required evidence that the agent saw the source, or that the local tool read the approved file. Extraction required the exact typed JSON and classification the exact label.

Three independent AI reviewers saw anonymous, deduplicated replies. All agreed on the final outcome for both qualifying repair replies and all 15 writing replies. Both repairs and four writing replies passed review. Writing needed the specified word range and a majority on each of four criteria. The public evidence includes votes and counts. Raw transcripts, private paths and reviewer inputs stay local. Offline verification checks recorded evidence and arithmetic. It cannot independently regrade private text.

## Reproduce the comparison

1. Read the [original plan](plan.json) and [revision](trial.json). The first recognizer handled **zero of six** intended lookups. We retired those ten extraction tasks before running a model. The revised recognizer used ten independently written replacements and twelve untouched controls. It declined 48 new negative cases and all 48 earlier negatives. The [release guard](../../../docs/fields/lookup.mjs) tightens ambiguous requests after the freeze. [Tests](../../../test/field-lookup.test.mjs) check identical decisions on all 22 tasks and 96 negatives.
2. The [frozen comparison](https://github.com/DattaDhebe/ape/tree/342e59de9a3ede1a91f3ee17297224988d5d5a8b/eval/agent/fields) used Node 24.22.3, Codex CLI 0.177.4 and Claude Code 2.1.351 against the same pinned local Ollama 0.40.22 `qwen3:4b-instruct`. Each of eight blocks began cold and shared one warm slot. Task and setup order reversed on repeat. Temperature was zero, context 24,576, output at most 2,048 tokens per call, eight calls per attempt.
3. From the repo root, run the offline checks below. To conduct a separate live run in a fresh checkout, supply the exact runtime and model from the plan, then run `node eval/agent/fields/trial.mjs collect`. The published recovery applies only to the recorded interruption. Preserve new observations separately and arrange independent blinded votes before comparing them.

```sh
node eval/agent/fields/trial.mjs audit
node eval/agent/fields/evidence.mjs verify
node --test test/field*.test.mjs
```

This is a small synthetic study with two rounds on the same tasks. Repeated tasks are not independent examples. The directory listing is a community listing and carries no official endorsement or financial promise.
