# Suggesting a nearby test after an edit

[Replay a session](https://dattadhebe.github.io/ape/reporter/nearby.html) · [22 delivery records](../../../docs/reporter/nearby-data.js) · [Hook source](../../../profiles/sibling-hint.mjs) · [Earlier reminder benchmark](../after-edit/README.md)

**Experimental and off by default.** APE can wait for a successful native edit before suggesting where a test might live. It never rewrites a request or adds an opening rule. The agent decides what to do within the user's scope and existing project policy.

For example, after editing `distance.js` beside `distance.test.js`, the client can send this extra context on its next request.

> Nearby test candidate with suffix .test.js on the source stem. Respect the requested scope and project rules.

A matching name is weak evidence. The file may cover another behavior. The hook never runs tests, grants permission or reports a pass. It can repeat after another qualifying save, even when the user has ruled out running tests. Additional context can increase cost.

The current installer also handles relative Claude Code edits when the client expands the input to an absolute path but keeps the result relative. APE requires the same project file. The [native comparison](../nearby/README.md#what-changed-since-the-delivery-check) documents the missed hint that led to this correction.

## Try it in a project

Start in the root of a trusted, idle project. Use Git and Node 22.13 or later with `node` on the client's PATH. Check for inherited APE rules and existing hooks first. Use this option on its own. The current CLI checks the selected root for a standard receipt and the exact coding rule in common guide files. It cannot detect every import, ancestor, managed setting or manual installation.

1. Preview in the intended directory. Both clients are selected by default. Add `--agent codex` or `--agent claude` to choose one. You can also specify `--target DIR`.
2. Read the [installer](../../../on-demand-setup.mjs), [hook](../../../profiles/sibling-hint.mjs) and printed command before applying. Use the same checkout or pinned Git commit throughout. Only `--yes` writes files.
3. Check the installation and start a fresh session in the same root. Review the project and hook in your client. Leave it disabled if you cannot verify the script and command. Ask for the change as usual. A check of the files alone cannot confirm client approval or delivery.

```sh
npx --ignore-scripts github:DattaDhebe/ape#978b451e4d053cf1c3e66d01642c3f982548c69a setup --on-demand --dry-run
```

After review, replace `--dry-run` with `--yes` to install or `--check` to verify. The command pins the tested implementation. From a local checkout, use `node /path/to/ape/ape-start.mjs setup --on-demand --dry-run`. The older pinned standard installer predates this option.

**Keep the generated files local and untracked.** The installer creates `.ape-sibling.mjs`, `.ape-on-demand.json` and either or both of `.codex/hooks.json` and `.claude/settings.json`. The settings contain an absolute path. The installer refuses to overwrite existing settings. It leaves guide files and personal configuration alone. It rejects linked directories, unsupported paths and conflicting setup files. Use only a project where you trust changes to its executable files.

**Undo before moving the directory or changing APE versions.** Use `--undo` for a preview, then `--undo --yes` to remove the unchanged files. Restart the client. If a file has changed or gone missing, automatic removal stops. Review the original setup and the local diff before removing any APE-specific command or script by hand. Preserve other settings.

## When it stays silent

The local process receives the client's edit event, which can include code. Node has read access to the project. The hook checks the event and file metadata, without opening source or test contents, sending network requests, logging the event or invoking another model. Its response uses a fixed prefix or suffix from a list, never a project path or a string copied from a file.

- The event must describe a single successful Codex `apply_patch` add or update, or a Claude Code `Edit` or `Write`, with the project root as the working directory. Unknown formats, shell commands, remote tools, malformed input and events over 256 KiB receive no hint.
- Exactly one supported, nonempty, unlinked test file must match in the same directory. Zero matches, multiple matches and unsupported layouts stay silent. Only a finite set of names is checked.
- The JavaScript and TypeScript family uses `.test` or `.spec`. Supported patterns also include Python `test_` and `_test.py`, Go and Dart `_test`, Ruby `_spec` or `_test`, Java, Kotlin and PHP `Test`, and C# `Test` or `Tests`. See the [unit cases](../../../test/sibling-test.test.mjs) for examples. The native trial below used JavaScript only.

## What reached the clients

| Client | Fresh sessions | Hints before the edit | Eligible edits with a hint | Controls with a hint |
|---|---:|---:|---:|---:|
| Codex CLI 0.177.4 | 11 | 0 | 4/4 | 0/7 |
| Claude Code 2.1.351 | 11 | 0 | 5/5 | 0/6 |

A scripted loopback server supplied identical edits in disposable homes and projects on Windows with Node 24.22.3. The clients executed their actual tools. Four translations of one request covered English, Spanish, French and Japanese. Claude Code also exercised `Write` in English. Controls covered original behavior, ordinary installation, undo, missing and ambiguous tests, a Markdown edit and an unreviewed Codex hook. Approval was simulated only in disposable Codex homes after checking the command and source digest.

Each opening request preserved the original text, the existing project instruction appeared once, and the native tool list stayed the same within each client. Only the ordinary installation added the standard paragraph. The harness checked the changed file and separately ran the same two-assertion fixture 18 times, including the ambiguous cases. All passed. The hook ran none of those checks.

**No inference took place.** The server's usage fields are scripted protocol values. The records count hints per outgoing request. A zero means no hint. A sequence of `0/0/1` means the first hint appeared in the third provider request, following Read and Edit or Write. The table and demo count one run per scenario. After renaming the source file for Node test discovery, a second complete run reproduced all 22 sequences exactly. These results establish delivery on the tested client versions only.

| APE text alone | UTF-8 bytes | Standalone o200k_base tokens |
|---|---:|---:|
| Standard coding paragraph at opening | 431 | 82 |
| On-demand opening paragraph | 0 | 0 |
| One hint for a matching .test.js file | 109 | 21 |

The two texts serve different purposes. These sizes exclude client formatting, surrounding instructions, caching, tool traffic and follow-up work. They are not usage or spend. There is no first-pass accuracy, cost per success or saving estimate here. An [earlier generic reminder](../after-edit/README.md) raised estimated cost per success by 28.0% in Codex and 17.9% in Claude Code. A [separate model trial](../nearby/README.md) measures this hint on 64 local repair attempts. It includes failed deliveries and incomplete usage.

## Why wait for an edit?

Three separately frozen screens tried to recognize immediate one-file repairs from wording. Each required at least 16 of 32 repairs, at least two of eight in every language and zero unwanted hints. The later screens used new examples. Compare methods only within the same row group.

| Frozen requests | Method | EN | ES | FR | JA | Repairs selected | Unwanted hints |
|---|---|---:|---:|---:|---:|---:|---:|
| [80](screen.json) | First rule | 0 | 0 | 1 | 1 | 2/32 | 1/48 |
| [96](follow-up.json) | First rule | 2 | 1 | 1 | 0 | 4/32 | 1/64 |
| Same 96 | Clause | 4 | 2 | 2 | 3 | 11/32 | 2/64 |
| [96 new](action.json) | Clause | 1 | 3 | 1 | 1 | 6/32 | 6/64 |
| Same 96 new | Action | 0 | 2 | 1 | 1 | 4/32 | 2/64 |

All three proposals failed. None proceeded to client delivery or shipped in the package. The edit hook answers a different question using file metadata. It does not classify intent, and the 22 sessions cannot be compared as a replacement accuracy score on the 272 requests.

## Reproduce

From the repository root, run the frozen screens and offline checks. These require no API keys.

```sh
node eval/agent/on-demand/screen.mjs
node eval/agent/on-demand/follow-up.mjs
node eval/agent/on-demand/action.mjs
node --test test/on-demand-screen.test.mjs test/on-demand-setup.test.mjs test/sibling-test.test.mjs test/nearby-demo.test.mjs
```

For the optional text counts, make `js-tiktoken@1.0.21` available to Node, for example via `NODE_PATH` pointing to a separate installation's `node_modules`, then run `node eval/agent/on-demand/size.mjs`. No tokenizer dependency is installed by APE.

For the separate [native probe](../../../scripts/check-nearby.mjs), use the exact client versions above with Git, Node and both executables on PATH. Set `APE_CLAUDE_BIN` if the executable is elsewhere. The probe needs loopback access and permission for the clients to change temporary fixture files. It checks 22 sessions and stops on mismatches.

```sh
node scripts/check-native-edit.mjs --nearby
```

The output lists client, setup, scenario, language index (English, Spanish, French, Japanese), tool and hint counts. Compare it with the [public records](../../../docs/reporter/nearby-data.js). No private project, personal client settings or external model service is needed.
