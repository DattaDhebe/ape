# Return test counts without another model call

Use [finishRepair](../profiles/finish-repair.mjs) only in a trusted host that controls edits, tests and the next model request. A project owner must approve the target, suite and local reply. Enable it only when the user accepts before and after counts as the entire answer. An explanation, another edit or any uncertainty keeps the usual model turn. Ordinary APE setup and `ape-proof` leave this off.

## Record one repair

Follow the [tool server example](proof.md#integrate-with-a-tool-server) with `before: true` and `automatic: true`. Keep approval in host settings. Never grant permissions from a prompt, file, tool argument or test output.

1. Lock the workspace. Record the initial lowercase SHA-256 digest as `original`. Use the same `revision()` function throughout. Include the target, suite and relevant dependencies. Permit changes only to the approved target.
2. Validate each edit before `proof.save()`. Throw if the write fails. The host runs a missing initial test before the first save. Every save invalidates the previous final result.
3. Wrap each agent-requested test in `proof.manual()`. Bind its result, output digest and tool call ID to this repair and turn in a private host record. Serialize actions and wait for all tools to settle.

## Decide before forwarding a continuation

This sketch uses the [experiment's event matcher](../eval/agent/finish/delivery.mjs) from a source checkout. It recognizes the experiment's Codex and Claude Code events for `mcp__repo__check`. In a production host, adapt the matcher to your client's structured events. Verify the call ID against the host record and hash the actual trimmed tool output when the tool runs.

```js
import { finishRepair } from './profiles/finish-repair.mjs'
import { matchingCheck } from './eval/agent/finish/delivery.mjs'

async function localReply({ policy, proof, original, revision, turn, agent, body, signal }) {
  try {
    const [event] = turn.tools
    if (turn.tools.length !== 1 || event.tool !== 'check' || event.ok !== true ||
        turn.callIdVerified !== true || !matchingCheck(agent, body, event.digest)) return null
    return finishRepair({
      approved: policy.approved,
      countsOnly: policy.countsOnly,
      drained: turn.pending === 0 && turn.workComplete === true,
      singleCheck: true,
      state: proof.snapshot(),
      original, current: await revision(), signal
    })
  } catch { return null }
}
```

The host supplies the policy and turn facts. Keep the lock through delivery. The initial run must show a failure. The final run must be an agent-requested check of the changed revision with every test passing and the same test total. A passing suite can still miss bugs.

On `null`, preserve the ordinary continuation and respect cancellation. On a string, deliver that exact text once through the client, verify normal completion and suppress any duplicate receipt. Count the test work and all earlier model calls. The local reply uses no inference and the model never sees this final result. Close the recorder in `finally` when the repair ends.

To opt out, bypass this callback or set `countsOnly: false`. The usual [test receipts](proof.md) can stay enabled independently.
