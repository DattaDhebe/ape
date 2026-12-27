# Can a fixed answer format reduce cost?

[Try all six languages](https://dattadhebe.github.io/ape/languages/constraints.html) · [Download the CSV](../../../docs/languages/constraints.csv) · [Public evidence](evidence.json) · [Study plan](plan.json)

**Both clients answered more questions correctly and generated fewer tokens.** Codex went from 59 to 70 correct answers out of 120, at 23.2% lower estimated cost per success. Claude Code went from 64 to 66, at 6.7% lower cost per success. Total token counts fell by less than half a percent on each client. Neither client reached the overall 30% goal. The constraint remains experimental.

## What changed

We compared the same unmodified requests with and without an [output constraint](../../../profiles/constrained.mjs). This experiment applies to applications that already require one exact answer. A build service accepts a routing label. A dispatch service accepts one confirmed ID or `NONE`. The host knows the format in advance. It has no access to the expected answer for any example.

The application supplies the same contract for every case of a workload in all six languages. In the plain configuration the local model writes freely. With the constraint active the provider decodes one JSON string matching a fixed list or pattern. The host validates and unwraps that string before the client receives it. It never extracts an answer from surrounding text or silently repairs an invalid answer. Neither configuration needs a prompt rewrite, an extra model call or a user command.

## Results

The tables show **plain → constrained**. All token and cost totals include failures. The first table uses discounted cache rates. The aggregate rows are descriptive and include both workloads. We make decisions separately for each language, agent and workload.

| Client | Task | Passes | Lost / gained | All tokens | Output tokens | Estimated spend | Cost per success | Savings |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Both | 59/120 → 70/120 | 5 / 16 | 599,694 → 597,383 | 3,676 → 1,365 | $0.104360 → $0.095116 | $0.001769 → $0.001359 | +23.2% |
| Codex | Build triage | 31/60 → 42/60 | 1 / 12 | 299,529 → 298,011 | 2,057 → 539 | $0.052519 → $0.046447 | $0.001694 → $0.001106 | +34.7% |
| Codex | Dispatch ID | 28/60 → 28/60 | 4 / 4 | 300,165 → 299,372 | 1,619 → 826 | $0.051841 → $0.048669 | $0.001851 → $0.001738 | +6.1% |
| Claude Code | Both | 64/120 → 66/120 | 12 / 14 | 206,092 → 205,191 | 3,594 → 2,693 | $0.094929 → $0.091325 | $0.001483 → $0.001384 | +6.7% |
| Claude Code | Build triage | 36/60 → 34/60 | 10 / 8 | 102,304 → 102,452 | 1,592 → 1,740 | $0.046352 → $0.046945 | $0.001288 → $0.001381 | −7.2% |
| Claude Code | Dispatch ID | 28/60 → 32/60 | 2 / 6 | 103,788 → 102,739 | 2,002 → 953 | $0.048577 → $0.044381 | $0.001735 → $0.001387 | +20.1% |

### What changed in each language

The last column applies the decision rule across both prices, both rounds and the pooled result. A positive savings number means a lower estimated cost per success. A dash means at least one setup had no successes.

#### Codex

| Task | Language | First round | Second round | Lost / gained | Tokens | Discounted savings | Full savings | Target |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Build triage | English | 3/5 → 3/5 | 4/5 → 3/5 | 1 / 0 | 48,822 → 48,897 | −20.1% | −17.4% | Unproven |
| Build triage | Arabic | 1/5 → 3/5 | 1/5 → 3/5 | 0 / 4 | 50,839 → 49,956 | +77.5% | +68.9% | 50% |
| Build triage | French | 4/5 → 4/5 | 4/5 → 4/5 | 0 / 0 | 49,650 → 49,727 | −4.5% | −0.6% | Unproven |
| Build triage | Simplified Chinese | 4/5 → 4/5 | 4/5 → 4/5 | 0 / 0 | 48,862 → 48,939 | −5.1% | −0.6% | Unproven |
| Build triage | Kiswahili | 0/5 → 3/5 | 0/5 → 3/5 | 0 / 6 | 51,776 → 50,836 | — | — | Unproven |
| Build triage | Brazilian Portuguese | 3/5 → 4/5 | 3/5 → 4/5 | 0 / 2 | 49,580 → 49,656 | +21.6% | +24.5% | Unproven |
| Dispatch ID | English | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 49,040 → 49,108 | −4.3% | −0.6% | Unproven |
| Dispatch ID | Arabic | 3/5 → 1/5 | 3/5 → 1/5 | 4 / 0 | 50,272 → 50,231 | −193.8% | −199.0% | Unproven |
| Dispatch ID | French | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 49,794 → 49,866 | −4.1% | −0.6% | Unproven |
| Dispatch ID | Simplified Chinese | 2/5 → 3/5 | 2/5 → 3/5 | 0 / 2 | 49,232 → 49,275 | +31.6% | +33.1% | 30% |
| Dispatch ID | Kiswahili | 0/5 → 1/5 | 0/5 → 1/5 | 0 / 2 | 51,953 → 50,942 | — | — | Unproven |
| Dispatch ID | Brazilian Portuguese | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 49,874 → 49,950 | −2.7% | −0.6% | Unproven |

#### Claude Code

| Task | Language | First round | Second round | Lost / gained | Tokens | Discounted savings | Full savings | Target |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Build triage | English | 4/5 → 4/5 | 4/5 → 4/5 | 0 / 0 | 16,032 → 16,106 | −4.6% | −1.8% | Unproven |
| Build triage | Arabic | 2/5 → 4/5 | 2/5 → 4/5 | 0 / 4 | 17,292 → 17,154 | +53.6% | +51.5% | 50% |
| Build triage | French | 4/5 → 4/5 | 4/5 → 4/5 | 0 / 0 | 16,850 → 16,924 | −4.4% | −1.8% | Unproven |
| Build triage | Simplified Chinese | 4/5 → 0/5 | 4/5 → 0/5 | 8 / 0 | 16,072 → 17,096 | — | — | Unproven |
| Build triage | Kiswahili | 0/5 → 2/5 | 0/5 → 2/5 | 0 / 4 | 19,280 → 18,084 | — | — | Unproven |
| Build triage | Brazilian Portuguese | 4/5 → 3/5 | 4/5 → 3/5 | 2 / 0 | 16,778 → 17,088 | −57.9% | −43.2% | Unproven |
| Dispatch ID | English | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 16,250 → 16,318 | −4.0% | −1.7% | Unproven |
| Dispatch ID | Arabic | 2/5 → 3/5 | 2/5 → 3/5 | 0 / 2 | 17,503 → 17,429 | +35.9% | +34.4% | 30% |
| Dispatch ID | French | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 16,994 → 17,056 | −3.5% | −1.4% | Unproven |
| Dispatch ID | Simplified Chinese | 3/5 → 3/5 | 3/5 → 3/5 | 0 / 0 | 16,422 → 16,472 | −2.9% | −1.2% | Unproven |
| Dispatch ID | Kiswahili | 0/5 → 2/5 | 0/5 → 2/5 | 0 / 4 | 19,276 → 18,076 | — | — | Unproven |
| Dispatch ID | Brazilian Portuguese | 3/5 → 2/5 | 3/5 → 2/5 | 2 / 0 | 17,343 → 17,388 | −53.3% | −51.5% | Unproven |

## Why some costs fell and others rose

- **Codex** reduced output from 3,676 to 1,365 tokens and reached the output limit zero times, down from 18. Across both workloads it gained 16 first passes and lost five. Its estimated spend fell 8.9%. Pricing cached inputs at full price reduced its saving per correct delivery to 17.0%.
- **Claude Code** reduced output from 3,594 to 2,693 tokens. It hit the limit 12 times, down from 20. It gained 14 first passes and lost 12. Its estimated spend fell 3.8%. At full input rates the cost per success fell 4.6%.
- **Four of 24 groups** met the threshold at both prices in each round and pooled. Both agents reached the 50% stretch goal on Arabic build triage. The other two qualifying groups were Simplified Chinese dispatch IDs in Codex and Arabic dispatch IDs in Claude Code. Each result rests on just five distinct cases.
- **A regression worth reproducing.** Claude Code passed eight of ten Simplified Chinese build reports without a format constraint and zero with it. In Codex, correct Arabic dispatch IDs fell from six to two. We have kept the original behavior as the default.

All 480 calls had metered usage. New input plus cache reads and writes was identical within each of the 240 matched pairs. The change in total tokens was entirely in the output. At a fixed token price, lower projected cost per correct answer can come from fewer failures even when prompt length stays the same.

## How to interpret the evidence

- **Scope.** Two independent AI agents wrote and reviewed 10 synthetic cases translated into English, Arabic, French, Simplified Chinese, Kiswahili and Brazilian Portuguese. We [froze the cases, scoring criteria, local adapter and protocol](https://github.com/DattaDhebe/ape/tree/4b64586635e64f84638d2b3d1e1c7942bbbbece7/eval/agent/constrained) after a separate development probe and before collection. We used the same user instructions, exception rules, labels and task data for both sides. The test set was kept out of prompt tuning.
- **Clients.** 480 fresh native sessions under Codex CLI 0.177.4 and Claude Code 2.1.351. Each used an isolated read-only workflow, the original project rules, no project tools, one local call to Qwen3 4B Instruct via Ollama 0.40.22 and a 128-token output limit. The application runs this experiment through a shared local Responses adapter. A successful delivery requires the actual final CLI answer and metering to match. This does not establish a benefit for hosted agents or the default project installer.
- **Why an adapter?** We [tested the local endpoints](support.json) with an unrelated color and identifier probe. This Ollama build applied the output restriction through Responses and native chat. The Messages endpoint returned the requested free text even when a different format was specified. For Claude Code the adapter maps the client’s text blocks to Responses in both configurations. It preserves their order and separates user and system roles. The Codex path folds its initial developer blocks into instructions. The two arms for each agent have the same native settings and share the backend’s default reasoning behavior. The client identities differ, so compare within each agent.
- **Controls.** Each setup begins a 60-session block with a cold model cache and reuses it within that block. Round two reverses client, condition and task order. The runner compares hashes of provider inputs before adding the output constraint, using the same project path within each matched group. The raw user text must be present unchanged and exactly once. All 240 opening pairs matched. Five distinct cases per language and workload are repeated twice. These repeats do not provide ten independent cases.
- **Accuracy.** Each first delivery must match the exact case-sensitive answer after trimming outer whitespace. Any call reaching 128 generated tokens fails. An incomplete response, failed local decode or unsuccessful CLI delivery also fails. There is no retry, so first and eventual passes are equal. Gains and losses are matched by case and round. The public ledger contains only approved identifiers, counts, statuses and pass bits. Rechecking the original text requires a local private replay.
- **Cost.** Include every failed call. Divide total spend by successes. A zero-success arm has undefined cost per success and the pair has undefined savings. We priced every million tokens at $1 for new input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full pricing replaces both cache rates with $1. Setup has no extra provider fee at 200 uses. The model runs locally without an invoice. Hardware, electricity, development probes and offline verification are excluded.
- **Decision.** For one client, language and workload to qualify, there must be no lost first passes, and estimated savings per success must reach 30% in each round and pooled at both prices. The stretch level is 50%. The [CSV](../../../docs/languages/constraints.csv) includes both prices and both rounds alongside the pooled rows. Each row carries its group decision. Never sum overlapping rounds or prices.

## Reproduce

From the repository root on Node.js 22 or 24, verify the published measurements and regenerate the dashboard offline.

```sh
node eval/agent/constrained/run.mjs audit
node eval/agent/constrained/report.mjs verify
node scripts/export-constraints.mjs
node scripts/export-benchmark.mjs
node --test "test/constrained-*.test.mjs" test/benchmark-readme.test.mjs
```

To collect a separate sample use the [frozen setup](plan.json) with Node.js 24.22.3, Git, both exact clients and the specified local model. Use a clean checkout and empty study directory under `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` as needed. The first probe is scripted. The local probe and capability check use a different development example. All three are excluded from task costs.

```sh
node eval/agent/constrained/probe.mjs
node eval/agent/constrained/support.mjs
node eval/agent/constrained/probe.mjs local
node eval/agent/constrained/run.mjs collect
node eval/agent/constrained/report.mjs export
```

The exporter writes `constrained-evidence.json` privately under `.agent-local/trials/`. The `replay` command compares a reconstruction from the original private records with the public evidence. Keep all request text, replies, raw session records and logs private. The tests and verifier reject mismatched blocks, altered settings, extra fields, missing attempts and invalid charge data.

## Application boundary

The prototype accepts an explicit machine-readable contract only from a trusted application in literal-response mode. Use the ordinary request unchanged for conversations, tools, writing, code repairs or ambiguous instructions. Do not use a syntax constraint to authorize an action. A syntactically valid response can still be wrong. The [project guide comparison](../languages/README.md) covers multilingual work with files and executable repairs.

For an application that already expects one build label, the following example uses the [experimental helper](../../../profiles/constrained.mjs) from a repository checkout. The host supplies a tool-free Responses request and a local adapter that returns the raw text and completion flag. Verify support for the schema on your backend before using it.

```js
import { constrain } from './profiles/constrained.mjs';

async function classifyBuild(request, generate) {
  const contract = { labels: ['code', 'infra', 'review'] };
  const applied = constrain(request, contract, 'literal');
  const reply = await generate(applied?.request ?? request);
  if (!reply.complete) return null;
  const value = applied ? applied.decode(reply.text, reply.complete) : reply.text;
  return contract.labels.includes(value) ? value : null;
}
```

An ineligible request takes the ordinary generation path. An invalid result returns `null` for the host to handle without guessing a label or making a second call. For a dispatch service, the corresponding contract is `{ prefix: 'DX-', digits: 4, absent: 'NONE' }`. See the [local client adapter](native.mjs) for the complete benchmark integration.
