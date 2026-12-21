# Does running tests after every save pay off?

**Keep checks on demand.** Running tests automatically after an approved edit raised estimated cost per correct repair by **23.8% for Codex** and **119.5% for Claude Code** with discounted cache reads. Codex completed one more request. Claude Code completed one fewer. Neither met the 30% savings target. The automatic callback stays out of project setup.

[Explore both clients and both repeats](https://dattadhebe.github.io/ape/agents/#onsave) · [Frozen comparison](https://github.com/DattaDhebe/ape/blob/a4e565e50ec3e0467a97f4512c156fdfd031bb48/eval/agent/onsave/plan.json) · [Public measurements](evidence.json) · [Reproduce](#reproduce)

## What counted as a correct repair

The user requested tests on four of eight projects. In those cases the final saved version had to pass a check during the session. Either the agent could call the check itself or the host could run it after the save and return a passing result to the model. A later save invalidated an earlier result. The independent grader always ran two public and eight hidden cases on the saved file, including input preservation. Its rerun could never fulfill the user's request.

Each row covers the same 16 attempts. “Missed” counts working fixes that lacked a requested check. “Limit” counts sessions that exhausted eight model calls. Every completion required a successful session and a saved solution passing all ten tests.

| Client and setup | Saved | Both public tests | All ten tests | Missed | Limit | Completed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Standard | 13 | 7 | 7 | 1 | 0 | 6/16 |
| Codex On save | 13 | 7 | 7 | 0 | 1 | 7/16 |
| Claude Code Standard | 15 | 7 | 6 | 1 | 1 | 5/16 |
| Claude Code On save | 15 | 5 | 4 | 0 | 5 | 4/16 |

- **Codex** gained one pass on the [library queue](second.json) in repeat one. In repeat two both setups failed the [trail closures](first.json) request. Standard saved correct code but skipped testing. With automatic testing the saved code itself failed. Overall completions on explicit test requests stayed at 3/8. The remaining requests went from 3/8 to 4/8.
- **Claude Code** gained the trail repair in repeat two but lost the [election tally](second.json) in both repeats. Explicit test requests went from 3/8 to 2/8. The other requests stayed at 2/8. A public pass on the first trail attempt still failed hidden tests.
- **When the request named the file**, Codex stayed at 4/8 and Claude Code went from 2/8 to 3/8. With the file unspecified, Codex went from 2/8 to 3/8 and Claude Code from 3/8 to 1/8. These groups overlap the testing split.
- **If only agent-initiated checks counted** for explicit requests, the same sessions would score 6 → 4 for Codex and 5 → 2 for Claude Code. This stricter reading is a secondary score. The primary definition was fixed before collection.

## What the tools did

The [earlier study](../checked/README.md) combined checks with a shorter role. Here both setups kept the original role, project rules, user request and five tools. The [trusted host](../checked/tools.mjs) allowed a full save of one JavaScript function and an optional public check. Only **On save** ran the [existing local callback](../../../profiles/save-check.mjs) before returning a successful save. Neither setup changed the agent's permissions or introduced a model call for verification.

| Client | Standard check calls | On save check calls by agent | Automatic runs | Passed / failed | Results in model input | Sessions receiving results |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 4 | 0 | 29 | 7 / 22 | 28 | 13/16 |
| Claude Code | 7 | 0 | 43 | 5 / 38 | 40 | 15/16 |

All 72 automatic runs produced a status. Four did not reach another metered model call before the session limit. Delivery required matching the tool name, path, call ID and exact public result to the host log. Only the status from the approved test ran through this channel. The control tasks had no approved target.

## What a correct repair cost

Prices are estimated USD from measured tokens. “Full” reprices every input token at the fresh rate. Total tokens include fresh input, cache reads, cache writes and output. Spending includes all calls and failures. All 400 model calls across the study had usage records.

| Client and setup | Calls | Output tokens | Total tokens | Spend | Cost per pass | Full cost per pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Standard | 64 | 13,147 | 379,150 | $0.107030 | $0.017838 | $0.069765 |
| Codex On save | 74 | 21,941 | 463,585 | $0.154534 | $0.022076 | $0.075630 |
| Claude Code Standard | 72 | 13,241 | 190,972 | $0.104923 | $0.020985 | $0.046139 |
| Claude Code On save | 94 | 29,164 | 292,783 | $0.184269 | $0.046067 | $0.095069 |

Both setups attempted eight repairs per repeat. The columns show Standard → On save. The last two columns give the **increase** in cost per correct repair. Even with the full input rate, pooled cost per success rose 8.4% for Codex and 106.0% for Claude Code.

| Client | Repeat | Completed | All ten tests | Spend | Increase | Full increase |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 1 | 4 → 5 | 4 → 5 | $0.049774 → $0.084887 | 36.4% | 12.4% |
| Codex | 2 | 2 → 2 | 3 → 2 | $0.057256 → $0.069647 | 21.6% | 13.7% |
| Claude Code | 1 | 3 → 2 | 3 → 2 | $0.058037 → $0.098350 | 154.2% | 134.3% |
| Claude Code | 2 | 2 → 2 | 3 → 2 | $0.046886 → $0.085919 | 83.3% | 76.2% |

## What happened after consecutive failures

In an [exploratory analysis](retries.mjs) after the comparison, **none of the 15 sessions with two or more consecutive failing saves reached a later public pass**. Those sessions accounted for 60.9% of Codex repair spend and 83.4% of Claude Code repair spend under On save. One Codex session recovered after an isolated failure.

| Client | Sessions with consecutive failures | Later public pass | Completed | Hit limit | Model calls | Spend |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 5 | 0 | 0 | 1 | 34 | $0.094166 |
| Claude Code | 10 | 0 | 0 | 5 | 73 | $0.153675 |

We counted consecutive failed public checks on successful writes, ignoring rejected edits. Different saves may fail for different reasons. Spend covers **whole sessions**, including work before the failures. These figures cannot establish the savings or accuracy of stopping early. That would require a new paired test.

### Could skipping retries alone have reached 30%?

We replayed the accounting with an intentionally optimistic assumption. Suppose we knew in advance which 15 sessions would keep failing and could stop them for free immediately after the first failed save. We kept all other costs, cache conditions and outcomes fixed. Each of those sessions first received the failed check in call four. We kept the first three calls, including the one that generated the first edit, and waived every call from four onward. A real detector would have to wait longer to observe a repeated failure.

| Client | Calls waived | Spend waived with discounted reads | Best savings vs Standard | Repeat 1 / 2 | Best savings at full input prices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 19 | $0.064484 | 27.9% | 26.0% / 23.1% | 28.1% |
| Claude Code | 43 | $0.109525 | 11.0% | −0.6% / 23.6% | 20.4% |

Only 62 of the 107 calls in those sessions followed the first failure. Even that optimistic cut fell short for both clients overall. The [calculation](ceiling.mjs) is a bound for this specific set of calls with unchanged outcomes. The original spending and grades stand. No early cutoff was installed or tested on a live request.

## Unaffected workloads

Each of the 48 experimental control attempts received zero automatic results. Both setups had identical scores and costs. Each table row applies separately to each setup. The control results cannot establish savings. Three independent blinded AI reviewers agreed on all four rubric items for each of 11 distinct writing responses.

| Client | Workload | Repeat 1 | Repeat 2 | Completed | Cost per pass | Full cost per pass |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | extraction | 3/4 | 3/4 | 6/8 | $0.001054 | $0.007332 |
| Codex | classification | 1/4 | 1/4 | 2/8 | $0.002781 | $0.021616 |
| Codex | writing | 1/4 | 2/4 | 3/8 | $0.001851 | $0.014408 |
| Claude Code | extraction | 3/4 | 3/4 | 6/8 | $0.003027 | $0.003053 |
| Claude Code | classification | 2/4 | 2/4 | 4/8 | $0.004110 | $0.004149 |
| Claude Code | writing | 3/4 | 3/4 | 6/8 | $0.001824 | $0.002851 |

## Method and limits

- Independent authors supplied [eight](first.json) [repair projects](second.json) and [12 controls](controls.json). A separate review resolved two wording ambiguities before the freeze. Every original function failed public test one and passed test two. Each reference passed all ten cases. Extraction required exact typed JSON, classification an exact label and writing a majority on every rubric item.
- The 160 sessions used fresh CLI homes and disposable Git projects. We matched all 80 pairs of initial provider inputs after excluding session identifiers. The second repeat reversed the task, client and setup order. A cold local server kept one warm model slot per 20-session block.
- Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct on Ollama 0.40.22 with temperature zero, a 16,384-token context and up to 2,048 output tokens per call. Each request had one attempt of up to eight calls, including internal fixes. First and eventual success therefore coincide.
- Estimated USD rates per million tokens were $1 fresh, $0.10 cached, $1.25 cache writes and $4 output. Cost per success divides spending across all attempts by correct completions. Each local tool and the single setup over 200 uses cost zero provider dollars. Returned text was counted in model input once. Hardware, electricity and independent grading were excluded. There was no provider bill.
- The decision required at least 30% savings, with 50% as the stretch goal, pooled and in both repeats at both prices. Executable correctness and first passes had to hold overall and on both request splits, with actual delivery in every repeat. This small comparison covers a controlled tool host with one local model. The [compact Node test reporter](../../reporter/README.md) was evaluated separately and never used by the measured agents.

## Reproduce

Verify the published measurements offline from a trusted checkout using Node.js 24.

```sh
node eval/agent/onsave/run.mjs audit
node eval/agent/onsave/evidence.mjs verify
node eval/agent/onsave/retries.mjs
node eval/agent/onsave/ceiling.mjs
node --test test/onsave-protocol.test.mjs test/onsave-evidence.test.mjs test/onsave-view.test.mjs
```

For a new comparison, use the pinned CLIs and local runtime with Git available. Set `APE_CLAUDE_BIN` when needed. The [scripted probe](probe.mjs) checks manual and automatic results in fresh clients without inference. Use the study server only with the isolated synthetic projects. Start from a fresh private trial directory. Collection resumes only after a complete matched pair.

```sh
node eval/agent/onsave/run.mjs mock
node eval/agent/onsave/run.mjs collect
node eval/agent/onsave/evidence.mjs blind
```

Give each reviewer a separate `onsave-review-N.local.json` under `.agent-local/trials/`. Replace only `checks` with four binary digits in rubric order. Run `node eval/agent/onsave/evidence.mjs replicate` to retain the new report locally. Keep raw requests, answers, edits, logs and review files private.
