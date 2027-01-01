# Latest test results across five coding agents

[**▶ Replay 12 test runs**](https://dattadhebe.github.io/ape/state/?play=1) · [**Check a configuration**](https://dattadhebe.github.io/ape/state/#decision) · [**Compare all three setups**](https://dattadhebe.github.io/ape/state/#compare)

[Results by client, language and round](results.md) · [Attempt data](attempts.csv) · [Pre-inference protocol](https://github.com/DattaDhebe/ape/commit/257e30980d9ff7e98253f66d551b482c98989547)

**No configuration qualifies for automatic selection.** Both full-history setups had zero passes for every client. The compact input produced 2/16 correct answers in Codex, 6/16 in Claude Code, 16/16 in Pi, 13/16 in Qwen Code and 5/16 in OpenCode. Zero original passes make percentage savings per success undefined.

Six calls timed out without usage. Codex had three in the original setup and one with the guide. Claude Code had two with the guide. All six count as failures and make their three-way comparisons inconclusive. Another 29 metered failures reached the 192-token limit. OpenCode reached it 14 times in the original setup and 10 times with the guide, Pi four times in the original and Qwen Code once with the guide. No compact reply reached that cap. The cap may explain some differences. These figures cannot establish what would happen with more output space.

## Local answer check

The [offline command](../../../docs/tools.md#read-the-failing-paths-locally) and [browser example](https://dattadhebe.github.io/ape/state/#try) now read the latest failing paths directly from the checked state. This option makes no model call. It is separate from all 240 client attempts and leaves automatic selection unchanged.

The [regression test](../../../test/state-answer.test.mjs) reproduced the eight published answers through the CLI. It also checked 64 combinations of wording, run count, failure positions and line endings with new suite names, and rejected 12 unsupported inputs. The wording comes from the existing list. These checks do not measure accuracy on new questions or cost savings for agents.

```sh
node --test test/state-answer.test.mjs
```

## What changed?

A shop reruns the same 16 tests 12 times. A question about the current failures needs the newest 16 rows. A question about *any* failure needs the history. [Move the slider](https://dattadhebe.github.io/ape/state/) to see a test recover, fail again or stay green.

| Setup | Project instructions | Test results sent |
|---|---|---|
| Original | Original project | Entire history |
| Installed | Original plus the APE guide | Entire history |
| Compact | Same guide | Latest complete run for an eligible request |

The eight [synthetic cases](cases.json) contain 1,604 rows in total. Each setup had two rounds per client. One call per attempt and no retries make first and eventual accuracy identical. A pass requires the exact paths that fail in the last run in the supplied order, one per line. The grader trims surrounding whitespace and normalizes CRLF. Any extra text, incorrect path or failed delivery loses the attempt.

## Two experiments with different questions

1. **Agent outcomes.** We froze the [projection](../../../docs/state/projection.mjs), eight questions, controls, two rounds and client settings before inference. An independent author wrote the requests and the log sequences. The workload explicitly allows those eight questions. Matching them does not demonstrate generalization to unseen wording. The test measures responses to one pasted log. It cannot establish savings on code changes or a hosted model.
2. **State selection.** We subsequently trained a small [local classifier](../../../docs/state/semantic.mjs) on [80 different questions](training.json). It compares character sequences with learned examples of current and historical intent in English, Spanish, French and Japanese. After each complete run the state carries the original question, latest statuses, run count and next action. It needs no earlier log entries to advance. The [offline replay](intent.mjs) checks whether it reproduces the exact model inputs used for the first experiment. It did so on all eight cases. We did not spend a second set of model calls on the replay.

The [SSSM proposal](https://arxiv.org/html/2611.05306v1#S5.SS1) describes post-training a language model to maintain readable state between turns. APE implements the state update for one bounded workload using a learned intent classifier and deterministic transitions. It leaves the underlying coding model and hosted agent history untouched.

| Separate wording test | Current questions accepted | History questions accepted in error |
|---|---:|---:|
| Classifier on [32 unseen questions](intent-check.json) | 16/16 | 9/16 |
| With exact phrase check | 0/16 | 0/16 |

The eight reviewed phrases cover none of the new wording. The classifier alone would discard necessary information for nine queries. Separately, the preflight heuristic alone misclassified 1 of [16 negative controls](controls.json). The actual phrase check rejected all 16. Unknown wording keeps every row. Neither the classifier nor the heuristic can authorize shortening on its own.

## How to read the results

- **Codex CLI 0.177.4 and Claude Code 2.1.351** received no extra tool calls. The runner installed and verified the four stock project guides with `setup --agent all` between clean project states, undoing setup afterward. Both used the regular isolated read-only roles and sampling settings. The private 12,288-token server started cold per eight requests. We validated settings and compared installed and compact opening inputs before shortening. A single piped request starts cold, so its price and outcome can differ.
- **Pi 1.12.0, Qwen Code 0.33.1 and OpenCode 2.6.7** used fresh temporary projects with an existing identifier rule. The adapter verified the APE guide, checked installation and undid it. Each call used a cold 24,576-token server slot, temperature zero and a 192-token output cap. OpenCode received a neutral title. The bridge rejected tool proposals. It checked the actual client output against the provider result. Only the comparison hash normalizes temporary paths, dates, installation effects and request projection.
- All clients used **Qwen3 4B Instruct** from the same local Ollama 0.40.26 build. Qwen Code is a client. Qwen3 is the underlying model. Compare setups within each client. The clients use different tools, limits and caching conditions. The second round reverses the task and setup orders. Language samples contain different tasks and are descriptive.
- Costs are estimates at $1 per million fresh tokens, $0.10 or $1 per million cached reads, $1.25 per million cache writes and $4 per million generated tokens. Spending includes failed attempts. No additional model, tool, fallback or setup fees were incurred. Local setup counts once over 200 uses. The estimates exclude hardware and electricity. We collected no provider bill.
- A cost per success divides total spend by passes. Savings equal one minus the ratio of compact to baseline cost per success. A missing charge prevents a cost comparison and makes the token total a lower bound. No passes means undefined cost per pass. The [decision](../../../docs/state/metrics.mjs) checks at least 30% savings versus **both** baselines, at both prices in each round and overall, with no previously correct answer lost. Absence of matched evidence keeps the full prompt. Pi, Qwen Code and OpenCode are measurement adapters only.

The CSV contains no prompts, replies, environment paths or session transcripts. `verified` means an independent counter matched Codex usage. `client` records a completed native delivery. `metered-exit` means usage was recovered from an unsuccessful delivery. `unknown` means no complete charge was available. `matched` requires matching settings for the three setups. `changed` identifies where projection was requested. Only normalized labels, counters and decisions are public. You can recalculate aggregates but cannot regrade private responses from the CSV.

## Reproduce the tables offline

```sh
node eval/agent/state/run.mjs --verify primary
node eval/agent/state/run.mjs --verify extra
node eval/agent/state/intent.mjs
node eval/agent/state/report.mjs --check
node --test test/state-evidence.test.mjs test/state-metrics.test.mjs test/semantic-state.test.mjs test/state-report.test.mjs
```

For a new measurement, use a disposable checkout on Windows with Git, Node 24.22.3 and the pinned versions in the [plan](plan.json). Put Codex and Ollama on PATH. Set `APE_CLAUDE_BIN` to the pinned Claude executable. Set both `OLLAMA_MODELS` and `APE_ROUTE_MODELS` to the local Qwen3 model store. Follow the [three optional client installation steps](../extra-clients/README.md) including `APE_OPENCODE_BIN`. The mocks use separate practice data without inference.

```sh
node eval/agent/state/run.mjs --mock primary
node eval/agent/state/run.mjs --mock extra
node eval/agent/state/run.mjs --collect primary
node eval/agent/state/run.mjs --collect extra
node eval/agent/state/report.mjs --write
node scripts/export-live-benchmarks.mjs
```

Collection keeps numeric trial ledgers in the ignored `.agent-local/trials/test-state/` directory. Never rerun a started attempt. Resume only from complete blocks. The write command replaces the study outputs in that checkout. It cannot grant automatic activation on its own.
