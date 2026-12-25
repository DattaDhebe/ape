# Optional project references by folder

[Try the offline demo](https://dattadhebe.github.io/ape/scope/) · [Inspect the handbook](handbook.md) · [Replay the observations](results.json)

The [follow-up with real model calls](../folders/README.md) measures cost per success and accuracy on these same requests. [Compare both repeats](https://dattadhebe.github.io/ape/scope/study.html) to see what changed after the opening message.

In 144 fresh Codex and Claude Code sessions, moving optional background into folder guides reduced opening input by **10.66% for Codex** and **27.25% for Claude Code** under one reference tokenizer. Each client received the shared policy and original user request exactly once on every launch. The test endpoint stopped each request before generation. These numbers cannot establish accuracy, billed usage or savings per successful task.

## Try it in a trusted project

Use this experimental setup when your repository already has a long handbook with several independent references. For short guides, the extra lookup lines and coding rule can **increase** input. Use the [ordinary setup](../../../README.md#get-started-with-any-coding-agent) for other clients or if you need all instructions in every session. Choose one setup per project.

1. Before installing APE, prepare a clean Git checkout. Keep required rules, shared definitions, permissions and cross-package requirements at the root. Put these two headings on separate lines around optional background in your root `AGENTS.md` for Codex or `CLAUDE.md` for Claude Code. Change the path to a real folder.

   ```md
   ## Optional reference (./packages/shop)
   The training shop includes a seasonal catalog and a sample cart with two products.
   ## End optional reference
   ```

2. Preview at the Git root. Use `--agent claude` for Claude Code or `--agent both` if you marked both guides. The preview lists every file move and its size. To estimate startup size in a specific package, add its local size to the new root size for that client.

   ```sh
   npx --ignore-scripts DattaDhebe/ape scope --agent codex
   ```

3. Review every move. Append `--yes` to apply, then replace `--yes` with `--check`. Verify the diff. Keep the root, local guides and `.ape-scope.json` together and preserve line endings. The receipt contains paths and checksums. Start a fresh session in the relevant folder and check the active instructions. No extra request syntax, hook or model call is needed.
4. To undo, preview `npx --ignore-scripts DattaDhebe/ape scope --undo` at the root. Add `--yes` to restore the original bytes and remove the generated guides and receipt. Use the same CLI version. A changed guide, receipt or line ending blocks automatic restoration. Preserve edits and review the diff before reconciling manually.

For the measured version, substitute `github:DattaDhebe/ape#85bb81ccee89b20a2516c098c85641e9b0ea947e` for `DattaDhebe/ape`.

### What changes

The installer replaces each marked block with its relative lookup path, writes that block to a new guide in the named package, and adds the [coding rule](../../../profiles/coding.md) once at the root. Unmarked content stays in place. It never picks folders from a user prompt.

Use plain UTF-8 guides with consistent line endings and up to 16 disjoint folders. The root plus any one generated local guide must fit within 32 KiB. Links, existing intermediate or target guides, selected agent settings, ignored outputs, overrides and complex Markdown can block installation. Check for other clients that share or import your guides. The installer only checks a few common root imports. Worktrees with a `.git` file are outside this experiment.

**Starting folder matters.** Opening at the root loaded only shared material and lookups. Opening in a package added its own reference. Mentioning a sibling did not add its contents. If the work needs another package's background, the agent can follow the root lookup. We did not measure whether it will do so, how much the extra reads cost, or how deeper folder overrides affect a real project.

## Results

We [froze the plan](https://github.com/DattaDhebe/ape/tree/85bb81ccee89b20a2516c098c85641e9b0ea947e/eval/agent/scoped) before running the panel. Each client saw [18 synthetic requests](requests.json) twice in each condition. Each workload includes one root launch and one cross-package request. The other ten tasks start in their own package. We reversed both the condition order and the request order for the second trial.

The following totals include message text and compact JSON tool definitions. Both use the same `o200k_base` reference tokenizer. Percentages compare the pooled totals. Repeat columns show each separate trial.

| Client | Workload | Pairs | Original | Scoped | Less input | Trial 1 | Trial 2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Code | 12 | 119,880 | 107,310 | 10.49% | 10.49% | 10.49% |
| Codex | Extraction | 8 | 79,752 | 71,176 | 10.75% | 10.75% | 10.75% |
| Codex | Classification | 8 | 79,742 | 71,186 | 10.73% | 10.73% | 10.73% |
| Codex | Writing | 8 | 79,648 | 71,074 | 10.76% | 10.76% | 10.76% |
| **Codex** | **All** | **36** | **359,022** | **320,746** | **10.66%** | **10.66%** | **10.66%** |
| Claude Code | Code | 12 | 45,292 | 33,224 | 26.64% | 26.51% | 26.78% |
| Claude Code | Extraction | 8 | 30,022 | 21,752 | 27.55% | 27.41% | 27.68% |
| Claude Code | Classification | 8 | 30,022 | 21,770 | 27.49% | 27.35% | 27.62% |
| Claude Code | Writing | 8 | 29,928 | 21,660 | 27.63% | 27.49% | 27.76% |
| **Claude Code** | **All** | **36** | **135,264** | **98,406** | **27.25%** | **27.11%** | **27.38%** |

Each client received 180 reference copies across 36 original launches and 28 across 36 scoped launches. The installed guides fell from 287,676 to 82,828 aggregate UTF-8 bytes per client. Both arms used the same named tools within each client. Tool definitions alone accounted for 3,679 reference tokens per Codex launch and 722 per Claude Code launch. This helps explain why removing the same guide text has different effects on total input.

**Checks and limits.** All 144 openings passed the activation checks. All eight cross-package openings per client in the scoped condition omitted the sibling text while retaining its lookup. This might hurt tasks that depend on the sibling. A separate [18-session smoke test](../../../scripts/check-scope.mjs) also checks nested folders, distinct rules per client and restoration after undo. No model answered, no source fix was attempted, and no tests of generated code ran. The endpoint deliberately rejected every call. There were no correctness grades, retry costs, billing records or cache measurements. The planned 200-use volume applies to a later cost study. The [30% goal](../../../GOAL.md) remains open.

## Reproduce

From the repository root, replay the numeric observations offline using Node.js 22 or 24. The tests pin the plan, material, collector and results. The replay also groups by root, local and cross-package starts.

```sh
node eval/agent/scoped/run.mjs
node --test test/folder-guide.test.mjs test/scope.test.mjs test/scope-demo.test.mjs test/scoped-results.test.mjs
```

For fresh observations, use the frozen revision, Git, Codex CLI 0.177.4 and Claude Code 2.1.351. The runner needs native executables on PATH. Set `APE_CLAUDE_BIN` to an absolute executable path if necessary. Install the optional tokenizer separately in a disposable checkout. The CLI and offline replay use no tokenizer dependency.

```sh
npm install --no-save --package-lock=false --ignore-scripts js-tiktoken@1.0.21
node scripts/check-scope.mjs
node eval/agent/scoped/run.mjs collect
```

Collection creates a temporary Git project, clean commits for each layout and a fresh isolated home for each launch. The [session harness](../../../scripts/check-setup.mjs) uses the model label `qwen2.5-coder:7b` only for a rejecting loopback provider. It sends no credentials or project data to a model. Codex uses its read-only sandbox. Claude Code exposes Read and Edit with permission mode `dontAsk`. These tool sets remain fixed within each client. The full original root guides contain the same 7,991-byte handbook with no APE rule. The scoped condition includes the standard rule, all lookup overhead and the local guide where applicable.

The collector joins string and text blocks from system, instructions and messages with line feeds, normalizes CRLF, trims trailing whitespace and tokenizes that string separately from the JSON tool definitions. It excludes transport, role framing and other metadata. Native tokenizers and system instructions can differ. Absolute counts can also vary with paths and client state. Only numeric observations and condition identifiers go to the ignored `eval/agent/scoped/results.local.json` file. Move an existing local result aside before collecting again. The public results contain no native requests, paths to private projects, prompts from users or logs.
