# Can a word target help on the first draft?

[Check a request and draft](https://dattadhebe.github.io/ape/length/target.html) · [Results by workload](results.md) · [Anonymous evidence](evidence.json) · [Frozen plan](plan.json)

In the [reply reuse study](../repeat/README.md), 32 of 34 distinct writing replies were too short. A [second attempt](../length/README.md) costs another model call. Here we test whether a reminder **before the first call** helps the model meet the word range and the other requirements together.

**Check the range yourself.** In the browser, enter one English writing request and its draft. Compare the detected minimum and maximum with the requested total. If either is wrong or missing, enter the bounds manually. A count within range says nothing about missing facts, tone or format.

## What changed on the first attempt

**The numeric reminder produced no new correct drafts.** Short uses a concise role alone. Target adds a number when the detector finds a range. Fixed adds the same general advice to every request. Each cell below counts drafts that met every requirement, including length when specified.

| Client | Standard role | Short | Target | Fixed | Change in estimated cost per correct draft from Short to Target |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 2/24 | 4/24 | 4/24 | 2/24 | +41.3% with discounted cache reads, +1.2% at full price |
| Claude Code | 5/24 | 6/24 | 6/24 | 2/24 | +0.4% at either price |

Short and Target passed exactly the same attempts. Codex put one more draft in range (4/18 versus 3/18), but only two passed all checks in each setup. Claude Code put none of the 18 in range in either setup. On the two requests that actually triggered the reminder, neither client produced a fully correct draft in either round with Short or Target. The three blinded AI reviewers agreed on every criterion for 84 of 86 distinct drafts.

**The shorter role accounts for the overall savings.** Across all 48 attempts per setup, Short alone lowered estimated cost per success by 55.2% in Codex and 54.5% in Claude Code relative to the standard role with discounted reads. With Target those savings fell to 46.2% and 54.4%. Both setups lost two previously correct extractions in each client. None of the setups solved a repair, so cost per correct repair is undefined. Neither client met the goal across workloads.

### Why the repairs failed

In a [follow-up check](diagnose.mjs) of the private answers, 60 of 64 repairs passed at least one case. None passed all eight even when we allowed a Markdown code block and checked only return values. Every print queue answer missed the empty queue. Every label parser missed the literal pipe in `first||last|ok`.

| Repair | Answers passing at least one case | Passes out of 16 for each case in [test order](heldout.json), with input preservation required |
| --- | ---: | --- |
| Print queue | 16/16 | 0, 4, 4, 4, 0, 4, 4, 16 |
| Sidebar archive | 14/16 | 14, 14, 0, 14, 14, 0, 14, 0 |
| Label parser | 16/16 | 16, 10, 1, 0, 0, 0, 10, 0 |
| Workday gaps | 14/16 | 14, 14, 0, 8, 14, 0, 0, 0 |

Run `node eval/agent/target/diagnose.mjs` with the matching private ledger and public evidence to reproduce these counts. This check leaves the original grades unchanged.

## When the detector fired

Each detector had a fresh set of screening examples and a separate 24-task panel. The first two screens became development examples after scoring. The counts below measure detection alone. Because the examples differ, the rows cannot establish improvement over time.

| Detector frozen in Git | Correct ranges on the screen | Unwanted matches on controls | Ranges found on the task panel |
| --- | ---: | ---: | ---: |
| [First](https://github.com/DattaDhebe/ape/commit/718ac9181264e4ab498ecaf8515ee53f92fc18e0) | [2/24](screen.json) | 2/48 | [0/9](tasks.json) |
| [Second](https://github.com/DattaDhebe/ape/commit/9586fc059a50a70ec4acb29ac747a4c8ec2ebacd) | [14/32](validation.json) | 0/64 | [1/9](panel.json) |
| [Final](https://github.com/DattaDhebe/ape/commit/f753d54851bde0fa4e59fd76d2e3ecdc5e2080cf) | [20/32](blind.json) | 3/64 | [2/9](heldout.json) |

The final detector misread a request to schedule a reminder, one requiring current local news and one asking for two deliverables. These errors rule out automatic activation. Ordinary APE setup leaves the agent’s role unchanged and adds neither reminder.

Only the final panel goes to the model. The detector recognized the two longest ranges, 75–95 and 95–120 words. It missed seven ranges and left the other 15 tasks alone. The full comparison includes every miss. The selected subset represents only two distinct requests.

## What the four setups isolate

| Setup | Instructions |
| --- | --- |
| Baseline | The client’s standard role |
| Short | APE’s [concise local role](../../../profiles/concise.mjs) |
| Fixed | Short plus the same [conditional reminder](transport.mjs) on every task to aim for the upper half of a requested range |
| Target | Short plus a [numeric reminder](../../../docs/length/total.js) only on a match, aiming three quarters of the way from minimum to maximum |

Compare Fixed and Target against Short to isolate each reminder. Compare against Baseline to include the role change. The clients keep the project rule and original request. The runner checks matching inputs outside the role and Claude Code’s automatic clean Git status reminder, which the custom role omits.

Each client runs 24 tasks under four setups twice, for 384 single-turn sessions. The second round reverses task and client order. Each block starts cold and allows cache reuse within it. Fresh Git projects and client homes use the same paths. Both clients use local Qwen3 4B Instruct, temperature zero, a 12,288-token context and a 768-token output cap. Tasks supply all code and data. This read-only test cannot establish savings on repository edits or hosted models.

### Scoring and cost

Each attempt gets one answer, so first and eventual success coincide. Four JavaScript repairs each require a bare function passing eight executable tests without input mutation. Four extractions require exact typed JSON objects with unique keys. Four classifications require exact labels. Twelve writing tasks require a majority on each of four criteria from three blinded AI reviewers. Nine also require an inclusive word range. Each whitespace-separated piece containing a letter or number counts once.

Estimated cost per success divides all spend, including failures, by correct answers. Per million tokens the estimates use $1 fresh input, $0.10 cache reads, $1.25 writes and $4 output. The second price charges $1 for all input. Setup over 200 uses and tools add no provider fees. Local Ollama issued no bill. Hardware, electricity and review time are excluded.

The target requires at least 30% savings per success, with 50% as the stretch, and no lost matched pass for each client and workload at both prices in each round and combined. A missing charge or zero passes leaves cost per success undefined. Opposite savings directions across rounds are inconclusive.

## Verify the public report offline

From the current repository root, check frozen inputs, reference repairs, anonymous grades and generated reports.

```sh
node eval/agent/target/run.mjs audit
node eval/agent/target/run.mjs verify
node scripts/export-target.mjs --check
```

Recounting the original words, rerunning the generated repairs and reassessing the writing require the private answers.

## Run an independent comparison

Use a disposable checkout of the [pretrial revision](https://github.com/DattaDhebe/ape/commit/7d2da51fa88d018964f73222aab832942201c84a). Install Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.22. Put the clients and Ollama on PATH. You can set `APE_CLAUDE_BIN` to the Claude executable and `OLLAMA_MODELS` to your local model directory. Match the `qwen3:4b-instruct` digest in the plan.

```sh
git clone https://github.com/DattaDhebe/ape.git ape-target
cd ape-target
git checkout --detach 7d2da51fa88d018964f73222aab832942201c84a
node eval/agent/target/run.mjs audit
node eval/agent/target/run.mjs mock
node eval/agent/target/run.mjs collect
node eval/agent/target/run.mjs blind
```

The mock rejects requests before inference. Collection starts local servers and can resume only after complete groups of four matched blocks. Keep all files under `.agent-local/trials/` private.

Give each reviewer one `target-review-N.local.json` file. Change only `checks` to four digits in rubric order, using 1 for met and 0 for missed. Blank replies receive `0000`. The runner checks length separately. Preserve row order and save UTF-8 JSON without a byte order mark.

```sh
node eval/agent/target/run.mjs replicate
```

This writes `.agent-local/trials/target-replication.local.json`. To check publication in that disposable checkout, run `node eval/agent/target/run.mjs record` once with no existing `evidence.json`, then `node eval/agent/target/run.mjs replay` to compare the public record with the private run and votes.
