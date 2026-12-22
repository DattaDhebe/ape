# Can an agent verify repairs with fewer model calls?

**The answer depended on one project.** Claude Code completed 8 → 10 of 12 repairs with nine fewer model calls when the local host ran tests with saves and shortened test reports. Estimated cost per correct repair fell 39.4% with discounted cache reads. The two additional passes came from one repair repeated twice. Leaving out that project reduces the saving to 26.6%. Codex writing lost every pass. The public installer keeps automatic checks off.

[Explore runs and change prices](https://dattadhebe.github.io/ape/reporter/?study=paired#tasks) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/84d9b3d9a6d8c0f9f15b206e5349a8f9ffb78a30/eval/agent/paired/plan.json) · [Anonymous evidence](evidence.json) · [Reproduce](#reproduce)

## What changed

The [prior experiment](../early/README.md) missed every repair that required a check before editing. In this experiment the test tool and write tool were already approved for the temporary project. An approved write was the trigger. Neither a prompt template nor a manual skill invocation was required.

- **On demand** returned full Node.js reports when the agent ran the check tool.
- **Paired** returned a line of counts followed by the [compact report](../../../reporter.mjs) on each manual check. Before the first accepted write, the host ran the same tests on the current file unless a manual check had already run. After every successful save, it ran them on the saved file. It attached the status and totals to the save response. The agent could request the report at any time.

The comparison measures both changes together. Both clients kept their normal roles, user requests, project instructions, settings and five tool schemas. The 72 pairs had matching initial model inputs. No extra model call was required to produce a test summary.

**Why a fixed project policy?** An independently evaluated [language selector](declined.mjs) recognized 3 of 20 eligible requests, missed 17 and chose a check for 1 of 32 controls. It recognized only two of six eligible repair requests in the project set. We rejected it before inference. It had no role in selecting or authorizing actions. [Audit inputs](intent.json) · [Scoring](audit.mjs)

## Results by workload

Each arrow goes from On demand to Paired. Attempts are per setup. One attempt included all internal tool turns and corrections, with no external retries. First-pass and eventual pass counts are therefore identical. Estimated USD per pass and savings use discounted cache reads. The last column prices all input at the fresh rate on the same calls. Negative savings mean a higher cost.

| Client | Workload | Attempts | Passes | Cost per pass | Savings | Full-price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 12 | 2 → 7 | $0.030682 → $0.007429 | 75.8% | 75.2% |
| Codex | extraction | 8 | 4 → 6 | $0.003341 → $0.001621 | 51.5% | 36.8% |
| Codex | classification | 8 | 2 → 2 | $0.007443 → $0.005705 | 23.4% | 4.3% |
| Codex | writing | 8 | 2 → 0 | $0.008881 → undefined | undefined | undefined |
| Claude Code | repairs | 12 | 8 → 10 | $0.012515 → $0.007581 | 39.4% | 42.1% |
| Claude Code | extraction | 8 | 8 → 8 | $0.002783 → $0.002318 | 16.7% | 10.5% |
| Claude Code | classification | 8 | 2 → 2 | $0.012914 → $0.010947 | 15.2% | 9.5% |
| Claude Code | writing | 8 | 4 → 4 | $0.006016 → $0.005103 | 15.2% | 10.3% |

**Two comparisons cleared the local 30% threshold.** Claude Code repairs gained both attempts on the picture framing project. Codex extraction gained both attempts on the page-count calculation. The [sensitivity checks](../../../test/paired-evidence.test.mjs) below remove the same project from both setups after scoring. They describe how concentrated each result is. The primary comparison above includes every project and failure.

| Secondary check | Passes without that project | Savings | Full-price savings |
| --- | ---: | ---: | ---: |
| Claude Code repairs without project 01 | 8 → 8 of 10 | 26.6% | 29.4% |
| Codex extraction without project 03 | 4 → 4 of 6 | 21.1% | 3.9% |

**Codex repairs were inconclusive.** More attempts satisfied the testing requirements, but the number of saved fixes passing all ten executable cases fell from eight to seven. The mailing list repair regressed in repeat one. That failed the predeclared accuracy check despite the lower estimated price.

**Codex writing failed.** Paired lost both passes on the planning note. Reviewers agreed that the answers failed to report 75% of the target. With zero successes the cost per success and savings are undefined. On classification both clients passed only two of eight attempts per setup.

## How the checks were counted

All six [repairs](repairs.json) required a fresh passing result after the final save. Three also required a failing check before the first edit. Public tests had to run on the correct disk state and their output had to reach a metered call. Tests before a write executed before the file changed. The model could see both results together **after** it had proposed the edit. This workflow cannot satisfy a request to inspect a failure before deciding how to fix it.

| Client | Setup | Passes | Working code | Required pre-check seen | Final pass seen | Manual-only passes | Model calls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | On demand | 2/12 | 8 | 0 | 4 | 2 | 44 |
| Codex | Paired | 7/12 | 7 | 6 | 7 | 0 | 39 |
| Claude Code | On demand | 8/12 | 10 | 4 | 9 | 8 | 69 |
| Claude Code | Paired | 10/12 | 10 | 6 | 10 | 0 | 60 |

| Client | Setup | Agent test calls | Host checks | Host results seen | Extra pre-checks | Rechecks |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | On demand | 4 | 0 | 0 | 0 | 0 |
| Codex | Paired | 0 | 18 | 18 | 3 | 0 |
| Claude Code | On demand | 17 | 0 | 0 | 0 | 0 |
| Claude Code | Paired | 4 | 24 | 20 | 6 | 0 |

- **Working code** means the saved function passed two public and eight hidden cases, including input preservation. The grader's own tests never satisfy a user request. Extra pre-checks ran even though the request asked only for a final check. Rechecks count sessions where the agent requested another check after an automatic post-save run.
- **Manual-only passes** rescore the same sessions giving no credit to checks initiated by the host. Both Paired clients scored zero under that stricter rule. Both relied on the host for final verification. This is a sensitivity check, since the agents already saw the results.
- **Delivery** required matching the tool, call ID and complete result in a subsequent metered request. A single save could carry two results. [Receipt matching](receipt.mjs) withholds credit when identical outputs cannot be attributed reliably. Claude Code received credit for 20 of 24 automatic checks. Both setups hit the eight-call limit twice on the metronome repair in Claude Code. All four attempts counted as failures with their charges.
- **Paid runners can change the conclusion.** Claude Code used 17 → 28 test requests for repairs. At the study token rates, adding $0.001 per test request reduces estimated savings to 29.1%. At $0.01 per request, cost per correct repair rises 5.4%. In the [calculator](https://dattadhebe.github.io/ape/reporter/?study=paired#tasks), select Claude Code, Code repairs and Your rates. Enter only fees excluded from your token prices.

## Variation by repeat

Each repeat used six repairs and four projects per other workload. Savings show discounted reads / full input. Repeat two reversed client, setup and project order.

| Client | Workload | Passes R1 | Savings R1 | Passes R2 | Savings R2 |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 1 → 3 | 71.9% / 71.5% | 1 → 4 | 78.6% / 77.9% |
| Codex | extraction | 2 → 3 | 51.4% / 36.8% | 2 → 3 | 51.5% / 36.8% |
| Codex | classification | 1 → 1 | 23.5% / 4.3% | 1 → 1 | 23.2% / 4.2% |
| Codex | writing | 1 → 0 | undefined / undefined | 1 → 0 | undefined / undefined |
| Claude Code | repairs | 4 → 5 | 38.8% / 42.4% | 4 → 5 | 40.0% / 41.7% |
| Claude Code | extraction | 4 → 4 | 17.9% / 10.5% | 4 → 4 | 15.6% / 10.5% |
| Claude Code | classification | 1 → 1 | 15.3% / 9.6% | 1 → 1 | 15.2% / 9.5% |
| Claude Code | writing | 2 → 2 | 15.2% / 10.3% | 2 → 2 | 15.2% / 10.3% |

## Measurement details

- We used 144 fresh sessions of Codex CLI 0.177.4 and Claude Code 2.1.351 with Qwen3 4B Instruct on Ollama 0.40.22, Node 24.22.3, temperature zero, 24,576 tokens of context and up to 2,048 output tokens per call. Each 18-session block started a cold server with one warm model slot. Each attempt used a new isolated home and disposable Git repository. Eight scripted checks validated the two setups and clients before inference.
- The [test runner](../suite/render.mjs) used 6 or 55 companion tests. Mixed added one deliberate failure. Repairs added two public cases against the current file. Each of the [other workloads](tasks.json) included one inline control and three tasks requiring a test result. A failing suite could supply valid evidence. We graded exact typed JSON, exact labels and four writing criteria. Three independent blinded AI reviewers agreed on all criteria for 17 of 18 distinct responses. A majority was required on each criterion.
- All 380 model calls had verified usage. Rates per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. No cache writes occurred. The local tool calls and setup over 200 expected uses had no provider fees. Energy, hardware and offline grading are excluded. Ollama issued no bill. The custom prices in the demo do not change the official decision.
- Cost per success divides spend on all attempts by successful tasks. Savings equal one minus the ratio of Paired to On demand cost per success. Zero passes or unverified charges leave cost per success undefined. The threshold is 30% overall and in each repeat at both prices. The stretch goal is 50%. First passes must hold for all subgroups, working repairs cannot decrease and the relevant tool results must be delivered. Neither client met the target across workloads.

## Reproduce

Check the published evidence offline in a trusted checkout.

```sh
node eval/agent/paired/run.mjs audit
node eval/agent/paired/evidence.mjs verify
node --test test/verified-save.test.mjs test/paired-protocol.test.mjs test/paired-receipt.test.mjs test/paired-evidence.test.mjs test/paired-view.test.mjs
node scripts/export-paired.mjs
```

For a new run, use the pinned versions and model digest in the [plan](plan.json) with Git, a fresh private trial directory and only the provided synthetic fixtures. Set `APE_CLAUDE_BIN` if needed. The mock exercises the actual clients without inference. Resume only at a complete pair of blocks.

```sh
node eval/agent/paired/run.mjs mock
node eval/agent/paired/run.mjs collect
node eval/agent/paired/evidence.mjs blind
```

Give each reviewer one `paired-review-N.local.json` in `.agent-local/trials/`. Fill only `checks` with four binary digits in rubric order. Use `node eval/agent/paired/evidence.mjs replicate` to create a private replay. Keep prompts, replies, review forms and logs private. The public record contains anonymous task IDs, usage and tool measurements, outcome flags, votes and grades.

The [host helper](../../../profiles/verified-save.mjs) has no command parser or filesystem access. A trusted host must separately authorize and confine all test runs, enforce the user's timing requirements, serialize operations, and throw on a failed save. Omit the helper to undo the experiment. The [optional reporter](../../reporter/README.md) works independently and runs no additional tests.
