# Can a passing test result on save reduce the cost of a verified repair?

[Compare the 72 sessions](https://dattadhebe.github.io/ape/reporter/combined-checks.html) · [Results by round and language](results.md) · [Attempt CSV](../../../docs/reporter/combined-checks.csv) · [Anonymized usage and grades](evidence.json)

**Both agents made fewer calls with automatic checks. Neither consistently saved 30% per verified repair.** In 72 native sessions on local Qwen3 4B Instruct, the meter recorded all 373 calls. We counted one early exit and two sessions that reached the call limit as failures.

| Client and setup | Verified / 12 | Working / 12 | Model calls | Total tokens | Estimated USD per verified repair | Savings at 10% read price | At full price |
|---|---:|---:|---:|---:|---:|---:|---:|
| Codex manual | 7 | 10 | 67 | 408,610 | $0.0145939 | — | — |
| Codex on save | 9 | 11 | 57 | 348,509 | $0.0108679 | 25.53% | 32.40% |
| Codex read + save | 7 | 7 | 61 | 375,763 | $0.0146681 | −0.51% | 6.59% |
| Claude Code manual | 6 | 11 | 69 | 201,847 | $0.0158893 | — | — |
| Claude Code on save | 6 | 11 | 58 | 165,716 | $0.0146907 | 7.54% | 16.11% |
| Claude Code read + save | 9 | 11 | 61 | 178,559 | $0.0106126 | 33.21% | 39.32% |

The dollar column uses discounted reads. Each comparison starts from the same client's manual runs. A negative saving means higher cost.

**Why fewer tokens could cost more.** The [opening call costs](results.md#where-spending-changed) matched across setups in each round. During the first Codex round, save reports reduced follow-up calls from 29 to 24 but output grew from 5,012 to 7,136 tokens. With discounted input, that extra output more than offset the reduction in cache reads. At full input price, the same round saved 8.54% per verified repair.

### Which repairs changed?

**Codex** with reports on save gained three verified deliveries and lost one. Estimated cost per success rose 10.38% in round one and fell 51.98% in round two. Both gains on tasks requiring a starting failure came from project 01. Without that project the total changed from seven verified repairs to seven and unit cost rose 2.23%. Adding reports on read lost three verified repairs that required only a final test.

**Claude Code** with reports on save kept exactly the same verified repairs and working files. It used 11 fewer model calls but ran five additional local suites. With both reports, verified repairs increased from six to nine across the two rounds. The agent saw the required starting failure on four attempts instead of one. The number of working files stayed at 11. Cost per success fell 67.35% in round one and rose 21.29% in round two. Project 06 gained a verified repair in round one and lost it in round two.

For the three projects that explicitly required checking a failure before editing, Codex with reports on save improved from 2 to 4 verified repairs out of 6. It saved 60.09% at the discounted read rate. That small subgroup needs new projects for replication. Among the other three projects it stayed at 5 of 6 with one changed pass in each direction and cost 15.18% more. The first result cannot justify applying the rule to every repair.

## Experiment

[Protocol frozen before inference](https://github.com/DattaDhebe/ape/blob/e788f1cbc663370ed5b9751869e7780331660a6b/eval/agent/combined-checks/plan.json) · [First three projects](set-a.json) · [Next three projects](set-b.json) · [Optional host callback](../../../profiles/passing-save.mjs)

The [earlier suggestion trial](../patch-search/README.md) found working repairs that missed a requested test result. [Automatic feedback on every save](../readback/README.md) also changed how agents handled unsuccessful edits. This experiment asks whether the agent can skip a separate test request after a successful edit while keeping the same response after an unsuccessful one.

## Three setups

| Setup | On the first full read of the target | After each successful save |
|---|---|---|
| Manual | Return the file | Acknowledge the save |
| On save | Return the file | Run the public suite. Include a count only on a full pass |
| Read + save | Include the starting failure count unless already tested or saved | Same as On save |

The user asks for a repair and tests in ordinary language. A trusted local host has already authorized the exact file, isolated runner and suite. All setups use the same client instructions and five project tools. The agent can request the full public test output at any time. A failed automatic run after a save still counts as work. The host leaves the acknowledgment unchanged and never decides to end the session.

This is a test of local tool behavior. It does not measure standard APE installation. Regular setup leaves both experiments off.

## How a repair earns credit

1. Each attempt starts with a new Git project. The original function fails one of two focused examples and one of three regression examples. Four smoke tests check the fixture. Neither the client nor its project tools can access the eight additional grading cases or the reference change.
2. **Working** requires a saved change that passes all 13 behavior cases without modifying inputs. Passing the nine public checks alone is insufficient. A separate grader runs the five public examples and eight held back from the agent.
3. **Verified** also requires normal completion and receipt of a passing report on the last saved version. Projects 01, 03 and 05 explicitly require a failure before editing. A failed test must reach the model by the call proposing its first edit, even if the write is rejected. A check batched with that edit comes too late.
4. Match each tool name and response digest to a subsequent metered model input. A report attached to a save verifies only that version. When several responses match, require all of them to arrive and use the latest first observation. A claim in a final reply cannot replace evidence. The study does not grade the wording of that reply.

Each client attempts six projects twice per setup. The 72 fresh sessions each permit up to eight model calls, including internal corrections. There is no second attempt, so first and eventual scores coincide. An incomplete session counts as a failure. An unknown charge invalidates the affected cost comparison, and the next session starts cold. No task is rerun to replace a failure.

Both English requests involve collapsing consecutive duplicates. Treat the six projects as five distinct repair patterns. Keep both English projects in the primary result. Check sensitivity by omitting each separately. There are too few distinct cases to infer a language effect.

## Cost and accuracy

Each block of six starts with an empty model cache. Within a block the same local server retains one cache slot. The second round reverses project, client and setup order. The collector matches initial inputs across all three setups for each client, task and round. It pins the local Qwen3 4B Instruct model, Ollama version, client versions, project rules, tool definitions and reasoning settings.

Estimate spend from all metered calls at $1 per million fresh input tokens, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Reprice all input at $1 as a separate comparison. Count the one-time setup over 200 uses and all local tools at zero provider charges. Test output already included in model inputs is counted once. The local model issues no bill. Exclude hardware, electricity, elapsed time and grading costs.

Divide total spend, including failures, by verified repairs. Zero successes leave the unit cost undefined. For each comparison report 1 − new unit cost ÷ original unit cost. Check the 30% target and 50% stretch goal against matched accuracy in each client and round. Any lost working or verified repair, conflicting rounds or undefined price blocks a recommendation. A successful pilot would still need independent replication on other workloads.

## Reproduce

Use a checkout with Node 24. The offline audit runs only the synthetic fixtures. It checks the pinned sources, initial failures and all reference repairs. The verifier checks the anonymized records, receipt chronology and prices. Regrading generated code requires the original local records.

```sh
node eval/agent/combined-checks/run.mjs audit
node eval/agent/combined-checks/report.mjs verify
node scripts/export-combined-checks.mjs
node --test test/passing-save.test.mjs test/combined-checks*.test.mjs
```

To replicate, use the exact versions and local model digest in [plan.json](plan.json). Put the pinned Codex binary on PATH, set `APE_CLAUDE_BIN` to the local Claude Code executable and point `OLLAMA_MODELS` at the existing model store. Inspect the [isolated project client](client.mjs) and [tool server](tools.mjs) first. Only use disposable projects and the supplied synthetic cases.

```sh
node eval/agent/combined-checks/run.mjs mock
node eval/agent/combined-checks/run.mjs collect
```

The mock checks use scripted replies in both native clients on a separate project. Collection repeats that check, then starts local inference. Allow several hours. Each block has a private, append-only record under `.agent-local/trials`. The collector refuses to overwrite existing records. Resume only after a complete group of three setups. Never publish raw answers, generated code or local logs.

For a new replication, use the [pre-results checkout](https://github.com/DattaDhebe/ape/tree/ba2b584568418a8b65f219d565dc8ed8dcbfdb02) for collection and recording. Run `node eval/agent/combined-checks/report.mjs record` after collection. This grades saved repairs, verifies the schedule and writes only allowed counts, outcomes and tool metadata to `evidence.json` with its digest. It refuses to replace existing results. Use `replay` to regrade with the original private records.

## Using the optional callback

The [callback](../../../profiles/passing-save.mjs) is for trusted integrations that serialize authorized saves, run a fixed suite on an immutable snapshot and can identify the version of the whole tested project. The host supplies the revision and expected number of checks. Do not infer permission from a prompt. Wait for the callback before returning the normal write acknowledgment.

```js
import { passingSave } from './profiles/passing-save.mjs';

const receipt = passingSave({
  approved: host.canRunIsolatedTests,
  total: host.expectedTests,
  revision: () => host.projectSha256(),
  check: () => host.runApprovedSuite(),
});

async function acknowledge(saved) {
  if (!saved.ok) return saved.message;
  const line = await receipt.afterSave(saved.projectSha256);
  return line ? saved.message + '\n' + line : saved.message;
}
```

Return exactly six integer counts from the runner, named `total`, `passed`, `failed`, `skipped`, `cancelled` and `todo`. A skipped, failed, partial or stale result cannot produce a pass. Keep manual testing available. Call `receipt.close()` when the task ends. Remove the callback to restore ordinary behavior.
