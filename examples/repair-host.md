# See test results while editing

Try a reminder settings change in memory. The practice server offers one file, two integer settings and two tests. It cannot open your project files or run a command. Each new server process starts the exercise from scratch.

## Try it without an agent

From a checkout with Node.js 22 or 24, run `node examples/repair-host.mjs`. To try the GitHub package with Git and npm, run

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice
```

The preview reads the settings, changes the interval and shows the test counts that would travel with those two results.

```text
{"minutes":10,"repeats":3}
Project tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Saved.
Project tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.
```

## Connect a coding agent

Use a fresh practice session. Add a local stdio MCP server called `ape-practice` to a client that supports it. Choose `node` as the command and supply the absolute path to [repair-host.mjs](repair-host.mjs) and `--stdio` as two separate arguments. For clients with an `mcpServers` configuration, the entry looks like this after substituting your checkout path.

```json
{
  "mcpServers": {
    "ape-practice": {
      "command": "node",
      "args": ["/absolute/path/to/ape/examples/repair-host.mjs", "--stdio"]
    }
  }
}
```

Use the three practice tools in an empty workspace. Disable unrelated tools for this exercise. Ask in your own words, for example

> Change the reminder interval to 15 minutes and keep the repeat count. Check the result.

Look for two passes on the save. A successful save can still have failing tests. If your agent runs the tests before opening the file, that run replaces the automatic check on first read. For a comparison, start another fresh session with `--manual` in place of `--stdio`. The agent can still run `check` and gets the same manual result. Stop the server and remove the entry to undo the exercise.

## Check the starting settings once

Use `--initial` in place of `--stdio` in the [practice server configuration](#connect-a-coding-agent). Ask the agent to confirm a failing test before changing the interval, then check the saved settings. To see the sequence without an agent, run `node examples/repair-host.mjs --preview-initial` or use the GitHub package.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-initial
```

```text
{"minutes":10,"repeats":3}
Project tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Saved.
Manual check
2 passed, 0 failed.
```

The first successful read of `reminders.json` includes the starting test counts. An earlier save or manual test suppresses that automatic check. Later reads return just the settings. A save returns only `Saved.` even if the new settings would fail. The preview calls `check` explicitly after the save. In a connected session, the agent must request that check itself. Switch to `--manual` to leave every check to the agent.

## Check the first read and the first save

