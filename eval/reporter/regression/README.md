# Can the agent see a regression before it exits?

[Try the comparison](https://dattadhebe.github.io/ape/reporter/#regression) · [CSV](../../../docs/reporter/regression.csv) · [Frozen protocol](protocol.md) · [Source data](../../../docs/reporter/regression-data.js)

**The extra suite caught five of six incorrect edits that passed the focused tests.** One catalogue edit still mishandled a trailing backslash. The two public suites gave the same verdicts with APE and without it. APE ran the extra tests automatically after a focused pass, preserved the failures and reduced output compared with always running both suites.

This is a replay of fixed JavaScript files. No model generated new answers during the comparison. These results do not measure agent accuracy, total task tokens, or dollar savings.

The [separate 180-session study](../../agent/suite-feedback/README.md) measures what happened when live clients received this feedback while solving fresh tasks.

[What if the agent starts only after a failed test?](launch.md) We replayed all 18 revisions before launch and checked how often each suite would have blocked a necessary repair.

## What changed?

A false pass is a public pass that failed the independent suite. No independently passing revision was rejected. We replayed all 18 files twice and got identical outcomes and output sizes. Each revision counts once.

| Test command | Checks passed | False passes | UTF-8 bytes | Output tokens |
|---|---:|---:|---:|---:|
| Focused only | 12/18 | 6 | 9,405 | 3,007 |
| Both suites together | 7/18 | 1 | 19,023 | 5,636 |
| APE with optional suite | 7/18 | 1 | 13,598 | 4,166 |

- **Compared with both suites**, APE printed 26.1% fewer tokens. Six revisions failed the focused suite, so APE skipped their extra tests. On clean passes it condensed totals. Failure details remained visible.
- **Compared with focused tests alone**, APE printed 38.5% more tokens. Five previously invisible failures now produced diagnostics. On the six independently passing revisions, output fell from 460 to 132 tokens.
- **Among the 12 synthetic edits alone**, the three methods printed 1,682, 3,861 and 3,000 tokens. Focused tests passed nine edits, both suites passed four and independent checks passed three. The other six files are the starting and reference versions.

| Project and language | False passes, focused → APE | Focused tokens | Both suites | With APE |
|---|---:|---:|---:|---:|
| [Studio calendar · English](cases/en/task.md) | 2 → 0 | 958 | 1,834 | 1,488 |
| [Catalogue parser · Spanish](cases/es/task.md) | 2 → 1 | 1,037 | 1,936 | 1,143 |
| [Parcel status · French](cases/fr/task.md) | 2 → 0 | 1,012 | 1,866 | 1,535 |

The [missed edit](edits/es/2.mjs) accepts a string ending in a lone backslash. The [request](cases/es/task.md) requires a `SyntaxError`. The [independent tests](cases/es/independent.mjs) checked that exception, while the two public suites did not. The projects differ by topic as well as language. They cannot establish language effects, and the deliberately faulty edits cannot establish how often a coding agent makes mistakes.

## Use it locally

Start with a trusted project using `node --test`. Pick a second Node test file outside normal test discovery. It should check behavior the focused suite omits. Review its imports and any code it runs. The tests run with your permissions and can print details to the terminal and agent. Keep private data out of agent-visible tests.

```sh
npx --ignore-scripts DattaDhebe/ape reporter --regression checks/extra.mjs
```

The command previews setup. Replace the example path, inspect the changes, then repeat with `--yes`. Verify with `reporter --check`. Run ordinary `npm test` from the project root. No service or additional model call is required. Tools that run a different command bypass this integration.

- Both suites must have real tests. Empty files, failures, skipped cases or suites, TODOs and cancellations prevent a combined pass. Bare Node discovery may include helper files under `test/`. If they contain no tests, keep your existing reporter.
- Keep the original test selection. Run without added flags, name filters or `NODE_OPTIONS`. Use the original Node command for separate, narrower checks. The extra runner sets a 20-second Node test timeout. It does not isolate untrusted code.
- The installed reporter checks the approved extra file's path and SHA-256 digest before and after use. It cannot guarantee unchanged imports, focused tests or source files. Avoid concurrent writers. Review changed files and undo setup before approving a new version.
- Restore with `npx --ignore-scripts DattaDhebe/ape reporter --undo --yes`. This removes the managed files and the added flag, leaving the regression suite in place even if it changed. See [setup details and limitations](../README.md#use-it-in-your-project).

## Reproduce

From a trusted APE checkout with Node 22.23.5 or 24.22.3, run the following command. It builds temporary projects, runs the installed test script arguments directly, verifies the outcomes twice and checks undo. The separate four-case grading file is absent during public runs.

```sh
node eval/reporter/regression/verify.mjs
```

For the published sizes, use Node 24.22.3 on Windows and a separate directory containing `node_modules/js-tiktoken` version 1.0.21. The optional tokenizer is used only for this measurement.

```sh
node eval/reporter/regression/verify.mjs /path/to/tokenizer-directory
```

The counts use `o200k_base` with normalized paths and times. The [runner](run.mjs) captures Node test output including failures, excluding shell and npm banners. Other versions or platforms may format output differently. The frozen inputs and reporter are in [4f747b3](https://github.com/DattaDhebe/ape/commit/4f747b388685b21fafdbe5d051f56ccd441d67bd).

## Did the failure reach the agents?

`node scripts/check-regression.mjs` starts a fresh Codex session and a fresh Claude Code session in disposable local projects. A scripted loopback provider requests the fixed test tool and checks the next request. Each client received exactly one coding rule, the original request, both focused passes and the exact failure from the second suite on the [calendar edit](edits/en/1.mjs). This checks delivery through a test-only MCP tool. It does not show that an agent will choose `npm test`, act on the feedback, or spend less.
