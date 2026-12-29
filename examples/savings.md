# Live savings for your project

[Preview the dashboard](https://dattadhebe.github.io/ape/savings/) · [See the benchmark](../README.md#agent-benchmark)

Run this command from your trusted project folder with Node.js 22 or 24 and Git. It enables local history only for this folder and prints a private loopback URL. Open it in a browser on this computer. Leave the command running and use another terminal in the **same folder**. Press Ctrl+C to close the dashboard. History stays enabled until you [disable it](#privacy-and-cleanup).

```sh
npx --ignore-scripts DattaDhebe/ape savings enable --live
```

The dashboard updates every three seconds. APE also prints a summary to standard error after each recorded turn. Run `npx --ignore-scripts DattaDhebe/ape savings` for a snapshot or add `--json` for numeric totals. With an installed CLI you can replace `npx --ignore-scripts DattaDhebe/ape` with `ape`. From a checkout you can run `node /path/to/ape/ape-entry.mjs`. Use `ape savings enable` for terminal tracking alone or `ape savings --live` to reopen the dashboard without changing the tracking preference.

Here is the terminal output for the last replay in the [recorded example](#what-the-numbers-mean).

```text
APE savings · estimated USD at project rates · only matched skips count as savings
This turn    · 1,693 tokens saved · $0.00170200 avoided
This session · 1,693 tokens saved · $0.00170200 avoided · 1 matched skip
This week    · 7,154 tokens saved · $0.00717200 avoided · 2 matched skips
This month   · 7,154 tokens saved · $0.00717200 avoided · 2 matched skips
Session use  · 1,693 tokens used · $0.00170200 spent
```

## Try a repeat

For self-contained read-only questions, install the chosen native CLI and Ollama with local `qwen3:4b-instruct`. Start at your trusted Git root. Use either command.

```sh
npx --ignore-scripts DattaDhebe/ape ask codex --4b --track --reuse
npx --ignore-scripts DattaDhebe/ape ask claude --4b --track --reuse
```

1. Ask a question whose answer will remain valid. Try `Which number is larger, 14 or 19? Return only the number.`
2. If the answer is correct, enter `/keep`. Repeat the exact question. APE checks the model, instructions, request and effective client context again. Only an exact approved match skips a model call.
3. Verify the replay and enter `/pass` or `/fail`. A rejected replay still skipped a call. The estimate measures use, not correctness. A `/retry` spends another call and adds its actual usage.
4. Use `/forget` to remove approved replies from memory or `/exit` to end the session. Only counters survive when history is enabled.

With history off, `--track` still shows an in-memory session estimate. The ordinary `ask` launcher and [approved local JSON lookups](fields.md) also report activity when history is enabled. An exact local lookup has no prior model receipt. It increases the local count without inventing a dollar amount. An external fallback launched by `fields` has unknown usage.

## See what the savings delivered

In an interactive `ape ask codex --track` or `ape ask claude --track` session, finish each task with `/pass` or `/fail`. With `--4b --track --reuse`, `/keep` also counts as a pass. Rate replies against your actual requirements. The tracker never infers accuracy from tokens or exit codes.

- **First-try passes** count tasks accepted on the first answer. **Eventual passes** also include tasks that succeeded after `/retry`. Both use tasks with a final rating as their denominator. Unrated tasks appear separately.
- **Rejected replays** count saved replies you rejected with `/fail` or `/retry`. The skipped call remains in the usage estimate. Any subsequent model call adds its full measured cost.
- **Estimated cost per success** divides spending on interactive tracked attempts, including failures and retries, by eventual passes. It stays blank if any of those tasks lack a rating or charge, or none passed. An unrated task at exit remains pending in that period. For the session, week and month the dashboard uses your configured rates.
- **At full input price** appears when pricing cache reads and writes as fresh input changes your cost per success. APE keeps all actual attempts, output charges and fees fixed. A rejected replay remains a skipped call, with only the subsequent model calls charged. If the full-price estimate is lower, write premiums or other cache pricing added cost overall.
- **Theoretical cache ceiling** estimates the largest further reduction per success from cheaper reads. Multiply fresh input tokens on tracked calls by the positive difference between the input and read rates per million, then divide by a million and by successful tasks. The calculation holds all results, retries, existing cache charges, output and fees fixed. Real prompts may have very little reusable text. A ceiling below 30% rules out reaching that target from read discounts alone. A higher ceiling gives no guarantee. This estimate requires complete ratings, known usage, positive spend and at least one success.
- **Which period counts a retry?** Each attempt adds usage to the day it runs. For task outcomes APE groups all attempts and their cost by the date of the first recorded answer. A task that spans midnight can therefore affect two usage periods but only one group of outcomes. Piped streams, one-shot requests, historical entries without ratings and local file lookups contribute only usage.

Run `ape savings --json` for the numbers. Each period with tracked tasks has a `quality` object. Its `spend` covers those tasks only, while the period’s main `spend` covers all recorded usage. With history disabled, ratings remain in memory for the current session.

Compare `quality.costPerSuccess` at your project rates with `quality.fullInputPerSuccess`. The corresponding totals are `quality.spend` and `quality.fullInputSpend`. Both per-success fields are `null` if a task is pending, a charge is missing or no task passed. Totals include the known charges. This comparison shows how your rates affect the same calls. It does not estimate the cost of running without APE.

## Unchanged code

When using `ape ask` with `--track`, watch for **Unchanged text** on standard error before rating a reply. APE compares the supplied snippet with the visible answer, including a replay. A match can be intentional. If you expected a repair, test the failing case before using `/keep`. Your rating, answer, token charges and retry decision stay under your control.

Paste a request ending in a named JavaScript function, or pipe a multiline request containing one language-tagged triple-backtick code block. An answer can be bare or inside one matching fence. The comparison preserves internal whitespace, normalizes CRLF and ignores a final newline. Extra prose, multiple fences, or more than 65,536 characters in either input can prevent detection. A different answer may still be incorrect.

The notice uses no extra model call, saves no code and never runs it. Omit `--track` or use `--full` to suppress it. The full mode also keeps the original references and reply, and cannot be combined with `--reuse`. [Try the check locally in the browser](https://dattadhebe.github.io/ape/tail/#unchanged).

### Check the context before rating a file-based answer

The local `ask` launcher has no file-reading tools. When a tracked request first mentions a document name such as `data/orders.csv`, APE prints a reminder on stderr. Include the relevant public text if the answer depends on it. Check the answer before using `/pass` or `/keep`.

The reminder works with both clients and in `--reuse` mode. It can also appear for a quoted filename or an instruction to leave a file alone. It opens no files, remembers only whether it appeared and leaves the answer and usage totals unchanged. Omit `--track` or use `--full` to suppress it. [Inspect the checks and limitations](../eval/agent/reading/README.md).

### Check formatting before retrying

If the entire answer is a single word from your request wrapped in Markdown, tracking can flag it once per session on stderr. Check whether the word is correct and the format matters before deciding to retry. The [notice](../eval/agent/label-hook/README.md#what-ships-in-tracking) leaves the raw reply intact. It never credits a saving or changes a rating. To suppress the notice, omit `--reuse` and add `--full`.

## Track native coding sessions

Project instruction files have no access to a provider’s billing records. To track work outside the launcher, pipe one of these native event streams to APE. These examples run your usual agent, with its own permissions and provider costs. Substitute your task.

```sh
codex exec --json "Summarize this project" | npx --ignore-scripts DattaDhebe/ape savings --from codex
claude -p --verbose --output-format stream-json "Summarize this project" | npx --ignore-scripts DattaDhebe/ape savings --from claude
```

The stream passes through unchanged to standard output. It may contain sensitive text. APE stores only numeric usage, never the stream. Codex reports cached reads inside input. Claude Code reports separate cache reads and writes. APE counts terminal usage once per turn and does not add intermediate messages. A turn can cover multiple calls. Provider-specific tool fees and subscription plans are outside the estimate. Use your shell’s pipeline failure handling when exit codes matter.

For other agents, send one UTF-8 JSON object per line to `ape savings --from usage`. Input, output, cache reads and cache writes are separate, non-overlapping counts. Optional `extraCost` adds USD for that turn.

```json
{"input":1200,"output":240,"cacheRead":800,"cacheWrite":0,"extraCost":0}
```

Send each charge through one path only. Replaying a file counts its usage again, at the time you sent it. A missing or invalid receipt is a gap. When a period contains gaps, spend and tokens cover only known usage.

## What the numbers mean

- **Latest turn** shows the most recent answer. A matched replay shows the estimated tokens and cost avoided. A model call shows its usage and spend. Rating the answer leaves this turn in place. A retry replaces it with a new turn and adds its charges to the totals. In `--json`, the optional `latest` field describes one turn already counted in the session.
- **Percentage saved** is estimated tokens saved divided by tokens used plus estimated tokens saved. For example, using 1,693 tokens once and skipping an identical call gives 1,693 ÷ 3,386, or 50%. The bar disappears if a turn lacks usage, a skipped call lacks a comparison or the denominator is zero. This describes token reuse alone. Accuracy and cost per successful task are separate measures.
- **This session** covers one launcher or pipeline invocation. Each terminal displays its own session. The browser and snapshot follow the session that most recently reported activity in this folder.
- **This week** begins Monday at local midnight. **This month** begins on the first day. The totals overlap. They cover recorded use only, with no retroactive import.
- **APE savings** price only exact replays of an approved answer. Each estimate uses the earlier call’s input, output and cache counts, excluding extra fees. The cost of regenerating the answer could differ. Native pass-through usage has no APE comparison, so an empty savings value is expected.
- **Cache pricing** compares metered input at the ordinary input rate with its price after cache discounts and write premiums. A negative value is an extra cost. Cache pricing is separate from APE savings.
- **Estimated spend** multiplies metered token counts by the selected USD rates per million and includes submitted extra charges. Local model use produced no provider invoice. Electricity, hardware and labor are excluded. The launcher’s separate `--track` rating summary uses its original illustrative prices.

The default rates are $1 for fresh input, $4 for output, $0.10 for cache reads and $1.25 for cache writes per million. To set a different price assumption, pass four comma-separated rates in that order. This reprices the entire folder history. For different model rates keep reports in separate folders or use one consistent illustrative price for comparisons.

```sh
npx --ignore-scripts DattaDhebe/ape savings enable --rates 1,4,0.10,1.25
```

The [recorded example](https://dattadhebe.github.io/ape/savings/) used two fresh sessions on 27 December 2026 with local Qwen3 4B Instruct. Each answered a short synthetic question, then reused its approved reply once. The question asked which number was larger, 14 or 19. All four replies returned 19. Codex recorded 5,458 fresh input and 3 output tokens. Claude Code recorded 1,690 and 3. Neither reported any cache tokens. Together the skipped calls represent an estimated 7,154 tokens and $0.007172 at the example rates. The two recorded calls cost an estimated $0.007172 across four accepted deliveries, or $0.001793 per success. The latest session was Claude Code. Weekly and monthly totals match because the two sessions took place on the same day.

An earlier check in a different project folder recorded 5,445 total Codex tokens and 1,671 Claude Code tokens. Each client again skipped one call. The combined estimate was $0.007128. Context size can change between runs, even for the same question.

## Privacy and cleanup

Tracking is off until enabled. Local history lives under `~/.ape/savings-v1/` in a directory named with a hash of your working folder. APE records timestamps, random session IDs, event types, numeric task and attempt counters, pass, retry or fail ratings and usage counts. It also saves your tracking preference and rates. No prompt, file contents, reply, key or project path is saved in this history. The server binds only to 127.0.0.1. Keep its random URL private. The public preview has only the recorded example and cannot read your history.

```sh
npx --ignore-scripts DattaDhebe/ape savings disable
npx --ignore-scripts DattaDhebe/ape savings clear --yes
```

Disabling stops new writes and keeps past totals. Clearing deletes this folder’s recorded usage and keeps the tracking preference and rates. Stop active sessions before clearing. The local usage file is limited to 16 MiB. If storage becomes unavailable, APE warns and continues with session-only estimates.