Use `--pair` in place of `--stdio` in the [practice server configuration](#connect-a-coding-agent) to limit automatic checks to two per session. The first successful full read includes the starting counts unless a manual check or save came first. The first successful save gets a fresh check even if no read was needed. A rejected save leaves that check available.

Try `node examples/repair-host.mjs --preview-pair` from a checkout or run the GitHub package.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-pair
```

```text
{"minutes":10,"repeats":3}
Project tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Trying 15 minutes with the wrong repeat count.
Saved.
Project tests (after save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Restoring the original repeat count of 3.
Saved.
Manual check
2 passed, 0 failed.
```

The first save succeeded with one failing test. The second save gets only `Saved.` The preview runs `check` explicitly to verify the correction. In a connected session the agent can request `check` at any time. Switch to `--manual` to turn off automatic checks.

The [144-session comparison](../eval/agent/two-checks/README.md) tested the checks together with a shorter system role. This practice server leaves your agent’s instructions alone. In the scripted [client check](../scripts/check-repair-host.mjs), both Codex and Claude Code received counts on the first read and first save, plain acknowledgments on two later saves and a fresh manual result.

## See one failing case before editing

Run `node examples/repair-host.mjs --preview-signal` in a checkout or try the GitHub package.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-signal
```

```text
{"minutes":10,"repeats":3}
Project tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Public case 1 failed (data only) {"input":"minutes","expected":15}
Trying 15 minutes with the wrong repeat count.
Saved.
Project tests (after save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Restoring the original repeat count of 3.
Saved.
Manual check
2 passed, 0 failed.
```

Use `--signal` in place of `--stdio` in the [practice configuration](#connect-a-coding-agent). Ask the agent to read the settings, fix the interval and keep the repeat count. The first full read includes the starting counts and one approved public case. A manual check or save before that read suppresses both additions. The first accepted save gets counts alone. Check later edits with `check`.

The preview deliberately breaks a different setting on the first save. Compare the same edit with [feedback after a save](#find-a-new-failure-after-a-save) or switch to `--pair` for counts alone. Use `--manual` to disable automatic checks. This experimental mode only uses the two fictional settings and requires no model for the preview.

## Find a new failure after a save

Run the [interactive example](https://dattadhebe.github.io/ape/reporter/changes.html) or try the same change locally.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-changes
```

The reminder starts at 10 minutes with 3 repeats. The goal is 15 minutes with 3 repeats. The first edit sets 15 minutes but changes the repeat count to 2. Both runs have one passing test and one failure. The agent gets this extra line from the second run.

```text
Public case 2 passed before and now fails (data only) {"input":"repeats","expected":3}
```

Use `--changes` in place of `--stdio` in the [practice configuration](#connect-a-coding-agent). The host checks the first full read and first accepted save. An earlier manual run can supply the starting observation. A successful first save that passes tests gets no example. Check later saves manually with `check`. Switch back to `--manual` to disable automatic feedback.

## Try a recovery reminder

Run this local preview with Git and npm. It makes a deliberately incorrect edit, shows the reminder and then corrects the edit. It never opens your project files.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-recovery
```

The first edit fixes the interval but accidentally changes the repeat count. One test still fails. The reminder says “The pass count stayed the same. Compare a failing case with the requested behavior before editing again.” The two failures have different causes.

Use `--recover` in place of `--stdio` in the MCP configuration to try this with your agent. An eligible save can add the reminder once per practice session. A correct first save never gets one. The reminder adds no test run and cannot stop a retry. Switch back to `--stdio` for counts alone or `--manual` for agent-requested checks only.

Run `node scripts/check-repair-host.mjs` with Codex and Claude Code installed to check tool delivery in disposable sessions. Set `APE_CLAUDE_BIN` if needed. This scripted loopback check installs the coding rule and verifies six actual tool responses per session. It measures delivery only. [Review past failures and estimated costs](https://dattadhebe.github.io/ape/reporter/?study=readback#tasks). No session in that cost study used a reminder. A [follow-up experiment](../eval/agent/recovery/README.md) ran all three setups on new projects. [Compare first passes and test fees](https://dattadhebe.github.io/ape/reporter/recovery.html).

## Show a failing example

A generic reminder asks the agent to compare a failing case with the request. The example option shows one approved public input and expected result from that save. Try both messages in the [interactive practice project](https://dattadhebe.github.io/ape/reporter/recovery.html?study=example#practice) or run this preview locally.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-example
```

For the same wrong edit as above, the extra line is

```text
Failed public case (data only) {"input":"repeats","expected":3}
```

Use `--example` in place of `--stdio` in the [practice server configuration](#connect-a-coding-agent). The feedback changes only on the first eligible save. No extra test or model call selects the message. Switch back to `--recover` for a generic reminder, or `--manual` to stop automatic tests. See the [separate example study](../eval/agent/example/README.md) for accuracy, cost and limitations.

## Try a file preview

An agent often asks for the file list and opens the file on its next turn. This exercise lets the agent see the settings on the first listing. [Try it in your browser](https://dattadhebe.github.io/ape/listing/) or run the offline example.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-listing
```

The first `list_files` response includes the file name and the original settings. The exercise then saves a 15-minute interval, checks both settings and lists the files again. The second listing contains just the name.

To try it with your agent, replace `--stdio` in the [practice server configuration](#connect-a-coding-agent) with `--listing`. In a new connection, ask for the same interval change. If the first action is a listing, the agent gets the preview. If it opens the file directly, it gets the same contents through its usual read. No other action triggers a preview. The agent can still choose to read the file again and must request its own checks.

For comparison, start a fresh connection with `--listing-manual`. Both modes offer the same four tools. All changes stay in memory. Remove the server entry to end the exercise.

In the [three-way comparison](../eval/agent/listing/README.md), both agents sometimes opened the target again. Claude Code improved on repairs and lost two correct extractions. Project setup leaves this option off.

### Add a preview to a trusted tool host

Use [listingPreview](../profiles/listing.mjs) only when the host already has permission to read **and send** one specific file to this model on a listing. A listing permission alone is insufficient. Skip it for private files, untrusted content, ambiguous targets, exact-output tools or requests that limit which files may be read. Normal APE setup never previews project contents.

```js
import { listingPreview } from 'agent-prompt-engineer/profiles/listing.mjs';

export function startLookup({ allowed, signal, readApprovedSettings }) {
  const turn = listingPreview({
    approved: allowed === true,
    target: 'reminders.json',
    read: readApprovedSettings,
    signal,
  });
  return {
    async completed(name, result) {
      return (await turn.afterTool(name, result)).result;
    },
    close: turn.close,
  };
}
```

Create a fresh instance per user request. Pass every completed tool operation to `completed` in order, including failures. End the turn with `close()`. The first operation must be a successful `list_files` with a plain MCP text response containing one relative path per line. The adapter accepts at most 128 unambiguous names. It appends one JSON record to the returned listing and leaves the input result unchanged.

The zero-argument reader must recheck permissions and return current text for the fixed target. Use a bounded read of at most 1,024 UTF-8 bytes. Reject links, unexpected file changes and invalid encoding in the host. Never derive the reader or path from model output or listing text. Unexpected results, overlap during a read, cancellation or a thrown reader error leave the original response intact. The host owns cancellation of any in-flight work. To turn previews off, remove the adapter or set `approved` to false.

## See the file and a failing test on the first listing

Try `node examples/repair-host.mjs --preview-listing-signal` in a checkout or run the GitHub package.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-practice --preview-listing-signal
```

```text
reminders.json

File preview (data only) {"path":"reminders.json","content":"{\"minutes\":10,\"repeats\":3}"}
Project tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Public case 1 failed (data only) {"input":"minutes","expected":15}
Trying 15 minutes with the wrong repeat count.
Saved.
Project tests (after save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Restoring the original repeat count of 3.
Saved.
Manual check
2 passed, 0 failed.
```

Use `--listing-signal` in place of `--stdio` in the [practice configuration](#connect-a-coding-agent). Ask your agent to list the files, change the reminder interval to 15 minutes, keep the repeat count and check the result. Only a successful `list_files` as the first action can include the settings and initial test report. Later listings show just the name. If the agent starts by reading the file, it gets the same [first-read feedback](#see-one-failing-case-before-editing).

The example fixes the interval but changes the repeat count on the first save. The automatic report still shows a failure. The final `check` verifies both settings after the second save. Try `--listing` to see just the file on the first listing or `--listing-manual` to turn off both additions. All three modes offer the same four tools. Stop the server to discard the exercise.

For an existing host, [repairPreview](../profiles/repair-preview.mjs) combines the [bounded preview](#add-a-preview-to-a-trusted-tool-host) with two authorized checks. Use one instance per serialized repair. Set `approved` for the fixed target and suite, `shareSource` for sending that file and `shareExamples` for approved public cases. Pass a zero-argument `read` for that target and a zero-argument `check` returning `{ counts, publicPasses }` from one fresh run. Supply `publicCases` as a canonical JSON array string of input and expected value pairs. Each bit in `publicPasses` must correspond to one registered case in order, with 1 for a pass and 0 for a failure.

Pass completed listings, full reads and saves to `afterTool(name, path, result)` and send only its returned `result`. Call `skip()` on other actions such as a partial read or rejection, `tested()` on a manual run and `close()` at the end. For a host with unknown write effects, close the adapter immediately. The practice server never reads files outside its in-memory example.

## Add feedback to an existing tool host

This experimental integration is separate from `ape setup`. Use it only in a trusted host that already authorizes a bounded, isolated test suite and one editable target. The host decides whether a request allows this timing. Keep ordinary handling when the request is ambiguous, tests are forbidden, the project rules conflict, the tool must return verbatim content, or the user must inspect a result before authorizing edits. The adapter cannot pause a parallel edit or force an agent to read the file.

Install APE as a dependency in the **host**, then create one instance per approved repair. A checkout can use a relative import of [repair-feedback.mjs](../profiles/repair-feedback.mjs) instead.

```sh
npm install --ignore-scripts DattaDhebe/ape
```

```js
import { repairFeedback } from 'agent-prompt-engineer/profiles/repair-feedback.mjs';

export function startRepair({ approved, target, runApprovedSuite }) {
  const turn = repairFeedback({ approved, target, check: runApprovedSuite });
  return {
    async completed({ name, canonicalPath, result, ranApprovedSuite }) {
      if (ranApprovedSuite) turn.tested();
      const response = await turn.afterTool(name, canonicalPath, result);
      return response.result;
    },
    close: turn.close,
  };
}
```

- Supply `approved: true` only when both running the suite on the first read and rerunning after every save are independently permitted. Use an exact canonical project-relative path with forward slashes. Keep the runner, paths, timeouts, permissions and sandbox under host control. Never construct commands from agent input.
- Serialize operations. Call `completed` from the host with the actual result after the operation finishes. Only a confirmed successful `read_file` or `write_file` on the authorized target should have `isError: false`. The adapter accepts a plain `{ content: [{ type: 'text', text }], isError: false }` result. Other formats pass through unchanged. An ambiguous write result stops feedback.
- The zero-argument runner checks current state and returns exactly `{ total, passed, failed, skipped, cancelled, todo }` with nonnegative integer counts that sum to a positive total. A failing test is a normal result. A thrown runner error or invalid counts disable feedback for the turn. A host that already ran the suite sets `ranApprovedSuite` even if tests failed.
- Keep the original tool result for local edits and send the returned result to the agent. By default only counts and status are appended. The original result may already contain private data. Continue to apply your existing privacy controls.
- To try the experimental reminder, add `recovery: true` to the options only when the same tests run throughout the turn. Use `turn.tested(counts)` after manual runs to supply the same six verified counts. Calling `tested()` without counts clears the comparison. A save can trigger the reminder only when two adjacent checks failed, the total stayed the same, no tests were skipped, cancelled or marked TODO and the number passing stayed flat or fell. Identical totals cannot prove the suite stayed the same. Close the instance if test membership or permissions change.
- Call `close()` at the end of the turn or on cancellation. The host owns cancellation of any work already in progress. To disable the integration, omit it and return the original tool results.

The [455-call comparison](../eval/agent/readback/README.md) measured the underlying [check policy](../profiles/repair-checks.mjs) in synthetic projects. Neither client cleared the cost and accuracy checks. [Try different test fees](https://dattadhebe.github.io/ape/reporter/?study=readback#tasks) before deciding whether to evaluate the policy on your own runner.

### Limit automatic feedback to the starting state

For the [first-read exercise](#check-the-starting-settings-once), use [repairTurn](../profiles/repair-turn.mjs) in place of `repairFeedback` in the integration above. Choose this mode only when the host authorizes running the fixed suite once on the starting files and sharing the counts.

```js
import { repairTurn } from 'agent-prompt-engineer/profiles/repair-turn.mjs';

const turn = repairTurn({ mode: 'initial', approved, target, check: runApprovedSuite });
```

Send completed operations in order. Call `turn.tested()` after a manual run even if tests failed. A write or manual check ends automatic feedback. Close the turn if another operation could have changed the files. When a failure must be confirmed before editing, wait for the agent to receive the read result before permitting a save. Use a fresh check on the final version to verify the fix.

### Limit automatic checks to the first read and first save

For the [two-check exercise](#check-the-first-read-and-the-first-save), use [pairedChecks](../profiles/paired-checks.mjs) in place of `repairFeedback` in the integration above. Approve both timings and the sharing of test counts before starting.

```js
import { pairedChecks } from 'agent-prompt-engineer/profiles/paired-checks.mjs';

const turn = pairedChecks({ approved, target, check: runApprovedSuite, signal });
```

Report only complete file reads as `read_file`. Set `isError: false` on a `write_file` result only after confirming the save. Call `turn.tested()` after every manual run, including failures. The adapter never reuses those counts. An unknown operation, a write outside the approved target, an ambiguous save result, overlapping calls or cancellation stops feedback. Close the turn on external changes and at the end of the request. The host remains responsible for stopping any test already running.

### Compare individual results from a fixed suite

Use [checkChanges](../profiles/check-changes.mjs) with the same host responsibilities as the two-check adapter. The host must authorize each example for sharing, fix the case order before the request and supply actual outcomes from one completed run of that exact suite. Keep the runner and test definitions outside the agent's writable files.

```js
import { checkChanges } from 'agent-prompt-engineer/profiles/check-changes.mjs';

const turn = checkChanges({
  approved, target, signal, shareExamples,
  publicCases: JSON.stringify([
    { input: 'minutes', expected: 15 },
    { input: 'repeats', expected: 3 },
  ]),
  check: runApprovedSuite,
});
```

`runApprovedSuite()` returns e.g. `{ counts, publicPasses: '01' }` with the six integer counts described above. Each digit reports one registered case in order, 1 for passing and 0 for failing. Pass the same shape to `turn.tested(run)` after a manual run. Report a manual run once. Calling `tested()` with no record discards any earlier comparison. Close the turn if the suite, project state or permissions change.

On a failed first save, the adapter prefers the first newly failing public case. Otherwise it uses the first public failure. It never calls a model, includes raw observed values or sends private test names. A missing earlier run allows a current failure example without any claim of a change. Invalid example registrations, incomplete counts or inconsistent case results suppress the example. Never register private data even if it passes the format checks.

### Show the starting failure on a full read

For the [first-read example](#see-one-failing-case-before-editing), use [firstFailure](../profiles/first-failure.mjs) with the same fixed public cases, runner result and permissions as `checkChanges` above.

```js
import { firstFailure } from 'agent-prompt-engineer/profiles/first-failure.mjs';

const turn = firstFailure({
  approved, target, signal, shareExamples, publicCases, check: runApprovedSuite,
});
```

Only the host may authorize the two check timings and sharing the reviewed examples. Report the complete target read after it succeeds. Never pass a partial read as `read_file`. Use the returned tool result for delivery. Report manual checks with `turn.tested()`, including failed runs. The first accepted save gets fresh counts even if the agent skipped the read. The adapter never sends an example on a save. Close the instance when the request ends or permissions change.

### Supply an approved public case

The [host adapter](../profiles/repair-turn.mjs) also supports a public example. It uses the same `afterTool`, `tested` and `close` interface. Build the list from reviewed public fixtures before the turn. Keep it outside model control. Only set `shareExamples` when sending those specific inputs and expected results to the configured model is allowed.

```js
import { repairTurn } from 'agent-prompt-engineer/profiles/repair-turn.mjs';

export function startExample({ target, approved, shareExamples, runApprovedSuite, signal }) {
  return repairTurn({
    mode: 'example', target, approved, shareExamples, signal,
    examples: ['{"input":"minutes","expected":15}', '{"input":"repeats","expected":3}'],
    async check() {
      const { counts, minutesFailed, repeatsFailed } = await runApprovedSuite();
      const failedCase = minutesFailed === true ? 1 : repeatsFailed === true ? 2 : null;
      return { counts, failedCase };
    },
  });
}
```

- Use a single fixed suite and the same **one-based ordering** in the reviewed list and the runner. Obtain the failure flags and the six counts from one fresh, completed run against the saved version. The host must verify this association. Setting `shareExamples: true` approves the entire list. Leave unapproved values out of the list. Use `null` for an uncertain result or a failure outside the list. Never populate the list or index from model text, hidden tests, arbitrary output or exception messages.
- Provide at most 64 distinct canonical JSON strings. Each must have exactly `input` then `expected`, at most 256 bytes, with small literal values. Safe integers, booleans, null, short identifiers and small arrays or records are supported. An invalid entry disables example sharing for the turn. Even valid identifiers and numbers can be private. Review every value.
- Supply `turn.tested(counts)` on manual runs, and send only `(await turn.afterTool(name, path, result)).result` through the tool connection. A selected example replaces the generic reminder. If sharing is disabled or the selection is invalid, the one generic reminder is used up on that save. To disable automatic tests omit the integration.
- Pass an optional `AbortSignal` to stop feedback on cancellation and call `turn.close()` at the end of the turn. The host remains responsible for stopping the runner and suppressing delivery of any cancelled tool operation.
- To switch to `mode: 'reminder'` or the default `mode: 'counts'`, use a `check` callback returning the six counts directly as in the first integration. These modes never include examples.
