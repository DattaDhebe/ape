# Can a passing test result on save reduce the cost of a verified repair?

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

Use a checkout with Node 24. The offline audit runs only the synthetic fixtures. It checks the pinned sources, initial failures and all reference repairs. The unit tests cover the host callback, receipt timing, matching, prices and missing charges.

```sh
node eval/agent/combined-checks/run.mjs audit
node --test test/passing-save.test.mjs test/combined-checks.test.mjs
```

To replicate, use the exact versions and local model digest in [plan.json](plan.json). Put the pinned Codex binary on PATH, set `APE_CLAUDE_BIN` to the local Claude Code executable and point `OLLAMA_MODELS` at the existing model store. Inspect the [isolated project client](client.mjs) and [tool server](tools.mjs) first. Only use disposable projects and the supplied synthetic cases.

```sh
node eval/agent/combined-checks/run.mjs mock
node eval/agent/combined-checks/run.mjs collect
```

The mock checks use scripted replies in both native clients on a separate project. Collection repeats that check, then starts local inference. Allow several hours. Each block has a private, append-only record under `.agent-local/trials`. The collector refuses to overwrite existing records. Resume only after a complete group of three setups. Never publish raw answers, generated code or local logs.

After collection, run `node eval/agent/combined-checks/report.mjs record` in a separate clean checkout containing your private trial records. This grades the saved repairs, verifies the schedule and writes only the allowed counts, outcomes and tool metadata to `evidence.json` with its digest. Use `verify` for a public offline check or `replay` to regrade the original local records. Preserve the original files if an audit fails.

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
