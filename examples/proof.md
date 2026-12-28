# Get test results with a repair

If you ask a coding agent to fix a bug, you may want proof that the test failed before the change and passed afterward. APE can run a test locally and print its counts alongside the agent’s reply. It never adds those counts to the request. Ordinary project setup leaves this option off.

[Try the reminder exercise in your browser](https://dattadhebe.github.io/ape/reporter/proof.html) or run the same exercise with Node.js 22 or 24 and Git.

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof
```

Two checks run in memory. The first fails on the original reminder interval. The last passes after the change. Add `--fail` to break the repeat count, or `--manual` to see what happens when the simulated agent requests both tests. Once downloaded, the exercise uses no network, project files or model.

## Wrap one foreground agent

**Use a trusted, disposable Git checkout.** Review the program, the test and everything it loads, including the code the agent will edit. The program inherits your terminal and environment. Tests execute local code with your permissions, even when run with a reduced environment. Use a separate sandbox for untrusted changes. Keep other writers out of the checkout. APE neither restricts what the program changes nor reverts the edit.

For a small example, copy [the Save button folder](save-button) from an APE checkout into a new directory. From the root of the APE checkout you can use the following commands. Choose an unused destination.

```sh
node -e "require('node:fs').cpSync('examples/save-button','../ape-save-demo',{recursive:true,force:false,errorOnExist:true})"
cd ../ape-save-demo
git init
node check.mjs
```

The original double-click sends two requests. The last command should fail. From this new Git root, **preview** the program you normally run. Choose one example. The part after `--` goes to your agent. APE leaves the arguments unchanged.

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs --test suite.mjs --before -- codex exec "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."
```

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs --test suite.mjs --before -- claude -p "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."
```

The preview shows the resolved executable and hides the arguments. To authorize the run, replace `--before --` with `--before --yes --`. Use your usual agent permissions. The agent needs permission to edit the target. Agent calls may use your provider account or incur charges. For another CLI, replace everything after `--` with a trusted foreground executable and its arguments. On Windows use a native `.exe`. An npm `.cmd` shim, shell expression or script inside this checkout will not work.

The wrapper runs [suite.mjs](save-button/suite.mjs), which groups the Save button assertions into one Node test. A successful edit produces two lines on standard error.

```text
Host · Project tests (before save) FAIL. 1 total, 0 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Host · Project tests (after save) PASS. 1 total, 1 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.
```

- For your own project, replace the file paths and request. Use ordinary unlinked files up to 4 MiB in a standard Git root. Use forward slashes, exact capitalization and simple names. Git must see every named file. Choose distinct `.js`, `.mjs` or `.cjs` suites with registered Node tests.
- Omit `--before` for a final check only. With `--before`, an unreadable result blocks launch. A passing starting suite is allowed. Check the first line yourself if reproducing a bug matters.
- APE starts the final test only when the program exits successfully, the target bytes change and the named tests and guards stay unchanged at checkpoints. Imported helpers must be named with `--guard` to be checked. Other dependencies and intermediate edits are outside that check.
- The default wrapper uses `node --test --test-reporter=tap --test-timeout=20000 -- FILE` with a 30-second process limit and a 1 MiB combined output limit per test run. It suppresses test output except the counts. Cancellation stops the direct child. Descendant processes can outlive it.
- A verified final pass exits 0. Missing evidence, failed or incomplete tests, changed test totals or no change exit 1. Invalid setup exits 2. The wrapper passes through a nonzero program exit. Review the diff and run the full suite before merging.

The wrapper sees the process start and exit. It cannot see tests the agent ran on its own, so it can duplicate them. It makes no claim about what the model saw. The [comparison](../eval/agent/boundary/README.md) measures a host with direct access to edit and test tools. Its cost results apply to that integration only.

## Require a failing test before launch

Use this option for a reproducible repair. If you need the agent to investigate a bug that has no failing test yet, keep `--before`. A passing suite can miss the bug.

1. Copy the [full example](save-button) from the current repository as described above. The shorter browser exercise omits the extra suites. Review [all.mjs](save-button/all.mjs), both suites and their helper. Run `node --test all.mjs` in the disposable project. The original has **two failures out of four**.
2. Preview one command. [Choose the suite and client in the browser](https://dattadhebe.github.io/ape/reporter/proof.html#launch) or copy a line below. The preview runs neither the tests nor the agent.
3. After reviewing the paths and permissions, insert `--yes` immediately before `--`. The trusted program and tests can change local files. Review the diff even if verification fails.

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs --test all.mjs --require-failure --guard suite.mjs --guard regression.mjs --guard check.mjs -- codex exec "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."
```

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs --test all.mjs --require-failure --guard suite.mjs --guard regression.mjs --guard check.mjs -- claude -p "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."
```

`--require-failure` includes the starting run. APE looks for a failing Node assertion inside a registered test. It requires complete counts from the Node test runner and the TAP report. A green suite, ordinary exception, incomplete run, skipped test or missing evidence stops the launch with exit 1. A refusal leaves the request unresolved. Check the suite and reproduce the bug before trying again.

After a successful program exit and a changed target, the same registered tests must pass. APE compares names, types, paths, source locations, nesting and order. A changed set fails verification even if the total stayed the same. Use one `--guard PATH` per helper or fixture, with or without strict mode. APE checks file identity, metadata and contents at checkpoints. This cannot detect every intermediate change, prove which assertions ran or guarantee test coverage.

**Which tests should run first?** The combined `all.mjs` runs all four cases before and after. Using `--test suite.mjs --regression regression.mjs` runs only one case before launch. If it passes, strict mode stops without running the other three. [See how often each strategy missed a defect](../eval/reporter/regression/launch.md).

## Check a second suite

The focused Save button test allows a subtle bug. A fix might ignore a second save with the same text even after the first request finishes. [Three additional tests](save-button/regression.mjs) check that case, two buttons sharing one sender and a double-click during a retry.

Preview the extra check from the same disposable Save button project. Replace the part after `--` with your own foreground agent if needed. Review both suites and the code they load before adding `--yes` before `--`.

```sh
npx --ignore-scripts --package=github:DattaDhebe/ape ape-proof run --target save.mjs --test suite.mjs --regression regression.mjs --before -- codex exec "Fix duplicate saves in save.mjs. Keep retries and independent buttons working."
```

Only the focused test runs before launch. If every focused test passes on the final edit, APE runs the second suite once on that same version. A faulty edit can produce the following result and exit 1.

```text
Host · Project tests (before save) FAIL. 1 total, 0 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
Host · Project tests (after save) PASS. 1 total, 1 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.
Host · Regression · Project tests (current files) FAIL. 3 total, 2 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.
```

The second suite adds local runtime. APE sends no logs back to the agent and starts no retry. Agents can still read project files with their usual permissions. A failure can predate the change because the second suite runs only on the final edit. Run `node --test regression.mjs` yourself in the trusted project to see which case failed.

From the APE repository, run `node --test test/proof-regression.test.mjs` to reproduce three faulty edits and one correct edit with no model. All four pass the focused test. Only the correct edit passes both suites. [Results from an earlier agent study](../eval/agent/integrated/README.md#when-did-passing-tests-miss-a-bug) explain why a second check is useful.

## Integrate with a tool server

For any agent with a trusted host that controls saves and tests, [repairProof](../profiles/repair-proof.mjs) can reuse manual results and run only missing checks. Select the target and suite in trusted configuration. Enable the starting check only when requested. The host owns permissions, isolation, revision checks, validation, cancellation and time limits.

```js
import { repairProof } from './profiles/repair-proof.mjs'

const proof = repairProof({
  approved: true,
  before: true,
  revision: fingerprintProject,
  check: runApprovedSuite,
  signal
})

try {
  // Use the wrappers only when the agent requests the corresponding action.
  const tests = () => proof.manual(async () => ({ counts: await runApprovedSuite() }))
  const save = async edit => {
    const authorizedEdit = await validateAndAuthorize(edit)
    return proof.save(() => commitAuthorizedEdit(authorizedEdit))
  }
  const reply = await runOneAgentTurn({ tests, save })
  const receipt = await proof.finish(reply.completed === true)
  displayToUser(reply.text, receipt?.text)
} finally {
  proof.close()
}
```

This is an integration sketch. Validate and authorize each edit **before** entering `proof.save` and throw on write failure. Serialize all actions, wait for pending tools to drain, then call `finish` once. Supply a stable 64-character lowercase SHA-256 fingerprint covering the target, test inputs and relevant dependencies. Return plain integer counts for `total`, `passed`, `failed`, `skipped`, `cancelled` and `todo`. A manual callback returns its original result with `counts`. The automatic callback returns the counts directly.

A new save invalidates the previous final check. A matching manual result suppresses an automatic run, including when that result failed. Conflicting counts for the same version, unexpected file changes and incomplete turns suppress the receipt. Closing the recorder does not stop authorized actions. With `automatic: false`, the host only records requested checks. See [the executable example](proof.mjs) and [the tested host](../eval/agent/boundary/tools.mjs).
