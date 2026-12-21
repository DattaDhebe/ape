# Can shorter instructions lower the cost of a correct task?

**Keep the standard role.** In 160 fresh sessions, the shorter role reduced opening input tokens for both clients. Both completed fewer repairs. Estimated cost per correct repair rose 36.7% in Codex and 20.9% in Claude Code at discounted cache rates. No workload passed all the checks in the [frozen plan](https://github.com/DattaDhebe/ape/blob/09d3a26800aca5dd2cfe6b85a7aadce457f9d180/eval/agent/compact/plan.json).

[Explore the results](https://dattadhebe.github.io/ape/agents/#compact) · [Inspect the anonymous ledger](evidence.json) · [Read the selector and roles](../../../profiles/compact.mjs)

The [earlier retry analysis](../onsave/README.md#could-skipping-retries-alone-have-reached-30) suggested that even avoiding later failed edits would leave substantial spending before the first save. This experiment changed what the agent saw **before its first call**.

- **Standard** kept the client's default instructions.
- **Compact** selected a short role locally from the unmodified request. Each role shared a stable prefix and added guidance for a single workload. The repair role suggested replacing a unique span of text after reading the file and checking the saved change. If no role matched, the client kept its original instructions.
- Both setups kept the user request, project rules, model and tools. Neither setup rewrote replies, added automatic tests or called another model to choose instructions. Only the isolated test host enabled role substitution. Installing APE leaves the native role alone.

## Cost and accuracy

Each arrow goes from Standard to Compact. Attempts are per setup. First and eventual passes are identical because each session allowed one attempt, including all internal retries. Cost per pass is estimated USD with discounted cache reads. Negative savings mean higher cost. Full pricing charges all input at the fresh rate on the same calls.

| Client | Workload | Attempts | Passes | Cost per pass | Savings | Full savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 16 | 5 → 4 | $0.023487 → $0.032117 | −36.7% | −24.2% |
| Codex | extraction | 8 | 4 → 4 | $0.001719 → $0.002435 | −41.7% | 27.1% |
| Codex | classification | 8 | 0 → 4 | undefined → $0.001488 | undefined | undefined |
| Codex | writing | 8 | 4 → 5 | $0.002320 → $0.001978 | 14.8% | 66.4% |
| Claude Code | repairs | 16 | 10 → 8 | $0.012320 → $0.014897 | −20.9% | −20.2% |
| Claude Code | extraction | 8 | 2 → 2 | $0.010641 → $0.009565 | 10.1% | −37.5% |
| Claude Code | classification | 8 | 4 → 4 | $0.005498 → $0.003839 | 30.2% | 27.9% |
| Claude Code | writing | 8 | 2 → 6 | $0.009838 → $0.001951 | 80.2% | 76.2% |

**Codex classification is inconclusive.** Standard failed all eight attempts. Its spend still counts, but a cost per success and a relative saving cannot be calculated. Compact passed four.

**Claude Code classification is inconclusive.** Its 30.2% pooled saving fell to 29.9% in the second repeat and 27.9% at full input prices. Total passes held at four. Self-contained requests dropped from four passes to two while file-dependent requests rose from zero to two.

**Writing improved overall, with a selection error.** In both clients, one writing project received classification instructions in both repeats. Claude Code passed both of those sessions, accounting for two of its four additional passes. Codex lost two self-contained writing passes. The wrong role alone disqualifies this workload even where the cost and accuracy figures look favorable.

### Repeat variation

Each savings pair shows discounted / full input prices. Each repeat used eight repairs and four tasks in each other workload per setup.

| Client | Workload | First repeat passes | Savings | Second repeat passes | Savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 2 → 2 | −6.5% / −0.8% | 3 → 2 | −67.8% / −47.3% |
| Codex | extraction | 2 → 2 | −41.7% / 27.3% | 2 → 2 | −41.8% / 26.9% |
| Codex | classification | 0 → 2 | undefined / undefined | 0 → 2 | undefined / undefined |
| Codex | writing | 2 → 2 | 22.1% / 64.7% | 2 → 3 | 9.9% / 67.5% |
| Claude Code | repairs | 5 → 4 | −20.9% / −20.2% | 5 → 4 | −20.9% / −20.2% |
| Claude Code | extraction | 1 → 1 | 9.6% / −38.4% | 1 → 1 | 10.6% / −36.6% |
| Claude Code | classification | 2 → 2 | 30.5% / 28.1% | 2 → 2 | 29.9% / 27.7% |
| Claude Code | writing | 1 → 3 | 80.2% / 76.3% | 1 → 3 | 80.2% / 76.2% |

## Where the tokens went

These totals cover 40 tasks per setup and client, including failures and unchanged requests. Opening tokens include cache reads. Opening and later input spend are separate. Output includes every generation, including tool requests. These are spending totals across the mix. The rollout decision uses each workload separately.

| Client | Setup | Opening tokens | Cached opening tokens | Opening input | Later input | Output | Calls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Standard | 212,602 | 199,426 | $0.033119 | $0.045069 | $0.061452 | 101 |
| Codex | Compact | 135,674 | 108,686 | $0.037857 | $0.045675 | $0.070516 | 109 |
| Claude Code | Standard | 82,900 | 820 | $0.082162 | $0.027963 | $0.076020 | 114 |
| Claude Code | Compact | 60,230 | 820 | $0.059492 | $0.029012 | $0.076864 | 132 |

**Codex received 36.2% fewer opening tokens, yet those inputs cost 14.3% more.** Fresh input rose from 13,176 to 26,988 tokens. At the study rates, adding 13,812 fresh tokens cost more than removing 90,740 discounted reads saved. In Claude Code the number of cached opening tokens held steady and opening input cost fell 27.6%. Extra calls still mattered. For example, Claude Code extraction took 26 calls with Compact and 12 with Standard for the same two passes.

The [cost breakdown](impact.mjs) pairs the same task and repeat in both setups. It separates correct selections, wrong selections and unchanged requests. These are descriptive groups. Cache history can change across sessions in the same block, including sessions where both setups sent the same initial input. The numbers do not isolate the effect of role wording from cache reuse or generation variability.

## Why repairs regressed

Each client loaded Compact on 22 of 40 sessions. That included **only two of 16 repair attempts**, both repeats of the same project. The remaining activations covered six extractions, six classifications and eight writing tasks. The [separate 96-request regression check](audit.mjs) produced no wrong selections and left all 48 controls unchanged. It recognized just two of 12 repairs. That check missed the selection error in the new projects.

| Outcome per client | Codex | Claude Code |
| --- | ---: | ---: |
| Completed on the two attempts where the repair role was selected | 2 → 0 | 2 → 0 |
| Completed on the 14 attempts where the role stayed unchanged | 3 → 4 | 8 → 8 |
| Working fixes passing all ten tests | 8 → 6 | 12 → 10 |
| Working fixes missing a requested check | 3 → 2 | 2 → 2 |
| Completed when the path was named, out of eight | 2 → 4 | 6 → 6 |
| Completed when the agent had to find the file, out of eight | 3 → 0 | 4 → 2 |

On the project that triggered the role, Codex ended both Compact sessions without reading or saving a file. Claude Code saved a change in each session and failed the public tests both times. Across all 64 repair sessions, **all 80 writes replaced the entire file**. No client attempted a targeted replacement during inference, although both demonstrated it in scripted probes. One project cannot establish how the edit guidance would perform on other repairs.

## Method and limits

- The [first four repairs](first.json), [next four](second.json) and [other workloads](controls.json) were frozen independently of the role. The original code failed the first public test and passed the second. Each reference passed both public and eight hidden tests. Grading required input preservation. Odd-numbered repairs also required a passing check after the final save.
- Each non-code workload had two self-contained requests and two requiring a designated file. File tasks needed a matching read or search result in a metered request. Extraction required exact typed JSON, classification an exact label and writing a majority on every rubric item from three blinded AI reviewers. The reviewers agreed on all four checks for 18 of 19 distinct responses. The disagreement could not change the remaining response's failing grade.
- Codex CLI 0.177.4 and Claude Code 2.1.351 used local Qwen3 4B Instruct on Ollama 0.40.22, temperature zero, a 16,384-token context and up to 2,048 output tokens per call. Eight fresh mock sessions checked role activation, a refused edit, failed tests, an exact replacement and a passing test before collection.
- Each session used a fresh CLI home and disposable Git project. All 80 initial input pairs matched after excluding session identifiers and, for active selections, the role field and Claude Code's default clean Git status reminder. Claude Code omits that reminder under its role setting. Billing used actual inputs. The same five tools and reasoning settings were checked throughout.
- A cold server kept one warm model slot per 20-session block. Repeat two reversed the task, client and setup order. All 456 calls had verified usage. Two Codex repairs and one Claude Code extraction hit the eight-call limit under Compact. They count as failures with all charges included.
- Illustrative USD per million tokens were $1 fresh, $0.10 cache reads, $1.25 cache writes and $4 generated. No provider bill was issued. The one-time setup over 200 uses and local tools cost zero provider dollars. Tool responses entered input charges once. Hardware, electricity and offline grading were excluded.
- Cost per success divides spend on all attempts by correct completions. Savings equal one minus the Compact to Standard ratio of those costs. The plan required at least 30% savings, with 50% as the stretch target, overall and in each repeat at both prices. It also required first passes to hold overall and by task subset, working fixes to hold, actual activation and no wrong selections. These small synthetic samples cover one local model and a controlled project host.

## Reproduce

Use Node.js 24 in a trusted checkout for the offline checks.

```sh
node eval/agent/compact/run.mjs audit
node eval/agent/compact/evidence.mjs verify
node eval/agent/compact/impact.mjs
node --test test/compact-protocol.test.mjs test/compact-evidence.test.mjs test/compact-view.test.mjs
```

To collect new trials, use the [pinned versions and model digest](plan.json), Git and a fresh private trial directory. Set `APE_CLAUDE_BIN` if necessary. Keep the [scripted probe](probe.mjs) and collection server confined to the synthetic projects. Collection can resume only after a complete matched pair of blocks.

```sh
node eval/agent/compact/run.mjs mock
node eval/agent/compact/run.mjs collect
node eval/agent/compact/evidence.mjs blind
```

Give three independent reviewers one `compact-review-N.local.json` each under `.agent-local/trials/`. Change only `checks` to four binary digits in rubric order. Run `node eval/agent/compact/evidence.mjs replicate` for a private report. Keep raw requests, replies, edits, review forms and logs local. Only usage counts, anonymous outcomes, tool metadata and rubric votes belong in public results.
