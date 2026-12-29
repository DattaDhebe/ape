# Can a stable start make correct answers cheaper?

**Keep the current launcher settings.** Stable context shifted many tokens from fresh input to cache reads, but total token counts rose relative to the original project. Codex lost one correct JSON response. Claude Code gained six correct responses across extraction and classification and lost four correct repairs.

[Explore the prices and languages](https://dattadhebe.github.io/ape/languages/warm-path.html) · [Full results by workload and round](results.md) · [Download 288 attempts](../../../docs/languages/warm-path.csv)

## What changed

Each client answered the same 24 requests twice in three setups. All 288 sessions returned usage. The table shows first passes out of 48 and estimated cost per correct answer with cache reads at 10% of the fresh input rate.

| Client | Original | APE guide only | APE + stable |
|---|---:|---:|---:|
| Codex | 14 · $0.0087003 | 13 · $0.0097216 | 13 · $0.0042528 |
| Claude Code | 16 · $0.0054827 | 16 · $0.0057410 | 18 · $0.0020906 |

- **The guide alone raised cost per success** by 11.74% in Codex and 4.71% in Claude Code. Claude Code lost two repairs and gained two labels, leaving its total unchanged.
- **Adding stable context to the guide** reduced fresh input from 97,078 to 18,838 tokens in Codex and from 82,362 to 22,220 in Claude Code. At the discounted rate, cost per success fell 56.25% and 63.58% respectively. At full price, those reductions shrank to 0.23% and 12.42%. Codex traded one correct extraction for another between rounds. Claude Code lost two more repairs.
- **Compared with the original project**, the combination reduced estimated cost per success by 51.12% in Codex and 61.87% in Claude Code at the discounted rate. With all input at full price, Codex cost 9.25% more and Claude Code saved 8.34%. The two Codex rounds disagreed on whether the combined accuracy and savings checks passed at the discounted rate.

Claude Code extraction warrants a separate replication. It improved from 4 to 6 correct answers out of 12 with no lost passes. Even at full price, cost per success fell 31.31% against the original project and 34.33% against the guide alone. Each round repeated just six tasks. In contrast, Claude Code repairs fell from 6 to 2 out of 12. Codex passed no repairs in any setup, so cost per successful repair is undefined.

### How we checked failures

All three reviewers agreed on every criterion for 36 of 42 distinct writing submissions. They agreed on 162 of 168 individual decisions. The majority vote on each criterion determined the rubric score. Each setup passed just 2 of 12 writing attempts in each client.

A separate [diagnostic](diagnose.mjs) examined the 138 failed code, JSON and label deliveries. None matched the single Markdown wrappers it recognizes, including the 36 failed Codex repairs. Stripping those wrappers would have recovered zero passes. This follow-up did not change the scores.

## What each setup changes

The [frozen plan and code](https://github.com/DattaDhebe/ape/commit/69a885008652406be9fa92f44d7979e55d2d7577) preceded inference. Three independent authors supplied [JavaScript repairs](code.json), [JSON and label tasks](exact.json) and [writing requests](writing.json). Each workload contains two different requests per language. The same 24 tasks recur in the second round, so 288 sessions still represent only 24 different tasks. The requests supply all needed information. The coding requests ask for a repaired function in the answer. No agent edited a repository.

| Setup | Original project instructions | APE guide | Temporary client settings |
|---|---|---|---|
| Original | Preserved | Absent | Normal read-only 4B launcher |
| APE | Preserved | Installed | Normal read-only 4B launcher |
| APE + stable | Preserved | Installed | Stable path in Codex or local attribution setting in Claude Code |

The [runner](client.mjs) created a temporary Git project with the same existing rule in both guides. It applied `ape setup --agent both --yes`, checked the installation and undid it between blocks. Project paths, Git status and original guide bytes had to match. Fresh CLI homes kept accounts, chats, history and project settings from carrying over between tasks.

- **Codex** includes a temporary home path in its developer context. The regular read-only launcher chooses a random path on each call. The experiment recreated a clean empty directory at the same path for each call in a block. Files and answers never carried over. A client that already keeps its path stable may have little to gain.
- **Claude Code** normally included a request-specific attribution line. The experimental local child alone used `CLAUDE_CODE_ATTRIBUTION_HEADER=0`. We verified the expected differences in the opening and its session metadata. This setting applied only to the isolated client talking to local Ollama. The study says nothing about the effect on hosted providers.

The [comparison](transport.mjs) checked that each original request, client role, project rule, tool list and reasoning setting matched across the three setups. Only comparison copies normalized session identifiers, the exact home path, the added APE paragraph and expected Claude attribution differences. The provider received the actual context for each setup. All Codex sessions used the same [local adapter](../../../profiles/ollama.mjs) to render developer instructions.

### Conditions and scoring

Codex CLI 0.177.4 and Claude Code 2.1.351 used the read-only launcher's arguments, with no repository tools. The test bridge set temperature zero and a 512-token output cap in all three setups. Node.js 24.22.3 and Ollama 0.40.22 ran the same pinned local Qwen3 4B Instruct model with a 12,288-token context. Each block began with a cold server. Its single cache slot stayed available across 24 different requests. Round two reversed the order of requests, clients and setups. Subsets retain the actual cache history of that sequence. The cold starts fell on an English repair in the first round and a French extraction in the second. Workload and language differences are descriptive and may partly reflect order.

One attempt and at most one model call were allowed per session. First and eventual scores coincide. All failed deliveries count in spend. No routing, answer reuse, extra prompt or formatting correction intervened. The [grader](grade.mjs) checked the unchanged delivery.

- **Code** needed a bare JavaScript function passing all eight executable cases without modifying the input. Each broken function failed the suite and each reference passed.
- **JSON** needed exactly the requested object, including keys, values and types. Duplicate keys failed.
- **Classification** needed the exact expected label after trimming outer whitespace.
- **Writing** needed the requested word range and a majority on every rubric criterion. Three independent AI reviewers saw the task, rubric and draft without the client, setup, prices or trial order. Identical drafts within a task shared the same review. These judgments are subjective.

### Prices and decisions

Ollama charged no model bill. The estimates use USD per million tokens at $1 for fresh input, $0.10 for reads, $1.25 for writes and $4 for output. The full-price calculation values all input at $1 on the same calls. Setup counts once over 200 uses. Local setup and tools had zero provider fees. Estimates exclude hardware, electricity, grading and labor.

Divide total spend by correct answers, including the cost of failures. Savings are one minus the new cost per success divided by the original. Zero passes leave the price per success undefined. Missing usage invalidates affected comparisons. A † in the [tables](results.md) marks conflicting decisions across rounds or an undefined result in one round. The exploratory cache slider changes rates while keeping observed usage and accuracy fixed.

For a change to qualify, each client must keep every matched pass and reduce estimated cost per success at least 30% for each workload and overall, in each round and pooled, without regressions in any language. The stable setup must pass at both prices against the original project and the standard APE installation separately. The stretch target is 50%. A result conditional on a cache discount cannot support a general recommendation.

## Reproduce the comparison

From the repository root, run the public checks offline.

```sh
node eval/agent/warm-path/run.mjs audit
node eval/agent/warm-path/report.mjs verify
node scripts/export-warm-path.mjs
node --test test/warm-path.test.mjs test/warm-path-results.test.mjs
```

The [public evidence](evidence.json) contains grades, anonymous writing votes and token counts. The offline checks verify a pinned digest and recompute costs, matched outcomes and eligibility from recorded grades, word counts and votes. Regrading the answers requires the original private records. The optional `node eval/agent/warm-path/diagnose.mjs` command also requires those records. It checks for correct content inside one Markdown wrapper without changing any result.

To replicate independently, use a trusted fresh checkout, Git, the exact clients and local model in the [plan](plan.json). Use `APE_CLAUDE_BIN` if the Claude executable is outside PATH. Keep the original public evidence in a separate checkout.

1. Run `node eval/agent/warm-path/run.mjs mock` for the scripted activation checks. Then run `node eval/agent/warm-path/run.mjs collect` once. It repeats those checks before inference. It refuses to overwrite starts and can resume only after a complete group of three matched blocks.
2. Run `node eval/agent/warm-path/report.mjs blind`. Assign each reviewer one of the three `review-N.local.json` files in `.agent-local/trials/warm-path/`. Change only each `checks` string to four binary digits in rubric order. A one means the draft satisfies that criterion.
3. In the replication checkout, preserve the published `evidence.json` under a different name. Use `node eval/agent/warm-path/report.mjs record` once and then `node eval/agent/warm-path/report.mjs replay`. Never publish raw answers, review forms, local prompts or logs. The website exporter only accepts the pinned public record.
