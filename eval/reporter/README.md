# Shorter test output for coding agents

[APE's Node.js reporter](../../reporter.mjs) removes individual pass lines for ordinary tests. Failures, skips, TODOs, warnings, diagnostics and totals stay visible. Set it up once in a project's local test script. Any agent using that script gets the shorter output without a prompt change. It works offline.

## Use it in your project

If your npm test script starts with `node --test`, preview the change from a trusted project root.

```sh
npx --ignore-scripts DattaDhebe/ape reporter
```

Check the preview. Add `--yes` to apply it, then run the same command with `--check` in place of `--yes`. This installs a licensed standalone `ape-reporter.mjs` and adds its reporter flag to `scripts.test`. Setup runs no project scripts. It affects everyone who runs `npm test` in this checkout, including coding agents. No prompt or model configuration changes. The installer inserts the reporter flag immediately after `node --test` so the existing test selection stays in place.

Supported examples include these scripts.

```sh
node --test
node --test --test-concurrency=2
node --test test/save.test.mjs test/retry.spec.cjs
node --test --test-concurrency=1 test/*.test.js
```

Use single spaces. An optional `--test-concurrency=N` with N from 1 to 999 can precede relative filenames ending in `.test` or `.spec` plus `.js`, `.cjs` or `.mjs`. For wildcards, use a directory prefix, such as `test/*.test.js`, `test/**/*.spec.mjs` or `./*.test.cjs`. Setup preserves the original path expressions. Your existing shell and Node version still determine which files match.

Other flags, quoted arguments, command chains, parent paths, duplicate JSON keys and occupied paths block automatic setup. Use the manual option below for other Node test scripts.

Keep the receipt `.ape-reporter.json` for undo. It stores the version and three checksums. The optional regression mode also records the approved suite path, its checksum and the sample setting. Preview with `reporter --undo` and restore with `reporter --undo --yes` using the same APE version. Later changes to the manifest, reporter or receipt stop automatic undo. Review those changes before removing the reporter flag and files manually. For a trusted checkout of APE, substitute `node /path/to/ape/ape.mjs` for the npx command.

### Check a second suite during the same turn

Use `reporter --regression checks/extra.mjs` to preview running a reviewed Node suite after a complete focused pass. Empty, skipped, filtered and incomplete runs fail. Keep the extra file outside automatic discovery. Use plain `npm test` without appended arguments or `NODE_OPTIONS`. Each selected file must register tests. Review the file and its imports because they execute with your permissions. The static download above includes only the compact reporter.

[Setup, undo and limits](regression/README.md#use-it-locally) · [Compare 18 fixed revisions](https://dattadhebe.github.io/ape/reporter/#regression)

On Node 22.23.5 and 24.22.3 the setup and reporting checks passed. Node 22.12.0 delivered the extra failure but omitted the event type used for compacting passes. That version printed ordinary passing lines in two existing setup tests.

### Keep small reports intact

The optional [sample reporter](../../profiles/sample-reporter.mjs) prints the first 12 ordinary passing tests. It adds one notice when it starts hiding additional pass lines. Failures, test diagnostics, skipped cases, TODOs and the final counts stay visible. It never filters by searching the words in a log.

```sh
npx --ignore-scripts DattaDhebe/ape reporter --sample
```

Review the preview, then repeat with `--yes` to install. Use `reporter --check` to see which mode is active. Both modes use the same receipt and undo command. To switch modes, first review `reporter --undo` and apply it with `reporter --undo --yes`. Preview the new mode before installing again.

The setting applies to everyone using the changed npm test script. Agents that run a different command keep their own output. If a task needs every passing name or timing, use the original script shown by the undo preview. Compacting output does not skip tests.

**Cost and accuracy.** The [144-session study](../agent/volume/README.md) tested both this reporter and the coding instructions together. Codex lost two completed repairs. Claude Code lost three classifications. Neither client met the goal across workloads. [Compare both prices and the separate repeats](https://dattadhebe.github.io/ape/reporter/?study=volume#tasks) before enabling the option.

### Manual setup with other test options

For a project that already uses `node --test`, save [reporter.mjs](https://github.com/DattaDhebe/ape/blob/main/reporter.mjs) at the project root and review it. It uses only built-in Node.js modules. Keep your usual test selection and other options. Node accepts a reporter module as a flag. [Node.js 22](https://nodejs.org/download/release/latest-v22.x/docs/api/test.html#custom-reporters) · [Node.js 24](https://nodejs.org/docs/latest-v24.x/api/test.html#custom-reporters)

```sh
node --test --test-reporter=./reporter.mjs
```

For a plain `npm test` workflow, add the flag once to the existing script. A project whose only test command is `node --test` would use this entry in `package.json`.

```json
{
  "scripts": {
    "test": "node --test --test-reporter=./reporter.mjs"
  }
}
```

If you installed this revision of APE as a project dependency, use `--test-reporter=agent-prompt-engineer/reporter.mjs` instead of copying the file. To undo, remove the flag and any copy you made. To try it in this repository, run `npm run test:compact`. The standard test script, installer and agent instructions are unchanged.

Keep the full report for tasks that need passing test names, timing per test, machine-readable output or an existing reporter. This option does not run checks on its own. It preserves the runner's exit status. Normal console output and paths in stack traces can contain private information. Keep your logs local.

## What changed

Each pair below came from one test run rendered twice. We counted the full text of Node's `spec` output and the compact output with `js-tiktoken` 1.0.21 and `o200k_base`. Each cell lists three repeats in order. Reduction uses summed tokens across all three. Measurements came from Windows with colors disabled.

| Node.js | Pass / fail | Full tokens | Compact tokens | Reduction |
| --- | ---: | ---: | ---: | ---: |
| 22.22.0 | 6 / 0 | 170 · 170 · 170 | 52 · 52 · 52 | 69.4% |
| 22.22.0 | 55 / 0 | 1,204 · 1,206 · 1,206 | 53 · 53 · 53 | 95.6% |
| 22.22.0 | 55 / 1 | 1,419 · 1,410 · 1,422 | 267 · 265 · 267 | 81.2% |
| 22.22.0 | 0 / 1 | 265 · 265 · 266 | 265 · 265 · 266 | 0.0% |
| 24.22.3 | 6 / 0 | 170 · 169 · 169 | 52 · 52 · 51 | 69.5% |
| 24.22.3 | 55 / 0 | 1,206 · 1,207 · 1,209 | 53 · 53 · 53 | 95.6% |
| 24.22.3 | 55 / 1 | 1,420 · 1,422 · 1,422 | 268 · 268 · 266 | 81.2% |
| 24.22.3 | 0 / 1 | 267 · 267 · 267 | 267 · 267 · 267 | 0.0% |

The focused run used the six save-check tests. The larger run used eight of APE's existing test files. For the mixed run we added a [deliberate failure](declined.mjs). The failure alone saved nothing. The [measurement script](measure.mjs) checks the outcome, expected counts and that only passing lines disappeared. The [reporter tests](../../test/reporter.test.mjs) cover nested failures, timeouts, skips, TODOs and unusual events.

**These are test output tokens.** No agent answered a request in this measurement. A client may truncate logs, cache them, or use another tokenizer.

## What happened in agent sessions?

In a [separate comparison of 144 project sessions](../agent/suite/README.md), the test tool rendered both reports on each run and returned the selected one. Estimated savings per correct task ranged from 14.4% to 25.7% across Claude Code workloads at discounted cache rates. Codex saved 29.4% on classification but spent 36.7% more per correct writing task after losing two passes. No workload cleared the 30% target. [Compare the two agents, repeats and prices](https://dattadhebe.github.io/ape/reporter/#tasks).

## Reproduce

In a trusted checkout of this revision, use either Node.js version above. Only this measurement needs the tokenizer. The first command installs it inside an ignored directory. The script prints aggregate counts and keeps both renderings in memory.

```sh
npm install --prefix .agent-local/onsave-tokenizer --no-save --package-lock=false --ignore-scripts --no-audit --no-fund js-tiktoken@1.0.21
node eval/reporter/measure.mjs
```

Test durations, stack paths and runtime differences affect token counts. The paired outputs must agree on all lines except ordinary passes.
