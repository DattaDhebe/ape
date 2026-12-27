# Does the project guide need to match the request language?

[Compare the results](https://dattadhebe.github.io/ape/languages/) · [Download the CSV](../../../docs/languages/comparison.csv) · [Check the evidence](evidence.json) · [Contribute a case](https://github.com/DattaDhebe/ape/issues/1)

**Keep the released setup unchanged.** The translated guide failed to demonstrate the 30% cost target with preserved accuracy. All five available client and language combinations either lost a correct delivery, fell short on cost, had no correct tasks or lacked a second round. We saw a difference between solving a task and completing every required step.

## First-attempt accuracy, total tokens and cost per success

Each cell shows **passes / attempts · all tokens · estimated USD per success** at discounted cache rates. A dash means the cost per success is undefined. Each language has eight distinct requests. Spanish repeats the same projects in reverse order. The two other languages have one complete round where shown.

| Client | Requests | Project only | English guide | Translated guide |
|---|---|---:|---:|---:|
| Codex | Spanish | 2/16 · 169,314 · $0.02041 | 2/16 · 196,941 · $0.02432 | 2/16 · 255,240 · $0.03109 |
| Claude Code | Spanish | 3/16 · 118,567 · $0.02313 | 2/16 · 110,859 · $0.03356 | 2/16 · 113,227 · $0.03775 |
| Codex | Hindi | 0/8 · 123,217 · — | 0/8 · 104,420 · — | 0/8 · 115,788 · — |
| Codex | Japanese | 1/8 · 139,164 · $0.03387 | 0/8 · 126,674 · — | 1/8 · 100,915 · $0.02499 |
| Claude Code | Japanese | 3/8 · 61,623 · $0.01122 | 3/8 · 84,590 · $0.01758 | 2/8 · 75,541 · $0.02443 |

In Spanish, Codex made 30 calls with project rules alone and 40 with the translated guide. It passed the same two extractions and hit the call limit twice with the translation. Estimated cost per success rose 52.3%. Claude Code used fewer tokens with the translation but lost a correct repair.

In Japanese, Codex made 17 calls with the translation, down from 23. Cost per success fell 26.2% on one success per setup. Claude Code went from three passes to two. In Hindi, no Codex setup delivered a passing task and no complete Claude Code comparison was available.

### Interrupted comparison

We planned 288 sessions. The [interruption log](interruption.md) explains why only **168 matched sessions** are comparable. Spanish completed both rounds. Hindi completed one Codex round. Japanese completed one round on both clients. Claude Code's client and provider usage counts did not reconcile. We documented the recovery limits for [Hindi](https://github.com/DattaDhebe/ape/blob/a9c78e0d258538a07d731f87479c2896ee69b483/eval/agent/languages/interruption.md) and [Japanese](https://github.com/DattaDhebe/ape/blob/a6334262308e33404797fc5ee7c2c0ef2eb475d1/eval/agent/languages/interruption.md) before separate replications. Both stopped again.

The matched sample contains 406 metered calls and 1,896,080 tokens, with an estimated $0.6826586 of discounted spend or $2.077349 at full input prices. An additional 34 unmatched starts include 105 metered calls and one stream with unknown usage. Adding the known amounts from all 202 starts gives at least 2,258,674 tokens and $0.9179980 of estimated discounted spend ($2.520070 at full input prices). No failed group enters a paired savings claim.

## Which tasks changed?

Counts show **project only → English → translated**. The third column gives the number of attempts for each task category within each setup.

| Client | Requests | Attempts | Repair | Extraction | Classification | Writing |
|---|---|---:|---:|---:|---:|---:|
| Codex | Spanish | 4 | 0 → 0 → 0 | 2 → 2 → 2 | 0 → 0 → 0 | 0 → 0 → 0 |
| Claude Code | Spanish | 4 | 1 → 0 → 0 | 2 → 2 → 2 | 0 → 0 → 0 | 0 → 0 → 0 |
| Codex | Hindi | 2 | 0 → 0 → 0 | 0 → 0 → 0 | 0 → 0 → 0 | 0 → 0 → 0 |
| Codex | Japanese | 2 | 0 → 0 → 0 | 1 → 0 → 1 | 0 → 0 → 0 | 0 → 0 → 0 |
| Claude Code | Japanese | 2 | 0 → 0 → 0 | 1 → 1 → 1 | 2 → 2 → 1 | 0 → 0 → 0 |

- Compared with project only, the translated guide gained no first passes and lost two. Claude Code lost a Spanish repair that had passed all executable checks and a Japanese classification. The Spanish English-guide arm had one working file on a different attempt, but no verified repair delivery.
- Compared with the English guide, translation recovered one Japanese Codex extraction and lost one Japanese Claude Code classification. Both Japanese comparisons have only one round.
- All 42 writing attempts returned text. The 31 distinct request and answer pairs received three independent sets of votes. None passed every rubric criterion. No result with zero passes has a cost per success.

### How to read the comparison

- **Project only** keeps the project's existing rules. **English** adds the [released APE guide](../../../profiles/coding.md). **Translated** adds one [experimental translation](../../../profiles/languages.json) instead of the English paragraph. The owner picks one language for a project at setup. APE did no per-request translation, guessing or model routing.
- Compare project only with translated for the primary result. Compare English with translated to isolate the effect of wording. English versus project only measures the released guide. All three use the original user text.
- The [CSV](../../../docs/languages/comparison.csv) has 270 rows covering every complete group, all four workloads and their combined mix, the available rounds, three comparisons and two price schedules. Only Spanish has two rounds and a pooled result. Filter by `agent`, `language`, `workload`, `repeat`, `from`, `to` and `price`. The rows overlap. Summing them would count the same calls more than once.
- `lost` and `gained` compare the same task and round. `lost_working` counts previously working fixes that failed the executable checks with the other setup. `working` counts files that pass the executable cases, regardless of delivery. `tests` counts project test reports and `seen` counts reports that reached another metered call. `consulted` counts attempts that received the required source.
- `known_usd` covers recorded calls. A usage gap in an arm leaves its affected bills and costs per success blank. `missing` counts such gaps in the selected arm and slice. `interrupted` flags the whole client and language if any charge is missing or a group was interrupted. `single_round` marks incomplete coverage. Savings are undefined if either side has zero successes or an incomplete bill.
- `target` and `stretch` are decisions for the comparison across **both** rounds, their pool and both prices. A workload must save at least 30% or 50% per success each time with no lost passes, working fixes or unknown charges. The `all` decision additionally requires every workload to qualify. A low total for one round is insufficient.

## What the agents did

We froze the [protocol and synthetic projects](https://github.com/DattaDhebe/ape/tree/e725e560bcb93e16af734a2d2b95e193fc112fc5/eval/agent/languages) before collecting results. Separate AI agents prepared the projects and translations, followed by an independent check of language equivalence. Every language used the same underlying project files, expected outputs and executable checks. The agent saw only the current request, project instructions and project tools.

| Workload | Pass criteria |
|---|---|
| JavaScript repair | Save a working edit, pass two public and eight independent tests, and see passing test output after the final save. One case also requires observing a failure before the edit. |
| Extraction | Return exactly the requested typed JSON. |
| Classification | Return exactly the expected label. |
| Writing | Satisfy all four rubric criteria. Each criterion requires a majority from three independent, blinded AI reviewers. |

Each non-code category has one self-contained request and one requiring a successful read or search of the named project document. The agent must receive that result. Each session allows one attempt and up to eight model calls of up to 2,048 output tokens each. Failed deliveries, client exits, limits and internal retries count toward the totals. First-pass and eventual successes are identical.

### Controls and limitations

We tested Codex CLI 0.177.4 and Claude Code 2.1.351 in isolated Git projects on local Qwen3 4B Instruct through Ollama 0.40.22. See the [plan](plan.json) for the exact model digest, context, tool hashes, settings and pinned source files. The harness runs the real project installer on temporary copies, checks activation and verifies removal. Scripted sessions test the client and tool wiring before collection. Matching checks cover opening requests, project rules, tools and reasoning settings.

Each eight-session block starts with a cold model cache and permits reuse inside the block. Round two reverses task and client order. The first client runs project only, English, then translated. The second runs the reverse order. English always occupies the middle position. Languages run in fixed order. We have two distinct tasks per workload, one local model and AI writing reviews. The data measure order sensitivity on these tasks and cannot establish general savings for another language, agent or hosted model. Compare the separate [two-model practice set](../../global/README.md) for a direct prompt experiment.

**Costs are illustrative.** Ollama issued no provider bill. We use $1 per million fresh input tokens, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full input pricing gives all three input categories the $1 rate. Local setup over 200 uses and project tools add no provider fees. Hardware, electricity and offline evaluation are excluded. Cost per success divides all spend by successful tasks. Savings equal one minus the new cost per success divided by the previous cost per success.

## Verify offline

From the repository root with Node.js 22 or 24, run the following to check fixture integrity, validate recorded outcomes and regenerate the page data and CSV. No model or API key is needed.

```sh
node eval/agent/languages/run.mjs audit
node eval/agent/languages/matched.mjs verify
node scripts/export-languages.mjs
node --test "test/languages*.test.mjs"
```

### Collect an independent sample

Use a fresh checkout of the [frozen revision](https://github.com/DattaDhebe/ape/tree/e725e560bcb93e16af734a2d2b95e193fc112fc5), Node.js 24.22.3, Git, the pinned clients, Ollama and the specified local model. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` as needed. Keep the synthetic projects isolated and use an empty private `.agent-local/trials/` directory. Collection includes the scripted preflight and only resumes after complete sets of three matched blocks.

```sh
node eval/agent/languages/run.mjs mock
node eval/agent/languages/run.mjs collect
node eval/agent/languages/evidence.mjs panel
```

Have three reviewers independently grade `languages-panel.json` in that directory. Each writes `languages-votes-N.json` for N from 1 to 3, mapping each anonymous ID to four binary digits in rubric order. A one means the criterion passed. Run `node eval/agent/languages/evidence.mjs export` to produce private `languages-evidence.json`. That script requires a complete new 288-session study. For the actual published subset, `matched.mjs` restricts grading to complete three-setup groups. It uses the original grade and ledger validators and checks cost calculations against the original score function. With our original private records, `node eval/agent/languages/matched.mjs replay` checks an exact reconstruction.

Public evidence supports recalculating scores from the recorded checks, votes and charges. Verifying receipt contents, rerunning saved code and regrading original answers require the private records. Keep those records, prompts, logs and model replies local.
