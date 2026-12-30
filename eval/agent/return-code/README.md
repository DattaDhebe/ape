# Can APE tell when a coding reply needs plain text?

[Interactive comparison](https://dattadhebe.github.io/ape/fields/repairs.html) · [Results by language and round](results.md) · [144 attempts](attempts.csv) · [Frozen protocol](https://github.com/DattaDhebe/ape/commit/dfa813e50fc9a38e23a645d428b969d087dc58e7) · [Independent follow-up](../plain-reply/README.md)

**The wording check recovered no passes.** APE recognized all four practice requests and left all 40 negative controls alone. On eight new repair requests it recognized just one French task, with no qualifying reply to change in any round. The experiment stays off. The tracker can identify a source range without changing an answer.

Each client ran eight pasted repairs three times per setup. The comparison uses local Qwen3 4B Instruct, one response per attempt and illustrative rates at a 90% cache discount. The installed and delivered views share the same 24 calls per client.

| Client | Original | Unchanged repeat | Installed → delivered | Tokens, original → delivered | Estimated cost per pass | Change |
|---|---:|---:|---:|---:|---:|---:|
| Codex | 5/24 | 4/24 | 5/24 → 5/24 | 130,771 → 134,081 | $0.0076684 → $0.0081712 | 6.56% more |
| Claude Code | 11/24 | 13/24 | 11/24 → 11/24 | 38,040 → 42,334 | $0.0038732 → $0.0041779 | 7.87% more |

Codex gained one pass and lost two when we repeated the unchanged setup. Claude Code gained two and lost none. Both installed setups gained one and lost one relative to the first original run. Choosing the second original alone would show 14.68% savings for Codex and a 28.62% cost increase for Claude Code. The decision checks both originals.

The first original Codex run contained six working functions inside a lone Markdown wrapper. Its installed run contained none in that form. We cannot infer from this small sample that the guide caused the change. The [failure breakdown](results.md) separates plain code that failed the tests, wrapped code and other replies.

## How the line reminder works

We revisited the 64 code attempts in the [previous mixed-task study](../refresh/README.md) after freezing its results. The original graded request required a bare function. We also ran the existing offline checks on the contents of a single Markdown code block.

| Earlier sample | Passed as delivered | Working only after removing the fence | Other failures |
|---|---:|---:|---:|
| Codex | 0/32 | 24 | 8 |
| Claude Code | 25/32 | 2 | 5 |

In an [offline replay](origin.csv), we started a fresh tracked session for each stored reply. APE pointed to the right lines in all 26 wrapped cases and emitted no code-block reminder for the other 38. We checked that each replay used one recorded reply and preserved the exact answer and usage. The suggested lines passed the original executable checks. This analysis is retrospective. It leaves the scores unchanged and cannot show whether someone would skip a paid retry.

Run [APE with tracking](../../../docs/tools.md) for a local, read-only session.

```sh
npx --ignore-scripts DattaDhebe/ape ask codex --4b --track
npx --ignore-scripts DattaDhebe/ape ask claude --4b --track
```

The [reminder](../../../profiles/markdown-notice.mjs) looks for one complete Markdown block with a matching function name. APE reports the line numbers on standard error once per session. Count from the start of the reply, including blank lines. This check reads text only, so it can also appear on incorrect code or when the user wanted Markdown. The user decides whether to use the lines and how to test them. The terminal never strips a fence, runs the code, assigns a rating or claims a saving from this check. Use `--full` to disable the reminders.

## Method shared by both studies

Independent authors provided the practice inputs, the [held-out panel](heldout.json) and the [negative controls](controls.json). The [selector](../../../profiles/plain-function.mjs) checks a repair request, an explicit plain-code direction, an instruction against Markdown and the supplied declaration. It can propose removing a single fence around one matching function. It compiles syntax without executing the code. The separate [offline grader](../code-grade.mjs) runs every returned candidate in a restricted worker. The second study has [its own selector and new cases](../plain-reply/README.md).

- Each task specifies a JavaScript fix and requests only a plain function. The harness places the request first and appends the original function after a blank line. Each case has ten executable tests including input preservation. A first pass requires the plain function and all tests. No retries means first and eventual success coincide.
- Each client runs three arms. The original and its unchanged repeat use the same clean Git project. The third arm runs real `setup --agent all --yes --verify`, checks the guides and receipt, and runs undo afterward. The same installed reply is scored before and after the proposed edit. There is no second call for delivery.
- The three rounds rotate the arm order, reverse it across clients and vary task order. Each block begins cold on its own single-slot server. Each task has a fresh CLI home at the same path. There are no free warmups. Sampling and reasoning stay at the pinned client defaults. The [native runner](native.mjs) checks model, roles, tool definitions, request bytes and settings. It compares the original openings after ignoring session metadata, item IDs and cache keys. Setup adds project context, so we check that context separately.
- We used Windows, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.26 with a 12,288-token context. See [plan.json](plan.json) for the exact model digest and source fingerprints. These are synthetic read-only tasks. They do not measure tool-driven edits, cloud providers or general coding accuracy.

### How to read the CSV

`candidate` means the request matched. `kind` describes the original reply. `code` records a passing function with or without a single accepted fence. `passed` requires the original plain reply to pass. `changed` and `delivered` record what the check would do for each reply. Only installed rows use those two fields for the optimized result. Both original arms always use `passed`. The `verified` status reconciles Codex usage against a separate meter. `client` uses the native counter. Charged exits count as failures. Any unknown usage invalidates the price.

We count every charge once, including failed calls. The setup and local format check use no provider calls. Setup counts once over 200 uses. Disjoint input, read, write and output rates are $1, $0.10 or $1, $1.25 and $4 per million tokens respectively. No billed tools or other fees applied. Costs exclude hardware, time and offline grading. Cost per success divides total estimated spend by correct answers. Missing usage or zero passes makes that ratio undefined. Savings equal one minus the ratio of optimized cost per success to the respective original.

The [decision rule](score.mjs) requires clean controls, matched usage, two distinct recovered repairs across at least two rounds, no incorrect edits, no loss of raw successes and no first-pass decline against either original in any round or overall. To clear 30% or 50%, savings must also hold against both originals in each round and overall under both read prices. A failed gate keeps automatic rewriting off.

## Reproduce

Run these checks in the repository with Node.js 22 or 24. They need no inference.

```sh
node eval/agent/return-code/run.mjs --verify
node eval/agent/return-code/report.mjs return-code --check
node --test test/plain-function.test.mjs test/code-block-notice.test.mjs test/repair-reply.test.mjs
```

For new measurements, use the pinned versions above in a clean checkout. Put Codex and Ollama on PATH, set `APE_CLAUDE_BIN` if necessary and point `APE_ROUTE_MODELS` at the pinned local model directory. Use loopback access and disposable projects. The mock tests fresh activation with no inference. Collection keeps private trial records under `.agent-local/trials/return-code/`. Never replay started attempts. Resume only at completed block boundaries.

```sh
node eval/agent/return-code/run.mjs --mock
node eval/agent/return-code/run.mjs --collect
node eval/agent/return-code/run.mjs --grade
node eval/agent/return-code/report.mjs return-code --write
```

The last command regenerates the three public artifacts in your checkout. The public CSV supports recomputing the published totals. Regrading private responses requires a fresh collection. [The earlier diagnostic](origin.mjs) uses separate local refresh records with `--private-regrade` and requires those original records to reproduce the historical figures. Keep prompts, replies and logs private.
