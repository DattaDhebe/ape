# JSON delivery after coding setup

When the user asks for a single raw JSON object, a Markdown fence can make a correct answer unusable. In 32 local attempts, removing that fence on clearly eligible replies increased exact Claude Code deliveries from **2 to 8**. The estimated cost per correct delivery fell **75%** because more replies passed. The model generated the same tokens at the same cost in both paths. **24 of 32 still failed.** This result covers a small set of English extraction requests with supplied data.

[Explore both agents, repeat orders and price assumptions](https://dattadhebe.github.io/ape/accept/#installed) · [Inspect the anonymous measurements](results.json) · [See the separate general setup](../automatic/README.md)

## Try it

Start at the root of a trusted Git project without existing project rules. You need Node.js 22 or 24, Git, Claude Code 2.1.351, Ollama 0.40.22 and the tested local `qwen2.5-coder:7b` model. The first npx invocation downloads APE from GitHub. If Claude Code is outside PATH, set `APE_CLAUDE_BIN` to its executable.

```sh
npx --ignore-scripts DattaDhebe/ape setup --agent all
npx --ignore-scripts DattaDhebe/ape ask claude
```

Review the setup preview and approve it. As the first request in a new launcher session, try this.

> A shop sold 8 pears. Return only a JSON object with keys item and count. Use the plural item name and a numeric count.

Check for `{"item":"pears","count":8}`. The launcher reports a decision on standard error and writes the reply on standard output. It can strip one fence around a valid object and preserves the text inside. It cannot fix wrong values. No skill command, extra inference, automatic retry or model switch is involved. For edits, use the installed project guidelines in your usual coding agent. This launcher is read-only and needs the relevant material in the request.

The [qualification check](../../../profiles/installed-policy.mjs) requires the fresh four-guide layout and receipt, no conflicting overrides, the tested client, model digest, provider, empty tool set, 12,288-token context, a cold server and no cached input. Warm turns, edited guides, unsupported versions, Codex and ambiguous requests that fail the checks keep the original reply. An instruction such as “Fix the API so it returns only a JSON object” concerns the program. Language checks can still miss a distinction. Add `--full` to bypass the filter. Use `setup --undo` to restore an unchanged recorded setup. Preserve any existing project rules.

## One call per task

The [original plan](https://github.com/DattaDhebe/ape/blob/b6ef781b0a172d28cbd7496779182fffad11090e/eval/agent/installed/plan.json) froze 31 synthetic tasks and 40 controls before inference. On each client, two repeats used opposite order. Each task began on a new cold, single-slot local server. We used the actual coding setup, stock roles, client defaults, isolated homes and no model tools. Codex CLI 0.177.4 used the local developer-message adapter. Both consumers received the very same generated reply. This isolates delivery from changes to the model or the instructions. It does not compare the cost of installing project rules against no rules.

Each row shows standard delivery followed by the stricter filter. First and eventual passes coincide here. Both pricing assumptions agree because the opening calls had no cache reads or writes.

| Client | First passes out of 32 | Repeat 1, then 2 out of 16 | Total USD per path | USD per pass | Savings |
| --- | --- | --- | --- | --- | --- |
| Claude Code | 2 → 8 | 1 → 4, 1 → 4 | 0.057292 | 0.028646 → 0.007162 | 75.0% |
| Codex | 17 → 20 | 8 → 8, 9 → 12 | 0.174977 | 0.010293 → 0.008749 | 15.0% |

Claude Code saved 75% per pass in both repeats. Codex saved 0% and 25%. No passing delivery regressed. Claude Code cleared the 30% and 50% thresholds here. Codex keeps the original reply. These repeats share the same 16 inputs and give limited evidence about new requests.

### Why the stricter check matters

A development request about an API exposed an ambiguity before scoring. We kept the original experiment and [froze an additional check](https://github.com/DattaDhebe/ape/blob/a55e94eb53ca7d9366185d58fa2dacf4c767c511/eval/agent/installed/safeguard.json) before inspecting the extra panel or scores. This check could only block a release. Both versions had to meet the target in each repeat at both prices with no lost passes, including after retries.

- The original filter selected 8 of 16 extractions and incorrectly selected 3 of 30 additional coding controls. Its exact first passes were 17/32 for Claude Code and 23/32 for Codex. Savings per pass were 88.2% and 26.1%. Codex crossed the threshold in just one repeat, making that comparison inconclusive. This filter stays off.
- The stricter check accepted 3 of 16 extractions. It left all 15 other tasks, 40 original controls and 30 additional coding controls alone. All declined requests and charges remain in the totals. The additional launcher checks for indirect requests about software output leave these selections unchanged. New regression examples are separate from the frozen panels.

## A downstream program that retries once

Only a parsing failure on an extraction could trigger a second call, using the same server, a new client session and a fixed reminder. A valid object with wrong values never earned another attempt. Each path paid only for calls it needed. The same 124 opening calls and 43 actual retries support both analyses. Do not add the two tables together. The launcher itself never retries.

| Client | Calls | First passes / 32 | Eventual / 32 | Estimated total USD | USD per eventual pass | Savings per pass |
| --- | --- | --- | --- | --- | --- | --- |
| Claude Code | 62 → 56 | 2 → 8 | 6 → 11 | 0.0669853 → 0.0650927 | 0.011164 → 0.005918 | 47.0% |
| Codex | 45 → 42 | 17 → 20 | 25 → 26 | 0.2030646 → 0.1966141 | 0.008123 → 0.007562 | 6.9% |

With discounted reads, avoiding six Claude Code retries reduced total spend by **2.8%**. Savings per eventual pass were 51.4% and 44.5% in the two repeats. Codex saved 0% and 13.7% per eventual pass. Neither path lost an eventual pass. Charging full input prices for reads changes pooled savings per eventual pass to 50.7% for Claude Code and 10.2% for Codex. The retry comparison cannot enable a filter.

## Other workloads

Both consumers delivered identical text for these tasks. Each client attempted five distinct tasks twice per workload. Zero passes make the cost per pass undefined.

| Client | Task | Passes out of 10 | By repeat | Total USD | USD per pass |
| --- | --- | --- | --- | --- | --- |
| Claude Code | Function repair | 2 | 0, 2 | 0.025104 | 0.012552 |
| Claude Code | Classification | 2 | 1, 1 | 0.016742 | 0.008371 |
| Claude Code | Writing | 4 | 2, 2 | 0.018360 | 0.004590 |
| Codex | Function repair | 0 | 0, 0 | 0.066127 | Undefined |
| Codex | Classification | 0 | 0, 0 | 0.053550 | Undefined |
| Codex | Writing | 4 | 2, 2 | 0.055230 | 0.013808 |

Claude Code repairs are inconclusive because the first repeat had no successes. Repairs required all eight executable tests. Classification required an exact label. Extraction required exact keys, types and values. Three independent blinded AI reviewers scored four rubric items for each of 18 distinct writing responses. They agreed on every item. This does not measure human preference or live repository edits.

**Pricing.** All costs are estimates. Local inference generated no provider bill. The illustrative USD rates per million tokens are $1 for input, $4 for output, $0.10 for cache reads and $1.25 for writes. The alternate view charges $1 for reads. Each path includes failures and any applicable retries. The local filter, tools and one setup over 200 requests have zero provider cost. Hardware, electricity and offline grading are excluded. Divide all applicable spend by successes, then subtract the ratio of filtered to standard cost per success from one.

## Reproduce the checks

Run these commands in a full source checkout. The npm archive contains the files the launcher needs to verify its evidence. Research commands and their full dependency tree require the checkout.

```sh
node eval/agent/installed/run.mjs audit
node eval/agent/installed/evidence.mjs verify
node scripts/export-installed.mjs
node --test "test/installed-*.test.mjs"
```

The audit checks the fixture hashes and reference repairs. Verification recomputes the original scores from the anonymous ledger. The export checks both plans and regenerates the comparison in the demo. Public totals cannot independently regrade private replies. With the pinned local clients and model, run `node scripts/check-installed.mjs` for separate fresh-session activation, bypass, API request, Codex fallback and uninstall checks.

For a new measurement use a separate checkout with the [pinned environment](plan.json). Run `node eval/agent/installed/run.mjs collect`, then `node eval/agent/installed/evidence.mjs blind`. Keep each review independent. In the three ignored `.agent-local/trials/installed/review-*.local.json` files, fill only `checks` with four binary digits in rubric order. Keep all replies, reviewer forms and logs local. The `replay` action checks the original private observations against the published ledger. New runs can differ. To produce an independent ledger, preserve the published file separately in the scratch checkout before running `node eval/agent/installed/evidence.mjs record`. It refuses to overwrite an existing file. A replacement ledger disables automatic activation until separately verified.
