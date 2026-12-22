# When does running tests before the first model call help?

**Keep early checks off by default.** On local Qwen3 4B Instruct, Codex classification was the only workload to clear the 30% target in both rounds at both prices. First passes rose from 3 to 4 out of 8. The same approach lost two extraction passes in each client. It missed every repair that needed a check before editing.

[Compare workloads and enter your token prices](https://dattadhebe.github.io/ape/reporter/?study=early#tasks) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/8dc32648bcadd1bf29b6bac4fee53470764382ec/eval/agent/early/plan.json) · [Anonymous results](evidence.json)

The [reporter experiment](../suite/README.md) shortened test output after an agent requested it. Here, **On demand** let the agent request the full test report. **Early** also ran a preapproved check on the starting files if APE recognized a request for current results. The model received only counts in that case and could still request the full report. Both setups used the same tools, full on-demand reports and unchanged user requests. There was no optimizer model call.

## Cost per correct task

Arrows go from On demand to Early. Attempts are per setup. Each attempt includes all model calls, tool turns and internal fixes. There were no external retries, so first and eventual passes are equal. The costs in USD use discounted cache reads. The last column prices all input at the fresh rate on those same calls. Negative savings mean a higher cost.

| Client | Workload | Attempts | First passes | Cost per pass | Savings | Full-price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 12 | 4 → 3 | $0.019493 → $0.025044 | −28.5% | −35.9% |
| Codex | extraction | 8 | 4 → 2 | $0.003633 → $0.006538 | −80.0% | −72.8% |
| Codex | classification | 8 | 3 → 4 | $0.004720 → $0.001767 | 62.6% | 49.4% |
| Codex | writing | 8 | 3 → 3 | $0.005418 → $0.004195 | 22.6% | 19.3% |
| Claude Code | repairs | 12 | 6 → 6 | $0.013724 → $0.013724 | 0.0% | 0.0% |
| Claude Code | extraction | 8 | 6 → 4 | $0.003449 → $0.005196 | −50.7% | −50.7% |
| Claude Code | classification | 8 | 4 → 4 | $0.005749 → $0.005053 | 12.1% | 18.8% |
| Claude Code | writing | 8 | 4 → 4 | $0.005624 → $0.005657 | −0.6% | −0.5% |

- **Classification.** Codex used 14 → 10 calls. It got a build badge right one more time. Both clients failed the mixed-suite review level in every attempt. A 62.6% estimated saving for Codex with discounted reads fell to 49.4% at full input prices. Claude Code used 14 → 12 calls and stayed at 4 passes. Four projects repeated twice give little evidence about other projects or models.
- **Extraction.** Both clients lost both attempts on the same six-test request. We checked the private replies after scoring. Codex wrapped the correct values in Markdown when the user required a raw JSON object. Claude Code returned JSON with the wrong number of additional passes needed. Neither error earned credit. No answer filter or extra retry was applied.
- **Writing.** Codex lost a pass in the first repeat and gained one in the second. Pooling hides that regression. Claude Code saw the early totals on two attempts and requested another report both times.
- **Repairs.** Neither client received any early totals for repairs. The comparison is inconclusive. Codex saved code passing all ten tests in 10 → 11 attempts, but only 4 → 3 attempts satisfied all requirements. One Early attempt hit the eight-call limit. Claude Code saved ten working fixes and completed six requests in either setup. Differences on these fallback tasks cannot establish an effect of early evidence.

## What the selector actually changed

The [selector](../../../profiles/test-request.mjs) accepts a request and a separately approved local check. It passes no request text, paths or commands to that check. Unclear timing, missing approval, errors and inconsistent counts produce no summary. The experiment uses only fixed synthetic projects. Do not use a text match to grant permission to run repository code. The regular installer does not install this hook.

| Check | Eligible | Recognized | Missed | Controls left alone |
| --- | ---: | ---: | ---: | ---: |
| [Independent requests](intent.json) | 20 | 4 | 16 | 28 / 28 |
| [Repairs](repairs.json) and [other projects](tasks.json) | 12 | 4 | 8 | 6 / 6 |

The selector was fixed before checking these examples. In the independent set it recognized two requests for current results and two for tests before editing. The project set had nine requests for current results and three for tests before editing. It selected one extraction, two classification tasks and one writing task. Both comparisons above include every fallback.

The next table isolates the four selected projects across both repeats for diagnosis. Each setup attempted all eight tasks per client. A recheck means the model saw the full report again before any save. The extra input on the first call was 40–42 tokens for Codex and 42–44 for Claude Code.

| Client | Calls | Passes | Early summaries | One-call finishes with summary | Rechecks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 16 → 8 | 4 → 3 | 8 | 8 | 0 |
| Claude Code | 16 → 14 | 6 → 4 | 8 | 2 | 6 |

## Variation by repeat

Savings in each column use discounted reads / full input. The second round reversed the order of clients, setups and projects.

| Client | Workload | First passes R1 | Savings R1 | First passes R2 | Savings R2 |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 2 → 1 | −67.0% / −77.3% | 2 → 2 | −13.4% / −16.8% |
| Codex | extraction | 2 → 1 | −79.6% / −72.7% | 2 → 1 | −80.3% / −72.8% |
| Codex | classification | 1 → 2 | 75.4% / 66.4% | 2 → 2 | 49.3% / 32.4% |
| Codex | writing | 2 → 1 | −38.3% / −61.7% | 1 → 2 | 59.1% / 59.8% |
| Claude Code | repairs | 3 → 3 | 0.0% / 0.0% | 3 → 3 | 0.0% / 0.0% |
| Claude Code | extraction | 3 → 2 | −50.8% / −50.7% | 3 → 2 | −50.6% / −50.7% |
| Claude Code | classification | 2 → 2 | 12.1% / 18.8% | 2 → 2 | 12.1% / 18.8% |
| Claude Code | writing | 2 → 2 | −0.5% / −0.5% | 2 → 2 | −0.6% / −0.5% |

## How to reproduce the comparison

- The [runner](run.mjs) used Node 24.22.3, Codex CLI 0.177.4 and Claude Code 2.1.351 with Qwen3 4B Instruct on Ollama 0.40.22. Temperature was zero. Each call allowed 2,048 output tokens and a 24,576-token context. Every block of 18 sessions started a cold server with one warm model slot. Each session started in a fresh Git project and isolated client home.
- Eight scripted mock sessions checked both clients and setups. The host wrote a request-bound receipt before launching each client. The native `UserPromptSubmit` hook could read that receipt and its own script. [The adapter](transport.mjs) verified exact delivery before pricing any result. This local Codex model ignores developer messages, so the adapter put only the matched counts in a separate data message before the user request. Claude Code retained its native context. All 72 pairs matched on first input outside the verified summary and non-model identifiers.
- [Test runs](../suite/render.mjs) used a six-test or 55-test companion suite. The mixed suite added one intended failure. Repairs added two public tests of the saved function and had eight hidden tests. A repair required normal completion, all ten cases with input preservation and a passing check after the last save. Three repairs also required a failed check before the first save. An initial result can never verify a later edit.
- Each non-code workload had one self-contained control and three tasks requiring a received result. A failed check can be valid evidence. Scoring required exact typed JSON, the exact label or a majority on each of four writing criteria. Three independent blinded AI reviewers agreed on all criteria across 15 distinct responses.
- All 396 calls had usage records. The price per million tokens was $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. No cache writes occurred. Local setup over 200 uses, including the hook, and local tools had no provider fees. The estimates exclude hardware, energy and offline grading. Ollama issued no bill.
- Cost per success divides spend across all attempts by successful tasks. Savings equal one minus Early cost per success divided by On demand cost per success. Missing usage or no successes leaves that cost undefined. The target is 30% with a 50% stretch goal. Each claim requires at least 30% in both repeats and overall at both prices, no first-pass loss in any subgroup, no loss of working repairs, correct activation timing and verified delivery. Neither client qualified across workloads.

Check the published evidence from a trusted checkout without running a model.

```sh
node eval/agent/early/run.mjs audit
node eval/agent/early/evidence.mjs verify
node --test test/early-protocol.test.mjs test/early-evidence.test.mjs test/early-view.test.mjs
node scripts/export-early.mjs
```

For an independent run, use the versions and model digest in the [plan](plan.json) with Git and a fresh private trial directory. Set `APE_CLAUDE_BIN` if needed. The mock checks the clients without model calls. Only complete pairs of blocks can be resumed.

```sh
node eval/agent/early/run.mjs mock
node eval/agent/early/run.mjs collect
node eval/agent/early/evidence.mjs blind
```

Give each reviewer one `early-review-N.local.json` under `.agent-local/trials/`. Fill only `checks` with four binary digits in rubric order. Run `node eval/agent/early/evidence.mjs replicate` for a private report. Keep private prompts, replies, logs and review forms local. The published record includes only anonymous IDs, run metadata, counts, tool measurements, votes and grades.
