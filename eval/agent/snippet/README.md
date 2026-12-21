# Can a reminder get an agent to edit just one snippet?

**Keep the existing setup.** Across 160 sessions, Codex and Claude Code attempted 65 writes. Every one was a full replacement, even though both setups supported an exact text edit. The reminder reached 24 of the 32 eligible repair sessions and none of the 48 unrelated sessions in the experimental arm. Neither client met the target.

[Explore calls, edits and missed checks](https://dattadhebe.github.io/ape/agents/#snippet) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/b5233b97b5c912339e3ab0e1799b9fb16fb4e1cf/eval/agent/snippet/plan.json) · [Public evidence](evidence.json) · [Reproduce](#reproduce)

## Correct code and completed requests

For each client, each setup had 16 repair attempts across eight projects and two repeats. Four requests explicitly asked for tests. On those requests, the agent had to run a passing check after the last successful save. The independent grader always ran two public and eight hidden checks on saved solutions. Its tests cannot fulfill a request the agent left unfinished.

| Client and setup | Saved a file | Passed all ten grader tests | Passed tests but skipped a requested check | Completed requests |
| --- | ---: | ---: | ---: | ---: |
| Codex Standard | 11 | 5 | 3 | 2 |
| Codex Snippet | 11 | 4 | 3 | 1 |
| Claude Code Standard | 14 | 6 | 6 | 0 |
| Claude Code Snippet | 12 | 4 | 4 | 0 |

- **Codex** gained one pass and lost two on matched attempts. Across all repairs, estimated cost per success rose 110.3% with discounted cache reads and 106.6% at full input prices. The first repeat had no correct completions in either setup. The result is inconclusive.
- **Claude Code** had no completed repairs in either setup by the full criteria. Cost per success and savings are undefined. Four sessions reached the eight-call limit, one per setup in each repeat. All four are included in spending.
- **Missed checks** account for nine failed Standard requests with correct saved code. In each case the client ended without calling the check tool. An automatic check after a save could help, but this comparison cannot tell us whether running it would change the agent’s later behavior. We kept every original grade.
- **Path and test requirements** split the repairs into groups of eight attempts per setup. The [dashboard](https://dattadhebe.github.io/ape/agents/#snippet) shows passes for requests naming the target file, requests leaving discovery to the agent, explicit test requests and requests leaving testing implicit. Codex lost one net success in the unnamed group and one in the implicit group. These groups overlap.

## What the clients spent on repairs

Costs are estimated USD. Tokens include fresh input, cached input, cache writes and generated output. The first price discounts cache reads to 10% of fresh input. The last column charges every input token at the fresh price. Standard and Snippet both had the same tools, roles and editable files.

| Client and setup | Model calls | Writes attempted | Rejected writes | Output tokens | Total tokens | Spend | Cost per pass | Full price per pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex Standard | 57 | 12 | 1 | 9,342 | 330,866 | $0.086192 | $0.043096 | $0.179446 |
| Codex Snippet | 58 | 15 | 1 | 10,008 | 340,633 | $0.090650 | $0.090650 | $0.370657 |
| Claude Code Standard | 66 | 16 | 0 | 12,691 | 174,223 | $0.094570 | undefined | undefined |
| Claude Code Snippet | 66 | 22 | 2 | 13,495 | 177,987 | $0.099083 | undefined | undefined |

### Variation across repeats

Each pair shows Standard → Snippet. Passes are out of eight. The last two columns show total spend including failures.

| Client | Repeat | Completed | Grader tests passed | Discounted spend | Full input spend |
| --- | --- | --- | --- | --- | --- |
| Codex | 1 | 0 → 0 | 2 → 2 | $0.043367 → $0.050260 | $0.177073 → $0.202021 |
| Codex | 2 | 2 → 1 | 3 → 2 | $0.042825 → $0.040390 | $0.181819 → $0.168636 |
| Claude Code | 1 | 0 → 0 | 3 → 2 | $0.046796 → $0.049520 | $0.105589 → $0.109176 |
| Claude Code | 2 | 0 → 0 | 3 → 2 | $0.047774 → $0.049562 | $0.106707 → $0.109296 |

### Controls

Both setups had the same pass counts and costs on the self-contained controls. Each cell shows first passes out of eight and estimated cost per pass with discounted reads. Three independent AI reviewers agreed on all four criteria for all 11 distinct writing responses. None of these controls can establish savings from a reminder that never appeared.

| Client | Extraction | Classification | Writing |
| --- | --- | --- | --- |
| Codex | 6/8 · $0.001029 | 2/8 · $0.003359 | 4/8 · $0.001397 |
| Claude Code | 6/8 · $0.002831 | 4/8 · $0.003801 | 6/8 · $0.001879 |

## What changed

The [tool host](tools.mjs) provides both clients with file listing, search, read, write and two public tests. In both arms, `write_file` accepts a whole function or a unique exact match via `old_text` and its replacement via `content`. A targeted edit requires a fresh full read. Stale state, repeated matches including overlaps and unchanged replacements fail without writing.

In Snippet only, the [local helper](../../../profiles/snippet.mjs) can append a separate fixed text block to a successful full read. The host must have approved a specific editable JavaScript file of at least 500 characters, with exact original content and compatible tools. A partial read, changed source, unrelated file or unsupported host leaves the reply unchanged. The first write closes the opportunity for a tip. The helper never rewrites requests or source content and makes no model call. Disabling it restores the original read result.

Each client saw the tip in 12 of 16 Snippet repairs, always on the third metered model call. Exposure requires matching the call ID, exact full read, path, file content and tip in a provider request. The model could choose either write mode in both setups. A separate [scripted probe](probe.mjs) confirmed both clients could complete an exact edit and run the tests. This establishes availability, without explaining why the model chose full saves.

## How we measured

- We froze [eight original](first.json) [repair projects](second.json) and [12 controls](controls.json) before collection. Each had four files. The eight functions ranged from 520 to 660 characters. The first public case failed before the fix, the second passed and every reference passed all ten tests. Reviewers checked the fixtures independently of prompt development.
- The 80 pairs had matching initial model inputs after removing session identifiers. Each task started with a fresh disposable Git project and CLI home. We reversed task, client and setup order on repeat two. Each 20-session block started cold and kept one warm model slot.
- Codex CLI 0.177.4 and Claude Code 2.1.351 used Qwen3 4B Instruct on Ollama 0.40.22, temperature zero, 16,384-token context and at most 2,048 output tokens per call. Each session had one attempt with up to eight model calls including internal repairs. First-pass and eventual accuracy coincide.
- We measured 343 model calls, including failed attempts. Rates per million tokens were $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. Cost per pass divides all spending by completed requests. Setup and local tools had zero provider fees over 200 uses. The estimates exclude hardware and review time. No invoice was issued.
- The decision requires at least 30% savings per correct task, with 50% as the stretch goal, no first-pass decline overall or in either path or testing subset, metered exposure and defined costs, in each repeat and pooled at both prices. These small local trials cannot establish hosted savings or results on arbitrary projects. The experimental tip stays out of `ape setup`.

## Reproduce

Run these offline checks from the repository root with Node.js 22 or 24.

```sh
node eval/agent/snippet/run.mjs audit
node eval/agent/snippet/evidence.mjs verify
node --test test/snippet.test.mjs test/snippet-protocol.test.mjs test/snippet-view.test.mjs
```

For fresh measurements use a clean trusted checkout with Git, Node.js 24, the pinned local model and native clients. Set `APE_CLAUDE_BIN` if needed. This study-only MCP server is for the disposable synthetic projects. Keep it away from real projects. The collector checks client versions, reruns the mock before inference and resumes only after a complete matched pair of blocks.

```sh
node eval/agent/snippet/run.mjs mock
node eval/agent/snippet/run.mjs collect
node eval/agent/snippet/evidence.mjs blind
```

Give each independent reviewer a separate `snippet-review-N.local.json` from `.agent-local/trials/`. Change only `checks`, using four binary digits in rubric order. Run `node eval/agent/snippet/evidence.mjs replicate` to keep a new comparison local. The public evidence supports recomputing scores, votes, usage and prices. Keep reviewer forms, generated files and raw ledgers private.
