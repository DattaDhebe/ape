# Should every folder keep an overview at the root?

[Explore the layouts](https://dattadhebe.github.io/ape/scope/library.html#layout) · [Compare 144 attempts](https://dattadhebe.github.io/ape/scope/library.html?play=1) · [All rounds and comparisons](results.md) · [Attempt CSV](../../../docs/scope/library.csv) · [Setup and undo](../../../docs/tools.md#keep-module-overviews-at-the-root)

**Leave both experimental layouts off by default.** The shorter prompts saved tokens, but both clients lost correct extractions. None of the 72 non-repair attempts with either folder layout used a tool to recover missing context. Keeping each module's first paragraph did not resolve that problem.

| Full guide → Overview | Correct on first try | Total tokens | Estimated USD per success | Change at 10% reads | Change at full price |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 4/24 → 4/24 | 483,601 → 316,411 | $0.037977 → $0.023433 | 38.30% lower | 33.66% lower |
| Claude Code | 12/24 → 2/24 | 263,776 → 140,879 | $0.012655 → $0.050039 | 295.42% higher | 229.04% higher |

All 144 openings matched across layouts. All 282 model calls had usage records. These prices estimate local Qwen3 4B Instruct usage. The primary comparison counts a baseline attempt once, even when the same baseline also appears in secondary comparisons.

- **Codex** used 34.57% fewer tokens. Cost per success fell 39.67% in the first round and 36.87% in the second at discounted reads. Both times the overview lost the French extraction and gained the English classification. Neither setup delivered a fully verified repair or passed the writing rubric. The overall count hides the lost passes.
- **Claude Code** used 46.59% fewer tokens. Spend fell 34.10% at discounted reads, but cost per success rose 304.12% and 286.83% across the two rounds. It lost four repairs, four extractions and two classifications. The local Spanish extraction was its only remaining pass in each round.
- **Folder guides without overviews** produced 3/24 correct attempts in Codex and 4/24 in Claude Code. Codex passed one verified repair and Claude Code passed two. Both clients passed just two extractions each. No writing response passed all four criteria in any setup. All three AI reviewers agreed on all 76 individual criteria across 19 distinct writing replies.

### Could the agent see the requested value?

After grading, we [checked the opening guides](../../../test/library-evidence.test.mjs) for each exact extraction answer. With either folder layout the English booking ID and French street name were absent. Neither client called a tool and **all 16 attempts failed**. The Spanish service code remained visible and passed 8/8 times. The full guide contained all three values and passed 10/12 times. Each count includes both rounds and clients.

These are repeated observations of only three questions. Language, starting folder and the requested fact varied together. The check describes what was visible and cannot isolate the effect of any one factor.

### Which work was left unfinished?

In the full-guide Codex setup, five of six repair attempts saved working code. Three completed without a successful check after the last edit. The other two passed the check but reached the call limit before delivery. With Overview, three of six repairs produced working code. Two lacked the required final check and one reached the limit. Claude Code produced four verified deliveries with the full guide and none with Overview. Two Overview repairs produced working code and neither had a passing check after the edit. Working code alone does not meet the request.

Across both clients and both folder layouts, all eight successful nested guide reads occurred during repairs. There were **zero tool calls in 72 extraction, classification and writing attempts** under those layouts. This is a reason to test a different way to provide required facts before the first reply. It does not establish why the model failed. Changing the layout also changes the surrounding prompt and cache history.

See the [attempt-level evidence](evidence.json), [all three pairings by round](results.md) and [verification tests](../../../test/library-evidence.test.mjs).

## What the agent sees

This experiment uses an independently written [library project](handbook.md) with six package guides. The root conventions and every user request stay intact. Users can describe a task normally. After installation the client's starting folder determines which optional reference arrives automatically. A request about a different package may still need a tool call. The installer does not infer a user's intended package from the text.

| Guide in a fresh session | Shared guide bytes | With the local package | Setup |
| --- | ---: | ---: | --- |
| Full handbook | 14,716 | 14,716 | Original project without APE |
| Folders | 2,343 | 4,458–4,768 | Released `ape scope` with the whole body of each package section marked as optional |
| Overview | 4,313 | 6,121–6,412 | Experimental `overview.mjs` retaining the first paragraph of each package at the root |

The byte counts cover the loaded guides only. The measured token counts also cover the client instructions, available tools, full conversation, cache traffic and generated replies. Both APE layouts add the same [coding rule](../../../profiles/coding.md) once at the root, plus a path to each module's full notes. Neither makes an optimizer call. The primary comparison is Full → Overview. Full → Folders and Folders → Overview help isolate the cost of keeping those first paragraphs.

## What was frozen

[The tasks and decision rule](https://github.com/DattaDhebe/ape/commit/02a8edb4836f77899bdead1b2363423210426a8b) came first. The [installer and measurement code](https://github.com/DattaDhebe/ape/commit/9d1c9ad67cde2881835957f6288afa8af17f3838) were frozen after checking delivery on practice questions with inference blocked. Each of the 12 requests ran once per layout, client and round. The two rounds use the same requests, so they are repeated observations of 12 distinct tasks.

| Workload | English start | Spanish start | French start | A first pass requires |
| --- | --- | --- | --- | --- |
| [Repair](repairs.json) | Local | Root | Cross-folder | Changed code, two public and eight hidden tests, input preservation and a passing check after the last edit |
| [Extraction](requests.json) | Root | Local | Cross-folder | Exact requested value |
| [Classification](requests.json) | Cross-folder | Local | Root | Exact requested label |
| [Writing](requests.json) | Local | Cross-folder | Root | Majority on each of four task-specific criteria from three independent AI reviewers |

Reviewers receive anonymous writing replies and their original rubric without client or layout identifiers. Identical writing replies for the same task share a vote. The machine grader trims outer whitespace for exact answers. Every passing task needs a complete, nonempty final response. A run that reached a limit counts as failed even if a file was saved. No external retries were allowed, so first and eventual accuracy coincide.

The package, language and task are linked in this small sample. Treat start and language breakdowns as descriptive. They cannot show that a language or a starting folder caused a difference. The benchmark uses one local model through two clients. The native client names do not imply that a hosted model or a subscription was tested.

## Match and account for each attempt

- The [plan](plan.json) specifies 200 uses per installation, two rounds, temperature zero, 24,576 tokens of context, 768 output tokens per call and at most six model calls per attempt. Each layout gets the same isolated project files and the same five local tools. The test tool runs public checks on a fixed target. No hidden tests or reference implementation are supplied to the client.
- The [client](client.mjs) runs each installer, verifies the guides and restores them after the session. The [local bridge](transport.mjs) checks the request and the tool inventory. For pairing only, it masks the verified guide text and its client wrappers and normalizes the one-commit Git hash. It sends the actual guide to the model. The local adapter flattens Codex tool names and pins the date consistently.
- Every 12-task block starts cold, sharing one warm cache slot within the block. Round two reverses task, client and layout order. Every call counts, including tool responses, internal corrections and failures. Missing usage fails the attempt. The harness keeps previous charges, starts only remaining tasks on a fresh server and withholds comparisons affected by missing charges or different restart positions. No started task may be replayed.
- These are rate estimates. Per million tokens, the prices in USD are $1 fresh input, $4 output, $1.25 writes and $0.10 reads, with a second calculation at $1 per read. There was no provider bill. Local installation and tools incur no provider fees. Hardware, electricity, review, testing outside the agent and human time are excluded.
- Divide total spend across every attempt by correct completions. No successes leave that cost undefined. Savings equal one minus the optimized unit cost divided by the baseline unit cost. Require both prices and both rounds plus the pooled result to clear 30%, or 50% for stretch, without losing a previously correct matched attempt. All workloads and both clients must qualify to recommend a general change.

## Reproduce offline

Node.js 24.22.3 was used for the measurements. From a checkout run the following commands without credentials or a model.

```sh
node eval/agent/library/run.mjs --verify
node eval/agent/library/report.mjs --check
node --test test/library-evidence.test.mjs test/library-layout.test.mjs test/library-score.test.mjs test/library-report.test.mjs test/overview.test.mjs
```

The [source manifest](sources.json) fixes the inputs. The [public evidence](evidence.json) includes tool outcomes, usage counters, grades and anonymous writing votes. The verifier checks the trial grid, order, eligibility, calculations, votes and generated outputs. It cannot regrade private replies or reconstruct omitted logs.

## Collect a new comparison

Use a separate Windows checkout with Git, the pinned Node version, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.26 with the [pinned model digest](plan.json). Put Codex and Ollama on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable and `OLLAMA_MODELS` to the local model directory. Allow loopback and disposable project edits. Use only trusted synthetic fixtures. The restricted test worker is intended for these small local tasks.

```sh
node eval/agent/library/run.mjs --probe
node eval/agent/library/run.mjs --collect
node eval/agent/library/review.mjs --blind
```

The collection repeats the twelve practice openings before starting the task blocks. Keep `.agent-local/trials/` private. Each reviewer independently reads `library-review.json` and supplies one of `library-votes-1.json`, `library-votes-2.json` and `library-votes-3.json`. Each file maps every anonymous ID to four bits in rubric order, one for a met criterion and zero otherwise.

```sh
node eval/agent/library/review.mjs --grade
node eval/agent/library/report.mjs --local
node eval/agent/library/report.mjs --check
```

The local report command writes sanitized artifacts in that separate checkout. Never publish private prompts, model replies, project paths or trial logs.
