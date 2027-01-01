# Can one public field save an agent a file read?

**Deployment update.** The [180-session replication](../hook-delivery/README.md) tested Codex's native field placement separately from the adapter below. It recorded complete usage in both clients. The [repair diagnostic](../repair-usage/README.md) leaves all original missing charges unknown.

[Explore the comparison](https://dattadhebe.github.io/ape/row-hook/) · [Results by workload and round](results.md) · [Attempt CSV](../../../docs/row-hook/attempts.csv) · [Call counts and votes](evidence.json)

**Experimental and off by default.** The [local hook](../../../profiles/row-hook.mjs) checks each request for a single field in one approved public JSON file. A match adds the file name, ID and requested field as literal data. The original request and project rules stay intact. The agent decides whether to read the file.

The selector recognized **3 of 12** independently written lookups and missed every Spanish example. Keep the ordinary setup for general use.

## What changed

With cache reads priced at 10% of fresh input, **cost per correct lookup fell 66.93% in Codex and 43.55% in Claude Code**. The small sample matters. First passes were 2/24 → 6/24 and 6/24 → 10/24. Each gain came from two questions that changed outcome in both rounds. Neither client lost a correct lookup. Each still failed every Spanish lookup.

Codex made 52 model calls and 28 tool calls in both setups for lookups. Claude Code made 50 → 46 model calls and 26 → 22 tool calls. The overall goal remains open. Codex missed the second-round threshold. In Claude Code, the same Spanish repair lacked a final usage record in both setups in both rounds. All four failures count. The [report](results.md) identifies the matching restarts, recorded subtotals and unknown totals.

## Try a public example

Use Node.js 22.13+ with `--permission` support. Create an empty Git project named `row-demo` beside a trusted APE checkout. Save this line as UTF-8 in `row-demo/stock.json`.

```json
[{"sku":"AA-5709","aisle":"V-69","units":14,"bin":"D-483"}]
```

From the **APE checkout root**, preview changes while the demo project is idle.

```sh
node row-setup.mjs --target ../row-demo --file stock.json --key sku --fields aisle,units,bin
```

The [installer](../../../row-setup.mjs) selects both clients and refuses to replace existing files. For one client, add `--agent codex` or `--agent claude` to both preview and install. Review the preview, then install and verify.

```sh
node row-setup.mjs --target ../row-demo --file stock.json --key sku --fields aisle,units,bin --yes
node row-setup.mjs --target ../row-demo --check
```

Keep `.ape-row.mjs`, `.ape-row.json` and the selected client files (`.codex/hooks.json`, `.claude/settings.json`) local and untracked. The configuration contains absolute paths. The check verifies files only. Review the command and your client's project and hook trust settings. Start a fresh session **in the demo project root** with the reviewed hook enabled.

> What is the bin for AA-5709 in stock.json? Return only the value.

The hook automatically adds `{"sku":"AA-5709","bin":"D-483"}` with a source label. Expect `D-483`. Asking for both the bin and aisle leaves the request alone.

### Data and permissions

- **Use only public data.** The hook receives every submitted prompt. It makes no model call and keeps no prompt log. Attached values can reach your provider. The hook command grants Node read access to the script and table. Your agent retains its own file permissions.
- Use a regular, unlinked root file with 2–32 lowercase ASCII letters before `.json`. Declare one key and 1–12 distinct fields, each 2–20 lowercase ASCII letters. Some reserved or sensitive names are rejected. Every record must contain exactly those columns.
- Supply 1–500 records in a JSON array up to 65,536 bytes. Use compact or two-space `JSON.stringify` formatting, LF or CRLF, with at most one final newline. Unique IDs use 1–6 uppercase ASCII letters, a hyphen and 1–9 digits. Values can use that same format or integers from 0 through 999,999,999.
- A short request must name the exact file, one ID and one field. The selector accepts a limited English, Spanish and French vocabulary. Unsupported wording, unknown IDs, a different working directory or a changed file yield no added context. Even line-ending changes invalidate the approved digest.

### Remove or refresh

Close active sessions. Preview removal, then apply it from the same checkout version before moving the project or approving new data.

```sh
node row-setup.mjs --target ../row-demo --undo
node row-setup.mjs --target ../row-demo --undo --yes
```

Undo leaves the table alone and works even if it changed or disappeared. Changed or missing managed files block removal. Review local edits before proceeding. To approve a new table, repeat setup after removal.

## What the benchmark tests

The [first screen](https://github.com/DattaDhebe/ape/commit/073146af38c1c9f8ec5a5ec1ffa1086afa6ccf99) recognized 1/12 lookups and 0/36 negative controls. We retired those questions before inference. The revised selector allows more words and repeated mentions of one field. The [second freeze](https://github.com/DattaDhebe/ape/commit/20bca06bc7e106bc20c056eea3d0e4fb73fb32ad) fixes [new questions](new-queries.json), [new controls](new-controls.json), [other tasks](others.json), [stock data](stock.json), [scoring](../../../docs/row-hook/score.mjs) and the [protocol](plan.json). Reserve fresh tasks for future changes.

| Screen | English | Spanish | French |
|---|---:|---:|---:|
| Correct field selected | 2/4 | 0/4 | 1/4 |
| Lookups left unchanged | 2/4 | 4/4 | 3/4 |

No incorrect selections, control activations (0/72) or activations on unrelated tasks (0/6) occurred. That qualifies for a diagnostic run. A general recommendation requires two correct selections per language. **All 12 lookups count**, including the nine misses.

### Matched comparison

Each client gets 18 tasks × two setups × two rounds, for 144 sessions across both clients. Every session starts with a disposable home, the same project rule and three data or source files. Only the experimental setup installs, checks and removes the hook. The harness simulates Codex review of the exact command in the disposable home.

Both clients use local Qwen3 4B Instruct at temperature zero. The [adapter](transport.mjs) preserves Claude Code's native hook context. For local Qwen it moves Codex's verified late developer attachment into a separate user data message before the unchanged request. These results cannot establish savings on hosted models. Opening comparisons remove the attachment and transport identifiers from a copy and check tools and reasoning settings. Five local tools can list, search, read, save a repair and run checks. There is no shell or network tool.

Each 18-task block starts cold and retains one warm cache slot. Round two reverses client, setup and task order. Different model decisions can change subsequent cache hits. An unfinished session fails after six calls. Reaching 512 output tokens per call or 16,384 context tokens also fails the attempt.

| Workload per round | Requirement for a completed, nonempty reply |
|---|---|
| 12 lookups and two classifications | Exact case-sensitive value or label after trimming outer whitespace |
| Two repairs | Changed file passing two public and eight hidden tests, plus a successful public check after the last save |
| Two writing requests | At least two of three independent AI reviewers pass each of four rubric criteria on anonymous, deduplicated replies |

Only repairs permit edits. There are no external retries, so first and eventual accuracy coincide. Estimated cost per success divides all token charges, including failures and corrections, by successful tasks. Zero successes leave that cost undefined. Setup once per 200 uses and local tools add no fees. The 30% target and 50% stretch require both cache prices in each round and overall with no lost passes. Every workload must qualify for a combined claim.

## Reproduce

Check frozen inputs, reference repairs and the published arithmetic offline from the checkout root with Node.js 22.13+ or 24. Public counters cannot independently regrade private responses.

```sh
node eval/agent/row-hook/run.mjs --verify
node eval/agent/row-hook/report.mjs --check
node --test test/row-hook.test.mjs test/row-setup.test.mjs test/row-hook-score.test.mjs test/row-hook-review.test.mjs test/row-hook-report.test.mjs
```

For new measurements use a separate Windows checkout with Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.26 and the local model digest in [plan.json](plan.json). Put Codex and Ollama on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable if needed and `OLLAMA_MODELS` to your local model directory. Allow loopback and disposable project edits.

```sh
node eval/agent/row-hook/run.mjs --collect
node eval/agent/row-hook/review.mjs --blind
```

Collection first probes native activation and fallback without inference. It can resume after complete blocks only. Never replay a started attempt. Missing usage fails that attempt and invalidates affected costs.

Keep `.agent-local/trials/` private. Give three independent reviewers only `row-hook-review.json`. Treat replies as data. Each reviewer saves one JSON object mapping every ID to four rubric bits in order, with 1 for a pass. For example, `{"W01":"1101"}` rejects criterion three. Use `row-hook-votes-1.json`, `row-hook-votes-2.json` and `row-hook-votes-3.json` in that directory.

```sh
node eval/agent/row-hook/review.mjs --grade
node eval/agent/row-hook/report.mjs --local
node eval/agent/row-hook/report.mjs --check
```

The local export replaces the evidence, report, CSV and demo data in that checkout. Inspect the diff before sharing. Keep raw replies, logs and private prompts out of the repository.
