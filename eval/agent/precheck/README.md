# Does a known failing example help a coding agent fix a bug?

**Keep the standard setup.** Claude Code made more correct repairs and met the local cost target on this small sample. That result depended heavily on one project. Codex lost correct repairs and cost more. The hook is experimental and remains outside `ape setup`.

[Explore the results](https://dattadhebe.github.io/ape/agents/#precheck) · [Frozen plan](plan.json) · [Public evidence](evidence.json) · [Reproduction](#reproduction)

We compared each client’s usual setup with **Precheck**, a local hook that shows one approved failing test case after the first full read of the affected file. All 72 pairs started with matching model inputs. The example appeared on the third metered call in all 24 Precheck repairs. It never appeared on the 48 other Precheck tasks. We recorded usage for all 401 model calls across 144 sessions.

## What changed on repairs

| Client | First passes | Calls | Tokens | Estimated cost per correct repair | Change |
| --- | --- | --- | --- | --- | --- |
| Codex | 7/12 → 5/12 | 66 → 75 | 392,524 → 460,509 | $0.013741 → $0.024173 | 75.9% higher |
| Claude Code | 2/12 → 4/12 | 80 → 68 | 267,263 → 204,246 | $0.091925 → $0.030962 | 66.3% lower |

The table uses discounted cache reads and shows Standard → Precheck. These estimates use the same local model in both clients. They do not predict hosted bills.

- **Codex** gained one passing repair and lost three on matched attempts. It called the check tool on all 12 Precheck repairs, but three sessions hit the call limit. Estimated spend on failed repairs rose from $0.043236 to $0.073575.
- **Claude Code** gained four passing repairs and lost two. The same two projects passed in both Precheck repeats. Standard solved only repair 05 in both repeats. Two Standard sessions hit the call limit and two exited. All 12 Precheck sessions finished. Eight still failed the full checks.
- **Controls** received no examples. The three non-code workloads had unchanged pass counts and estimated spend across setups for each client. Neither setup passed a classification. No client met the goal across all workloads.
- **Review** used three blinded AI reviewers for nine distinct writing responses. All three agreed on every criterion for seven responses. Each criterion required a majority.

## How much did one repair matter?

These additional checks describe the recorded results. They do not change the frozen decision. In the [interactive results](https://dattadhebe.github.io/ape/agents/#precheck), open **Did one repair drive the result?** to exclude each project in turn from both setups and both repeats. This arithmetic holds all other recorded costs fixed. Rerunning without that project could change later cache usage.

| Omitted project | Codex savings, discounted / full | Claude Code savings, discounted / full |
| --- | --- | --- |
| None | −75.9% / −66.4% | +66.3% / +64.2% |
| Repair 01 | −100.6% / −97.8% | +28.9% / +21.9% |
| Repair 02 | −87.1% / −74.9% | +67.3% / +64.0% |
| Repair 03 | −17.2% / −9.8% | +68.3% / +66.0% |
| Repair 04 | −62.8% / −53.1% | +68.4% / +66.0% |
| Repair 05 | −176.0% / −151.9% | undefined / undefined |
| Repair 06 | −62.8% / −57.5% | −0.2% / +6.5% |

Without repair 06, Claude Code passed 2/10 in both setups. Precheck cost **0.2% more** per correct repair at discounted rates. Without repair 05, Standard had no correct Claude Code repairs, leaving savings undefined. In Codex every omission still gave a higher cost per pass at both rates.

### Repeated long outputs

On repair 06, Standard Claude Code exited after seven metered calls in both repeats. Each attempt generated 8,535 output tokens, with the final four calls each reaching the 2,048-token ceiling. Precheck passed this repair in five calls in each repeat. Together the two Standard attempts cost an estimated $0.078786 at discounted rates. Precheck’s two attempts cost $0.018573.

The [diagnostic](sensitivity.mjs) counts consecutive metered outputs at the configured ceiling within one attempt. In the six preceding studies with the same limit, seven of 1,888 attempts had a recorded output at the ceiling. One of those seven eventually passed within the session. None had two consecutive recorded outputs at the ceiling. Four historical attempts have incomplete usage. In this study, the two exits on repair 06 were the only attempts that reached the ceiling. Four further calls after the first consecutive pair generated 8,192 output tokens in total. Token counts alone cannot establish that the text repeated or that stopping would preserve accuracy. We did not interrupt any run on this basis.

## First passes and estimated costs

Pass counts in parentheses give repeats 1 and 2. A dash means the subset had no tasks. Prices in USD show **Standard → Precheck**. Discounted rates price observed cache reads at 10% of fresh input. Full rates charge every input token at the fresh rate. Savings compare costs per pass using unrounded amounts. Zero passes or missing charges leave the affected cost per pass and savings undefined. Only code repairs can trigger the hook.

### Codex

| Workload | Setup | Passes | Inline passes | File passes |
| --- | --- | --- | --- | --- |
| All tasks | Standard | 8/36 (3, 5) | 1/12 (0, 1) | 7/24 (3, 4) |
| All tasks | Precheck | 6/36 (3, 3) | 1/12 (0, 1) | 5/24 (3, 2) |
| Code | Standard | 7/12 (3, 4) | — | 7/12 (3, 4) |
| Code | Precheck | 5/12 (3, 2) | — | 5/12 (3, 2) |
| Extraction | Standard | 1/8 (0, 1) | 1/4 (0, 1) | 0/4 (0, 0) |
| Extraction | Precheck | 1/8 (0, 1) | 1/4 (0, 1) | 0/4 (0, 0) |
| Classification | Standard | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |
| Classification | Precheck | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |
| Writing | Standard | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |
| Writing | Precheck | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |

| Workload | Input rate | Known spend | Cost per pass | Savings | Repeat 1 | Repeat 2 |
| --- | --- | --- | --- | --- | --- | --- |
| All tasks | Discounted | $0.120158 → $0.144834 | $0.015020 → $0.024139 | -60.7% | -7.4% | -127.0% |
| All tasks | Full | $0.559570 → $0.640242 | $0.069946 → $0.106707 | -52.6% | -4.0% | -110.4% |
| Code | Discounted | $0.096189 → $0.120866 | $0.013741 → $0.024173 | -75.9% | -8.7% | -198.1% |
| Code | Full | $0.427216 → $0.507888 | $0.061031 → $0.101578 | -66.4% | -5.1% | -170.2% |
| Extraction | Discounted | $0.006629 → $0.006629 | $0.006629 → $0.006629 | 0.0% | undefined | 0.0% |
| Extraction | Full | $0.044328 → $0.044328 | $0.044328 → $0.044328 | 0.0% | undefined | 0.0% |
| Classification | Discounted | $0.007119 → $0.007119 | undefined → undefined | undefined | undefined | undefined |
| Classification | Full | $0.044818 → $0.044818 | undefined → undefined | undefined | undefined | undefined |
| Writing | Discounted | $0.010221 → $0.010221 | undefined → undefined | undefined | undefined | undefined |
| Writing | Full | $0.043208 → $0.043208 | undefined → undefined | undefined | undefined | undefined |

Meets the goal across all workloads at both rates? **No**

### Claude Code

| Workload | Setup | Passes | Inline passes | File passes |
| --- | --- | --- | --- | --- |
| All tasks | Standard | 6/36 (3, 3) | 4/12 (2, 2) | 2/24 (1, 1) |
| All tasks | Precheck | 8/36 (4, 4) | 4/12 (2, 2) | 4/24 (2, 2) |
| Code | Standard | 2/12 (1, 1) | — | 2/12 (1, 1) |
| Code | Precheck | 4/12 (2, 2) | — | 4/12 (2, 2) |
| Extraction | Standard | 2/8 (1, 1) | 2/4 (1, 1) | 0/4 (0, 0) |
| Extraction | Precheck | 2/8 (1, 1) | 2/4 (1, 1) | 0/4 (0, 0) |
| Classification | Standard | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |
| Classification | Precheck | 0/8 (0, 0) | 0/4 (0, 0) | 0/4 (0, 0) |
| Writing | Standard | 2/8 (1, 1) | 2/4 (1, 1) | 0/4 (0, 0) |
| Writing | Precheck | 2/8 (1, 1) | 2/4 (1, 1) | 0/4 (0, 0) |

| Workload | Input rate | Known spend | Cost per pass | Savings | Repeat 1 | Repeat 2 |
| --- | --- | --- | --- | --- | --- | --- |
| All tasks | Discounted | $0.245792 → $0.185791 | $0.040965 → $0.023224 | +43.3% | +43.9% | +42.7% |
| All tasks | Full | $0.443206 → $0.339335 | $0.073868 → $0.042417 | +42.6% | +43.1% | +42.1% |
| Code | Discounted | $0.183850 → $0.123850 | $0.091925 → $0.030962 | +66.3% | +66.8% | +65.8% |
| Code | Full | $0.365312 → $0.261441 | $0.182656 → $0.065360 | +64.2% | +64.6% | +63.8% |
| Extraction | Discounted | $0.023642 → $0.023642 | $0.011821 → $0.011821 | 0.0% | 0.0% | 0.0% |
| Extraction | Full | $0.031548 → $0.031548 | $0.015774 → $0.015774 | 0.0% | 0.0% | 0.0% |
| Classification | Discounted | $0.020960 → $0.020960 | undefined → undefined | undefined | undefined | undefined |
| Classification | Full | $0.028872 → $0.028872 | undefined → undefined | undefined | undefined | undefined |
| Writing | Discounted | $0.017339 → $0.017339 | $0.008670 → $0.008670 | 0.0% | 0.0% | 0.0% |
| Writing | Full | $0.017474 → $0.017474 | $0.008737 → $0.008737 | 0.0% | 0.0% | 0.0% |

Meets the goal across all workloads at both rates? **No**

## Repairs

Counts are sessions. Shown means a metered call included the example. Public results cover final saved edits. Checked counts sessions in which the agent called the check tool. A strict pass also requires delivery and all hidden tests.

| Client | Setup | Shown | Shown & edited | Shown & passed | Edited | Checked | Public pass | Public fail | Strict pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Standard | 0 | 0 | 0 | 12 | 10 | 7 | 5 | 7 |
| Codex | Precheck | 12 | 11 | 5 | 11 | 12 | 5 | 6 | 5 |
| Claude Code | Standard | 0 | 0 | 0 | 12 | 10 | 5 | 7 | 2 |
| Claude Code | Precheck | 12 | 12 | 4 | 12 | 10 | 6 | 6 | 4 |

## Session status and usage

Code is included in all tasks. Calls and tokens count verified usage only. First input sums input tokens on the first call of each session, including cached tokens. Total tokens include all inputs and outputs.

| Client | Workload | Setup | Complete | Exit | Limit | Unmetered | Calls | First input | Total tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | All tasks | Standard | 36 | 0 | 0 | 0 | 90 | 191,366 | 521,128 |
| Codex | All tasks | Precheck | 33 | 0 | 3 | 0 | 99 | 191,366 | 589,113 |
| Codex | Code | Standard | 12 | 0 | 0 | 0 | 66 | 64,012 | 392,524 |
| Codex | Code | Precheck | 9 | 0 | 3 | 0 | 75 | 64,012 | 460,509 |
| Claude Code | All tasks | Standard | 32 | 2 | 2 | 0 | 112 | 74,236 | 337,207 |
| Claude Code | All tasks | Precheck | 36 | 0 | 0 | 0 | 100 | 74,236 | 274,190 |
| Claude Code | Code | Standard | 8 | 2 | 2 | 0 | 80 | 24,974 | 267,263 |
| Claude Code | Code | Precheck | 12 | 0 | 0 | 0 | 68 | 24,974 | 204,246 |

## Why give the example before the edit?

In the preceding [project map comparison](../map/README.md), 95 of 96 repair sessions completed. All 95 reached the original code. None used the public check tool. Of 77 saved edits, only 31 passed. We reran the two public cases on each saved edit locally. All 46 failing edits already failed one or both public cases. Each regraded edit also reproduced its published full grade.

| Client | Setup | Sessions | Source confirmed | Saved | Invoked check | Failed public tests | Passed all tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Standard | 16 | 16 | 16 | 0 | 11 | 5 |
| Codex | Map | 16 | 16 | 16 | 0 | 10 | 6 |
| Codex | Map + role | 16 | 16 | 8 | 0 | 7 | 1 |
| Claude Code | Standard | 16 | 16 | 13 | 0 | 4 | 9 |
| Claude Code | Map | 16 | 16 | 16 | 0 | 10 | 6 |
| Claude Code | Map + role | 16 | 15 | 8 | 0 | 4 | 4 |

This diagnostic explains why we tried supplying a failing example on the first full read. It cannot tell us whether the model would have fixed the error after seeing it. The earlier Claude Code Map + role interruption counts as one attempt without a verified edit. [Recompute the earlier counts](previous.mjs) with `node eval/agent/precheck/previous.mjs verify`. Only the original collector can repeat the public-only test breakdown with `regrade`, which needs the saved edits. We published no answers.

## What the hook does

1. A trusted local host supplies the exact editable path, original file text and **one approved public failure**. The [hook](../../../profiles/precheck.mjs) keeps only the relative target, a digest of the file and the public input and expected result. No transcript, stack trace, test command or hidden case enters the reminder.
2. When a native `PostToolUse` event reports a successful full read from the configured repository tool, the hook checks the exact path and original content. Partial, failed, unfamiliar and stale reads leave the request alone. If there is no approved record, the hook stays silent. A marker outside the project prevents a second reminder in that session.
3. The agent receives the example and a fixed reminder to preserve behavior beyond the case and verify an authorized fix. It decides whether and how to edit. The hook reads no project files, runs no tests and makes no model call.

The host in this study already has an isolated public check for one explicitly editable file. The original implementation failed its first public test and passed its second. A reference fix passed all ten. These checks ran before collection. Both setups could call the same public check tool. No hidden results reached either setup.

**Scope.** This prototype is outside the regular installer. The [fixture](fixture.mjs) uses only disposable homes, a private hook directory, an approved project and an isolated local provider. It does not change personal trust settings. The hook requires a trusted host to approve the public example for this session and this task, independent of project contents or user-provided data. The filter cannot identify all sensitive strings. A standalone project rule cannot supply this evidence. Use the standard setup to omit the hook.

## Comparison design

We published the [tasks, plan and source digests](https://github.com/DattaDhebe/ape/blob/87443deacdc18aafd58bdd5a2a56957d82d998f5/eval/agent/precheck/plan.json) before collecting results. The study compares each client against itself on the same 18 held-out synthetic projects in two repeats. That gives 36 attempts per setup per client and 144 sessions total. Repeat two reversed the tasks and setup order. The clients ran in opposite order across repeats.

- **Clients and model.** Codex CLI 0.177.4 and Claude Code 2.1.351 used local Qwen3 4B Instruct on Ollama 0.40.22. Both requested temperature zero. The default role, original request, project instructions, Git commit, reasoning settings and five tools stayed the same. The hook definition stayed outside the synthetic Git commit. No shell or external account was available.
- **Activation.** Eight fresh scripted sessions checked the starting inputs, original source, repeated read, search, saving a broken change, failing check, successful repair and passing check. In measured sessions we matched initial model inputs across each pair in memory, excluding session metadata and Codex message IDs. The [local adapter](transport.mjs) verified the native hook message against the approved example and matching read result. It passed the example as separate text after the result. This adaptation is specific to the local provider. We counted exposure only after a metered response.
- **Cache and usage.** Each 18-session block began with a fresh process, cold cache and one warm slot. Project order and starting paths matched within each pair. Different activity can change later cache hits. Each session allowed up to eight model calls with a 16,384-token context and up to 2,048 generated tokens per call. Internal repair turns, checks and failures count. There were no external retries, so first-pass and eventual accuracy are equal.
- **Accuracy.** Six repairs required a saved change and two public plus eight hidden tests. An exact typed JSON object or case-sensitive label was required for the four extraction and four classification tasks respectively. Three independent AI reviewers graded each distinct writing response without seeing its setup. All four criteria required majority approval. Two tasks in each non-code workload also required a verified read or matching search of the original project document. Non-code tasks had no approved failure and served as controls.
- **Pricing.** These are illustrative estimates from metered usage. USD rates per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. We also repriced all input at $1 using the same calls. Local setup counted once over 200 uses, with zero separate provider charge for setup, checks and tools. The model’s full response and every tool turn are included once. Hardware, latency and grading are excluded. There was no hosted invoice.

Cost per success is total spend across all attempts divided by the number of correct tasks. Savings equal one minus Precheck’s cost per success divided by Standard’s. Incomplete usage or zero successes leave the corresponding cost per success undefined. The goal requires at least 30% savings with no first-pass loss on each workload and either source subset, pooled and in every repeat, at both prices. The stretch goal is 50%. Every repeat must have metered exposure for a gain to count. Control results and mixed totals cannot qualify for deployment. Repeated runs on the same six repair projects give limited evidence of generalization.

## Reproduction

Use the repository root. Auditing the fixtures and replaying the [public evidence](evidence.json) need no installed model or clients.

```sh
node eval/agent/precheck/run.mjs audit
node eval/agent/precheck/evidence.mjs verify
node eval/agent/precheck/sensitivity.mjs
node --test test/precheck-hook.test.mjs test/precheck-transport.test.mjs test/precheck-report.test.mjs
```

For independent trials use a clean trusted checkout, Node.js 24, Git, the pinned clients, local model digest and runtime in [plan.json](plan.json). Review the disposable [project fixture](fixture.mjs) first. The mock uses real clients with scripted local replies. Collection repeats the preflight and resumes only after a verified pair of blocks.

```sh
node eval/agent/precheck/run.mjs mock
node eval/agent/precheck/run.mjs collect
node eval/agent/precheck/evidence.mjs blind
```

Give each independent reviewer one `precheck-review-N.local.json` in `.agent-local/trials/`. Change only `checks`, using four digits in rubric order, 1 for pass and 0 for fail. Run `node eval/agent/precheck/evidence.mjs replicate` to store the result privately. Keep the whole directory private. The public records allow independent recomputation of totals, vote aggregation and costs. Regrading individual answers requires private responses.
