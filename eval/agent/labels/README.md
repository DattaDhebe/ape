# Can a format check rescue single answers?

[Try the local check](https://dattadhebe.github.io/ape/accept/labels.html) · [Frozen replay](https://github.com/DattaDhebe/ape/commit/d4e1c6e148404157fb6ca0783b0d9cc1a797a6c5) · [Anonymous decisions](evidence.json) · [Separate output limit trial](../ceiling/README.md)

**No additional correct answers.** We checked all 240 original deliveries from the [six-language study](../constrained/README.md). No completed response contained a recoverable Markdown wrapper. Among the 154 replies that fit the format, **31 were wrong**. A label can be valid even when the classification is wrong.

| Client | Task | Correct before → after / 60 | Round 1 + 2 | Wrong value accepted | Format rejected | Incomplete | Tokens | Estimated USD per success |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Build triage | 31 → 31 | 15 + 16 | 9 | 9 | 11 | 299,529 | 0.0016942 |
| Codex | Dispatch ID | 28 → 28 | 14 + 14 | 8 | 17 | 7 | 300,165 | 0.0018515 |
| Claude Code | Build triage | 36 → 36 | 18 + 18 | 10 | 4 | 10 | 102,304 | 0.0012876 |
| Claude Code | Dispatch ID | 28 → 28 | 14 + 14 | 4 | 18 | 10 | 103,788 | 0.0017349 |

Both paths use the same calls. They have identical first and eventual accuracy, zero gains or losses and the same token counts and estimated spend, including every failure. Neither made a retry. Both had zero correct Kiswahili answers, leaving cost per success and savings undefined for those groups. Savings were 0% for every other language, workload, round and client at both prices. This retrospective check cannot establish that future retries would be avoided.

## Use in a host that expects one value

Choose the contract once in your application. Pass only the complete UTF-8 reply on standard input (up to 64 KiB). Keep the original for fallback. These checks run locally and do not change agent setup. The first use of npx downloads APE.

```sh
npx --ignore-scripts DattaDhebe/ape accept --label "code/infra/review"
npx --ignore-scripts DattaDhebe/ape accept --id "DX-/4/NONE"
```

- `--label` takes 2–32 distinct labels separated by slashes. Start with a Unicode letter, then use letters, combining marks, numbers, hyphens or underscores. Each label has at most 64 code points. The whole list can have up to 1,200 UTF-16 code units. No invisible formatting or case conversion.
- `--id` takes a prefix ending in a hyphen, a width of 1–16 ASCII digits and a literal for no result. The example accepts `DX-0042` and `NONE`. Leading zeros matter. Use uppercase ASCII letters and digits, starting with a letter, up to 12 before the hyphen and 24 in the absent value. That value may also contain underscores.
- Exit 0 emits just the value, without a newline. APE removes outer spaces, tabs and line endings, then accepts a bare value or a single pair of backticks, double-asterisk bold markers, or a three-backtick fence with no language or with `text`. Exit 1 declines prose, multiple answers and malformed or oversized input. Exit 2 means a usage or processing error. Neither failure writes a value to stdout.

Check the underlying fact before acting on the result. The [42 synthetic controls](controls.json) exercise the label filter separately from agent accuracy. All 12 expected acceptances and 30 declines matched.

## Reproduce

The [original study](../constrained/plan.json) fixed the requests, answer keys, two rounds, 200 uses and rates. Local Qwen3 4B Instruct issued no bill. Prices per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full pricing uses $1 for all input. Setup and local checks had no provider charge. The replay divides estimated spend by exact successes, including failed calls in spend.

```sh
node eval/agent/labels/replay.mjs verify
node --test test/accept-literal.test.mjs test/labels-replay.test.mjs test/labels-view.test.mjs
```

The offline check joins the published baseline charges and pass flags with the new format and delivery grades in schedule order. `published()` in [replay.mjs](replay.mjs) returns each language and round separately. Only the original collector can use `replay` to regrade the private replies and verify those flags. The public evidence omits reply text and logs.
