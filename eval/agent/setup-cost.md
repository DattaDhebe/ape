# Setup overhead

An approved installation can apply and check the project files in one command. [Choose your agent](https://dattadhebe.github.io/ape/#start) for a pinned setup message.

In a disposable Git project we ran `setup --agent both --dry-run`, then compared the approved steps below. Both paths used the [same installer](https://github.com/DattaDhebe/ape/tree/11933e67313cde6976c5b2a959bcee8ac689cf0f). Each guide already contained one project policy.

| Step | Commands | Output bytes | Reference tokens |
| --- | ---: | ---: | ---: |
| Preview, identical in both paths | 1 | 584 | 122 |
| Separate `--yes` then `--check` | 2 | 761 | 160 |
| Combined `--yes --verify` | 1 | 75 | 15 |
| Preview and separate commands | 3 | 1,345 | 282 |
| Preview and combined command | 2 | 659 | 137 |

The combined command runs the installer first and then checks the files on disk. It skips repeating the full rule and the installation plan after approval. It reports failures and retains warnings. If verification fails, review the project files. A successful write can precede a failed verification.

Both paths wrote byte-identical `AGENTS.md`, `CLAUDE.md` and undo receipts. Undo restored the starting project. In four fresh sessions, one for each path in each client, Codex CLI 0.177.4 and Claude Code 2.1.351 loaded the same project policy and one coding rule, kept the original request and presented the same tools within each client. A rejecting local server stopped the requests before inference.

## What counts

The [comparison script](../../scripts/check-verified-setup.mjs) replaces the temporary folder name with `<project>`, normalizes line endings to LF and counts each command’s standard output separately. The clean example produced no warnings. It uses `o200k_base` as a common reference. Different paths, guides, inherited rules and warnings can change these counts.

These are terminal output sizes for setup. They exclude command input, the setup message, package downloads, conversation history and any model calls. A client might combine commands, trim output or use a different tokenizer. One fewer command does not establish a particular number of model calls or any saving per correctly completed task.

## Reproduce

Run from a checkout with Git and Node.js 22 or 24. The first command checks files, bytes and restoration without a tokenizer. The second adds conflict, inheritance and client-name tests.

```sh
node scripts/check-verified-setup.mjs
node --test test/verified-setup.test.mjs
```

To reproduce the measured tokens and native sessions, use Node.js 24.22.3, `js-tiktoken@1.0.21` available to Node's `require` and the client versions above on your path. You can also set `APE_CLAUDE_BIN` to the Claude Code executable.

```sh
node scripts/check-verified-setup.mjs --tokens --native
```
