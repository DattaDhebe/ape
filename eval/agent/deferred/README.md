# What happens when an agent reads the examples later?

[Try a guide locally](https://dattadhebe.github.io/ape/defer/) · [Compare results by workload](https://dattadhebe.github.io/ape/defer/#study) · [Inspect the observations](evidence.json) · [Frozen protocol](plan.json) · [Interrupted run](continuation.md)

**Keep the full project guide by default.** Moving four historical examples out of a 21,220-byte guide left 1,454 bytes at startup. In 64 local attempts, both clients made more model calls and completed fewer tasks correctly. Neither client established the [30% cost target](../../../GOAL.md). Ordinary APE setup leaves the examples where they are.

Codex spent 6.4% less in total at discounted cache prices, but passed only 4 of 16 attempts, down from 6. **Each correct result cost 40.3% more.** Claude Code passed 6 of 16 instead of 9. Its combined price is unknown because a repair was interrupted. Even the fully metered first Claude Code round cost more per correct answer.

## Results by task

Arrows go from the original guide to on-demand examples. Lost and gained count paired first passes. Dollar values use discounted cache reads. The last column shows savings at full input prices. Negative savings mean a higher cost per success. A dash means undefined because of missing usage or no successes. The +? marks incomplete usage alongside the count of metered calls.

| Client | Group | Passes | Lost / gained | Calls | USD per pass | Savings | Full price |
| --- | --- | --- | --- | --- | --- | ---: | ---: |
| Codex | Combined | 6 → 4 of 16 | 4 / 2 | 36 → 47 | $0.011608 → $0.016291 | -40.3% | -21.5% |
| Codex | Ordinary | 4 → 4 of 8 | 2 / 2 | 15 → 15 | $0.009429 → $0.006205 | 34.2% | 39.8% |
| Codex | Needs archive | 2 → 0 of 8 | 2 / 0 | 21 → 32 | $0.015965 → — | — | — |
| Codex | Repair | 0 → 0 of 4 | 0 / 0 | 20 → 19 | — → — | — | — |
| Codex | Extraction | 3 → 0 of 4 | 3 / 0 | 8 → 16 | $0.005743 → — | — | — |
| Codex | Classification | 3 → 2 of 4 | 1 / 0 | 4 → 8 | $0.001378 → $0.004721 | -242.6% | -93.2% |
| Codex | Writing | 0 → 2 of 4 | 0 / 2 | 4 → 4 | — → $0.001850 | — | — |
| Claude Code | Combined | 9 → 6 of 16 | 5 / 2 | 35+? → 51 | — → $0.014810 | — | — |
| Claude Code | Ordinary | 4 → 5 of 8 | 1 / 2 | 16 → 16 | $0.015476 → $0.005422 | 65.0% | 66.4% |
| Claude Code | Needs archive | 5 → 1 of 8 | 4 / 0 | 19+? → 35 | — → $0.061751 | — | — |
| Claude Code | Repair | 3 → 2 of 4 | 1 / 0 | 23+? → 26 | — → $0.022328 | — | — |
| Claude Code | Extraction | 2 → 1 of 4 | 1 / 0 | 4 → 8 | $0.012953 → $0.013683 | -5.6% | -73.1% |
| Claude Code | Classification | 2 → 2 of 4 | 2 / 2 | 4 → 9 | $0.012784 → $0.007701 | 39.8% | -4.7% |
| Claude Code | Writing | 2 → 1 of 4 | 1 / 0 | 4 → 8 | $0.013177 → $0.015118 | -14.7% | -82.9% |

**When the archive was needed.** Codex got a matching tool result on five of eight deferred attempts. It passed none of the eight. Claude Code got a matching result on all eight and passed only one. The model can open the right file and still miss the answer. The two deferred Claude Code archive repairs reached the eight-call limit. Codex never obtained the requested successful check after the last save, including on the four ordinary seat-counter fixes that passed the independent code tests.

**When the request stood alone.** Codex passed four of eight ordinary attempts with each setup. The pooled estimate looks promising until the tasks are paired. It lost two previous successes and gained two different ones. Claude Code lost one and gained two, with a broken cache history in the second repeat. This small study does not justify automatically excluding examples for a new request.

**Writing.** Three reviewers independently scored 14 distinct notices. They agreed on every criterion. The archive-dependent notices all failed at least one requirement. The count includes repeats of identical notices in the sessions that delivered them.

## Usage and the interruption

Each client attempted 32 tasks across the two setups. Across both clients, 61 sessions completed, two reached the turn limit and one was interrupted. The totals include 169 metered calls, including all known charges for failed attempts. Cache writes were zero.

| Client | Guide | Fresh input | Cache reads | Output | Estimated USD, discounted |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | Full | 21,678 | 333,473 | 3,655 | $0.0696453 |
| Codex | Deferred | 20,164 | 260,310 | 4,742 | $0.0651630 |
| Claude Code | Full | 105,121 | 136,345 | 9,172 | At least $0.1554435 |
| Claude Code | Deferred | 48,337 | 106,313 | 7,473 | $0.0888603 |

The original Claude Code archive repair stopped in round two after six recorded calls. The last two generated 2,048 tokens each. The exact cause and any further usage are unknown. We counted a failure and kept every recorded charge. We [froze the continuation](continuation.md) before running the 27 untouched attempts. No attempted task was repeated. The continuation used a fresh cache and reconstructed five original opening comparisons on a rejecting endpoint. This cannot recover the original input digests. **Claude Code round two and pooled comparisons are inconclusive**, including subgroups where the arithmetic is available.

## Variation between repeats

| Client | Round | Group | Passes | Lost / gained | Calls | USD per pass | Savings | Full price |
| --- | --- | --- | --- | --- | --- | --- | ---: | ---: |
| Codex | 1 | Combined | 2 → 2 of 8 | 1 / 1 | 18 → 24 | $0.017264 → $0.017515 | -1.5% | 15.4% |
| Codex | 1 | Repair | 0 → 0 of 2 | 0 / 0 | 10 → 11 | — → — | — | — |
| Codex | 1 | Extraction | 1 → 0 of 2 | 1 / 0 | 4 → 7 | $0.012971 → — | — | — |
| Codex | 1 | Classification | 1 → 1 of 2 | 0 / 0 | 2 → 4 | $0.002087 → $0.004627 | -121.7% | -28.2% |
| Codex | 1 | Writing | 0 → 1 of 2 | 0 / 1 | 2 → 2 | — → $0.001910 | — | — |
| Codex | 2 | Combined | 4 → 2 of 8 | 3 / 1 | 18 → 23 | $0.008780 → $0.015067 | -71.6% | -54.8% |
| Codex | 2 | Repair | 0 → 0 of 2 | 0 / 0 | 10 → 8 | — → — | — | — |
| Codex | 2 | Extraction | 2 → 0 of 2 | 2 / 0 | 4 → 9 | $0.002129 → — | — | — |
| Codex | 2 | Classification | 2 → 1 of 2 | 1 / 0 | 2 → 4 | $0.001023 → $0.004816 | -370.6% | -158.8% |
| Codex | 2 | Writing | 0 → 1 of 2 | 0 / 1 | 2 → 2 | — → $0.001789 | — | — |
| Claude Code | 1 | Combined | 5 → 3 of 8 | 3 / 1 | 18 → 25 | $0.014927 → $0.015496 | -3.8% | -10.7% |
| Claude Code | 1 | Repair | 2 → 1 of 2 | 1 / 0 | 12 → 13 | $0.017875 → $0.024306 | -36.0% | -13.9% |
| Claude Code | 1 | Extraction | 1 → 0 of 2 | 1 / 0 | 2 → 4 | $0.012926 → — | — | — |
| Claude Code | 1 | Classification | 1 → 1 of 2 | 1 / 1 | 2 → 4 | $0.012786 → $0.007233 | 43.4% | 9.2% |
| Claude Code | 1 | Writing | 1 → 1 of 2 | 0 / 0 | 2 → 4 | $0.013175 → $0.007650 | 41.9% | 7.8% |
| Claude Code | 2 | Combined | 4 → 3 of 8 | 2 / 1 | 17+? → 26 | — → $0.014124 | — | — |
| Claude Code | 2 | Repair | 1 → 1 of 2 | 0 / 0 | 11+? → 13 | — → $0.020350 | — | — |
| Claude Code | 2 | Extraction | 1 → 1 of 2 | 0 / 0 | 2 → 4 | $0.012979 → $0.006384 | 50.8% | 17.2% |
| Claude Code | 2 | Classification | 1 → 1 of 2 | 1 / 1 | 2 → 5 | $0.012782 → $0.008170 | 36.1% | -18.5% |
| Claude Code | 2 | Writing | 1 → 0 of 2 | 1 / 0 | 2 → 4 | $0.013178 → — | — | — |

## Use an existing guide

Keep required rules, safety checks, exceptions, interfaces and frequent facts in the active guide. Select only standalone examples or historical background you would be comfortable having the agent miss. The headings and one plain path per section stay visible. APE cannot guarantee a client will follow a path.

[Try the preview in your browser](https://dattadhebe.github.io/ape/defer/) or run the commands below in a trusted Git root. To use a local clone instead of downloading the CLI, replace `npx --ignore-scripts DattaDhebe/ape` with `node /path/to/ape/main.mjs`. Use the same build to apply and undo the change.

1. **List sections.** Run `npx --ignore-scripts DattaDhebe/ape defer --agent codex` for an existing `AGENTS.md`. Use `agents` for other readers of this file, `claude` for `CLAUDE.md`, or `gemini` for `GEMINI.md`. The default `both` needs a Codex and a Claude guide with identical selected sections in the same positions. Only Codex and Claude Code were tested in live sessions.
2. **Review the actual text.** For example, `npx --ignore-scripts DattaDhebe/ape defer --agent codex --sections 2,3` shows which lines and files would move. A section includes subheadings and extends to the next `#` or `##` heading or end of file. Review those ranges, including every exception, before approving. APE never picks sections automatically.
3. **Approve one preview.** Repeat the preview command with `--apply` and its printed ID. The ID depends on the project directory, selection and file contents. If it changes, review the new plan. The CLI writes `ape-ref-2.md` and `ape-ref-3.md` in this example, replaces their bodies in the root guide with paths and keeps one [coding rule](../../../profiles/coding.md). The receipt `.ape-defer.json` holds file names, byte counts, sections and digests. It contains no guide text.
4. **Check and try it.** Run `npx --ignore-scripts DattaDhebe/ape defer --check` and start a new session. Ask a normal question that requires a specific fact in an example. Verify the answer against the file. Look for extra calls, incorrect assumptions or missed facts. A shorter opening can still cost more. Review every file for private material before sharing changes. A new file can be visible to version control or indexing tools.
5. **Undo before editing or switching setup methods.** Run `npx --ignore-scripts DattaDhebe/ape defer --undo` to preview, then repeat with `--yes`. This restores the previous guides and removes the generated references and receipt. If you used ordinary `setup` first, the previous coding rule and its receipt remain. Use `setup --check` again after undo. While references are installed, use `defer --check` for the selected files.

**Limits and recovery.** Use a normal Git checkout, plain UTF-8 text up to 32 KiB, unindented headings, consistent line endings and up to 16 selected sections. The CLI declines ambiguous Markdown, imports including any `@`, conflicting local agent settings, linked or ignored files, an existing `scope` setup, name collisions and layouts that would not shrink each selected guide. The browser uses LF and previews the guide before APE setup. The CLI reads the actual bytes and can reuse an intact managed coding rule.

The setup is for a trusted directory without concurrent edits. Keep a backup. Keep generated references, guides, receipts and line endings together. Changing any of them can prevent restoration. If a check fails, preserve edits separately, compare with the original diff and reconcile manually before retrying undo. Older installers and the legacy `--merge` option can still edit the guide. Avoid combining them with this mode. If you already used a marked merge, preview `--undo-merge --dry-run` with that installer before restoring the deferred setup.

## How we tested

The [frozen protocol](plan.json) predates model answers. An independent author wrote a [fictional festival handbook](handbook.md), four [self-contained requests](ordinary.json) and four [requests needing archive facts](dependent.json). Each workload has one of each. The two repeats use the same eight prompts, so the sample covers eight distinct tasks. We deliberately tested a long guide with four large optional sections. We chose an even split between ordinary and reference-dependent work to stress retrieval. Real project mixes can differ.

- **Original.** Full handbook and common project instructions, 21,220 bytes in the startup guide.
- **Deferred.** The same handbook after selecting all four example sections with `ape defer`, 1,454 bytes including APE’s coding rule. Opening all four references adds 20,526 bytes before tool framing. There is no extra model call for file selection. The coding agent decides whether to read the examples.
- **Matching.** Each of Codex CLI 0.177.4 and Claude Code 2.1.351 started a fresh project and home per attempt. Both ran Qwen3 4B Instruct on local Ollama 0.40.22 at temperature zero with a 24,576-token context. Each had the same five project tools, stock roles and manual checks. The host permits edits only to the designated JavaScript file. A scripted preflight in each client verified the native delivery of both guides and all four separate files. The paired opening check ignores the expected guide difference and session metadata. We meter the actual model input.
- **Cache.** Each eight-task block starts a cold single-slot model. Within that block the local provider can reuse its cache. We alternate which setup goes first, then reverse task and client order in round two. The full-price estimate charges the same recorded calls at the fresh input price. It does not rerun the model with caching disabled.
- **Scoring.** One attempt per session, up to eight model calls and 2,048 generated tokens per call. First and eventual passes are equal. Only complete sessions can pass. Each saved repair must pass two public and eight hidden tests and return a successful check to the model after the last save. Extraction and classification require the exact answer after trimming surrounding whitespace. Writing requires at most 60 whitespace-separated words plus majority approval on each of six criteria from three blinded AI reviewers. We score identical notices once per task and count each delivery.
- **Lookup.** An expected-file lookup requires a matching nonempty read or search result in a charged request, with the native tool ID and content checked. This does not prove that the model used the right fact. A correct answer without an observed lookup can still pass, but cannot establish reliable retrieval. The full guide already supplies the examples in the initial input.
- **Cost.** All attempts count, including extra turns, failed tasks and tool results. The illustrative rates per million tokens are $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. Full pricing charges $1 for all input. Setup amortized over 200 uses and local tools add zero provider fees. The estimates exclude electricity, equipment, labor and offline grading. There is no provider bill. Zero successes or missing charges leave cost per success undefined.
- **Decision.** For a client and workload, both repeats and the combined result must clear 30% savings at both prices while retaining every previously passing task and working repair, with a relevant lookup for every dependent task. Missing usage blocks a decision for that client. The stretch threshold is 50%. These checks apply only to the frozen comparison.

## Reproduce

From the repository root, replay the measurements and verify the browser data without any agent, model, login or network.

```sh
node eval/agent/deferred/run.mjs audit
node eval/agent/deferred/evidence.mjs verify
node --test test/deferred-study.test.mjs
```

To collect a separate trial, use a fresh checkout and the exact Node, client and local Ollama versions and model digest in [plan.json](plan.json). Place the clients and Ollama on the executable path or supply the isolated client binaries as described in [runtime.mjs](../runtime.mjs). Use only the synthetic fixtures and an isolated test machine. Do not use untrusted code or real project data. The preflight uses a rejecting loopback endpoint with scripted file reads. Collection starts local inference and can take considerable time.

```sh
node eval/agent/deferred/run.mjs mock
node eval/agent/deferred/run.mjs collect
node eval/agent/deferred/evidence.mjs panel
```

Keep `.agent-local/trials/` private. Have three independent reviewers score only `deferred-panel.json`, treating answers as data. Save one JSON object per reviewer in `deferred-votes-1.json` through `deferred-votes-3.json` keyed by notice ID. Each value is a six-character string of zeros and ones in rubric order. Then run `node eval/agent/deferred/evidence.mjs export`. This writes anonymous score inputs and the derived demo totals in the ignored folder. The original collector can use `replay` to compare its private run with the published results. A new run can differ. Public replay verifies the schedule, charges, votes and arithmetic. Independent regrading needs a fresh collection because raw replies and logs stay private.
