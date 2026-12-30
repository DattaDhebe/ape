# Can an approved example save calls on new records?

[Try four projects](https://dattadhebe.github.io/ape/fields/#repeat-lookup) · [Use a public file locally](../../../examples/fields.md#repeat-a-lookup-in-any-language) · [All results](results.md) · [128 attempts](../../../docs/fields/known-query.csv) · [Frozen protocol](https://github.com/DattaDhebe/ape/commit/44d2a4ccb02a0b746b8056ef05678344efff8af3)

**[Follow-up with a stronger baseline](../refresh/README.md)** · A separate 448-attempt test gives the original agent the full data, edits files between requests and mixes lookups with code, classification and writing.

**The 50% stretch goal held for Claude Code on this extraction mix only.** We deliberately made half the requests exact repeats with new IDs. Four fictional projects cover English, Spanish, French and Japanese. An owner approval was simulated once per project. Of the 128 attempts, 96 used native clients and 32 were answered locally. All 180 model calls used Qwen3 4B Instruct on Ollama. Usage was complete. There were no provider bills.

**The benchmark requires raw, machine-readable JSON.** The requests ask for a JSON object but do not all explicitly rule out a Markdown wrapper. The evaluator rejects wrapping, commentary and missing source evidence even if the visible values would satisfy a human reader. The published counts cannot separate syntax failures from wrong values. No model replies were retained for rescoring.

| Measure, original → APE | Codex | Claude Code |
|---|---:|---:|
| Correct on first attempt | 0/32 → 16/32 | 2/32 → 18/32 |
| Correct on changed requests | 0/16 → 0/16 | 2/16 → 2/16 |
| Model calls | 54 → 30 | 70 → 26 |
| Total tokens | 294,152 → 163,840 | 155,295 → 56,916 |
| Token reduction | 44.30% | 63.35% |
| Estimated total spend | $0.085217 → $0.064546 | $0.089681 → $0.043746 |
| Estimated spend reduction | 24.26% | 51.22% |
| Estimated cost per success | Undefined → $0.004034 | $0.044841 → $0.002430 |
| Estimated reduction per success | Undefined | 94.58% |

The table uses a 90% cache read discount. At full read prices the Claude Code estimate fell 95.86% per success. Both rounds cleared 50% at both prices. **Only two baseline answers passed**, so the large percentage reflects a ninefold increase in the denominator as well as a decrease in spend. A stronger baseline or fewer repeats could narrow the gain substantially. Codex had zero baseline passes, so neither price supports a percentage claim per success.

**Every gain came from a local lookup.** No model answer on the same-wording subset passed the complete rubric. On the changed requests, even the native path had nearly the same token totals under both setups, yet its estimated cost increased. At discounted cache prices, Codex went from $0.0454117 to $0.0645457 (**42.13% more**). Claude Code went from $0.0434719 to $0.0437457 (**0.63% more**). Skipping calls changes which prompts can reuse earlier tokens. No paired first passes were lost, and neither setup's pass outcomes changed between repeats.

The declines in total tokens and price cannot be extrapolated to code repair, writing, classification, rephrased requests, other models or hosted services. This experiment covers applications whose owners can approve the same projection on a stable public table. The [raw counts](evidence.json) include failed and deferred attempts.

## What the user approves

For example, an owner asks “Busca SM18 en semillas.json y devuélveme los campos cultivo y disponible en un objeto JSON.” The [matcher](../../../docs/fields/repeat.mjs) finds the record ID, file and literal output fields. The owner explicitly confirms the exact projection. APE then answers the same request with a different ID from the approved table. It checks the version again before every answer. It never stores a prompt or result on disk.

This comparison measures a [session resolver](../../../profiles/known-query.mjs) in front of the clients. It runs in the terminal with `ape fields --repeat`. In the experiment a deterministic owner callback confirms the exact key and output fields from the project specification. Ordinary project instructions alone cannot intercept a prompt or skip the model. There is no change to standard installation.

The [earlier multilingual parser](../local-files/README.md) missed all eight applicable requests. This trial uses independent projects and explicit reusable wording. These are different tasks. No before-and-after comparison between the two panels is valid.

## How to read the results

- **What is new.** The user specifies one ordinary example per project. Subsequent records have different IDs. Their values come from the current approved public file. There is no answer cache. The model receives neither the example nor the owner's field selection.
- **What must stay the same.** The file version and every character of the request outside its ID must match. The experiment has two such requests, one paraphrase and one change of fields per project. The local setup sends misses unchanged to the same client and model. It never retries a started session.
- **What counts.** Each attempt must return the exact typed values and key set in a single raw JSON object. Surrounding commentary, fences, duplicate keys or missing evidence of the source fail. A model answer needs an actual source result in a metered turn. Each public table occupies one line, so an eligible nonempty range or search hit contains the whole record set. A local answer requires a successful read of the approved file. One attempt per session makes first-attempt and eventual accuracy identical.
- **What was held constant.** Both arms have the same files, project instruction, model, settings and client access. The two model paths compare opening input digests after normalizing transport metadata and a Git commit identifier. For a direct lookup there is no model input to compare. The matched pair uses the same original request and project data. The scripted practice checks are outside the scored sessions.
- **Cache and order.** Every group of four starts cold, then shares one local cache slot. Skipping calls can affect later cache hits. Round two reverses project, agent, setup and request order. It does not eliminate all generation variance. There is one project per language, so no ranking of languages is supported.
- **Price assumptions.** Local setup, reading a file and tool execution incur zero provider fees, with setup counted once at 200 uses. Counts include calls on failed attempts. Prices per million tokens are $1 fresh input, $4 output, $1.25 cache writes and $0.10 or $1 cache reads. No provider bill, labor cost, electricity or hardware expense was measured.
- **Decision.** Compare all 16 requests per round and both rounds together per client. Require at least 30% or 50% lower estimated cost per success under both prices in each view and no first-pass regressions, lost paired passes, mismatches, missing charges or incorrect local replies. An improvement on only the selected requests cannot qualify the workload. A group with no correct answers has undefined cost per success.

## Reproduce

Use Node.js 24 and Git from the repository root. The offline screen checks the frozen files and uses disposable projects. The report regenerates the public tables, demo and CSV from numeric evidence.

```sh
node eval/agent/known-query/run.mjs --verify
node --test test/known-query.test.mjs test/known-query-report.test.mjs test/local-files-score.test.mjs test/fields-cli.test.mjs
node eval/agent/known-query/report.mjs
```

For independent inference, use a clean checkout with Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.26. The original collection used Windows and the [pinned local Qwen3 4B Instruct model](plan.json). Set `APE_CLAUDE_BIN` if needed and `OLLAMA_MODELS` to the model directory. Allow loopback access and disposable test projects. Both connectors use the same [controlled project tools](../boundary/tools.mjs), temperature zero, 24,576 tokens of context, up to 2,048 output tokens per call and eight calls per request.

```sh
node eval/agent/known-query/run.mjs --controls
node eval/agent/known-query/run.mjs --collect
node eval/agent/known-query/run.mjs --report
```

Collection repeats the scripted checks. It keeps the local ledgers under `.agent-local/trials/` and refuses to overwrite started sessions. Resume only at complete four-attempt boundaries. The final command validates and summarizes completed ledgers locally. To rebuild the public-format files from a completed local collection in your checkout, use `node eval/agent/known-query/report.mjs --local`. The exporter validates its fixed fields and reads the fictional examples from the frozen dataset. Keep personal prompts and raw logs private.
