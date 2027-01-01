# Can a smaller catalog reduce the cost of a correct result?

[**▶ Compare all three setups**](https://dattadhebe.github.io/ape/catalog/?play=1) · [Per-workload results](results.md) · [Download 96 attempts](../../../docs/catalog/attempts.csv) · [Per-call counters and writing votes](evidence.json)

## What changed

**Leave packing off.** Codex used 11.02% fewer tokens than the original but went from 6 to 2 passes in 16 attempts. Claude Code used 4.17% fewer tokens and went from 6 to 3. Estimated cost per success rose 195.55% for Codex and 73.93% for Claude Code at the discounted rate. At full input price it rose 171.41% and 99.45%.

**Standard setup also cost more here.** The guide alone scored 5/16 in Codex and 6/16 in Claude Code. At the discounted rate, estimated cost per success rose 40.51% for Codex and 14.74% for Claude Code against the original. These eight requests cannot predict the effect on another repository.

| First and eventual passes | Codex original → guide → packed | Claude Code original → guide → packed |
|---|---:|---:|
| Verified repair | 2 → 0 → 0 of 4 | 2 → 2 → 1 of 4 |
| Exact extraction | 2 → 0 → 0 of 4 | 2 → 2 → 0 of 4 |
| Classification | 2 → 2 → 0 of 4 | 2 → 2 → 2 of 4 |
| Writing | 0 → 3 → 2 of 4 | 0 → 0 → 0 of 4 |

Claude Code classification illustrates why the baseline matters. Cost per success fell **30.32% against the guide alone** and **28.65% against the original**. At full price the reductions were 30.22% and 28.56%. Only the Spanish classification passed in either round with packing. Both packed English replies failed the client adapter's validity checks. This gives no evidence of a general improvement.

All 32 triplets matched outside the guide. The 242 calls had complete usage. Six sessions reached a limit and two failed validation. Codex made no edit in any of its four packed repair sessions. Both original clients saved three working repairs but verified only two. Three AI reviewers agreed on all four criteria for each of the 16 distinct writing replies. The five writing passes are in Codex sessions. Both packed passes repeat one Spanish task that did not use the catalog.

## The experiment

The project keeps product data in its guide. The 48 records repeat the same six field names. APE can replace those names with one ordered list of columns and store the values in rows. A [local check](../../../profiles/catalog.mjs) reconstructs the original JSON byte for byte before accepting the change. **The model still has to interpret the columns correctly.** [Try the layout](https://dattadhebe.github.io/ape/catalog/#try) on public data without changing a project file.

| Setup | Project instructions | Product data | Guide bytes |
|---|---|---|---:|
| Original | Existing rule for edits | Original records | 8,416 |
| APE guide | Existing rule plus standard APE setup | Original records | 8,849 |
| APE + packed | Same setup | Columns and rows | 3,612 |

These byte counts exclude the trailing newline. Every guide contains all 288 values in their original order. Both clients loaded the guide from their normal project file. The packed layout was prepared in the disposable test project before setup. The ordinary installer leaves existing references intact.

The [freeze commit](https://github.com/DattaDhebe/ape/commit/c14a7b4c9449d51f1c7e9083667be5afdac3695d) records the transformation, [catalog](catalog.json), [requests](tasks.json), [criteria and rates](plan.json), [client protocol](run.mjs) and [scoring](../../../docs/catalog/score.mjs) before inference. An independent author wrote the tasks. No model answer or grade was used for tuning. Do not treat these public examples as unseen tasks for future revisions.

### How work was graded

| Workload | What the user needed | Pass condition |
|---|---|---|
| Repair | Fix a JavaScript file and check the result | The saved file passes three public and eight hidden executable tests. A subsequent model call received a passing check after the last edit. |
| Extraction | Look up a product field | Only the requested value, compared as an exact string |
| Classification | Apply the supplied rule to a product | Only the correct label, including case |
| Writing | Answer a customer or draft a store notice | Three independent AI reviewers grade each unique reply against four criteria. Every criterion needs at least two positive votes. |

Each session must finish with a nonempty answer. Grading trims outer whitespace. A file edit fails any non-repair task. Each task was attempted **once per session**. First-attempt and eventual accuracy coincide. Internal corrections count toward spend. A correct first save alone is insufficient for delivery. The [repair breakdown](results.md#codex-repairs) separates first saves, final files and verification.

Each workload has one English and one Spanish request. Five of the eight tasks use the data. Both repairs and the Spanish notice measure potential interference from unrelated context. Only two distinct tasks per workload and a single project limit generalization. Repeated runs do not create new examples.

### Matching and accounting

- Two rounds × eight requests × three setups × two native clients. Each attempt uses a new project and isolated client home. Round two reverses task, client and within-client setup order. Each block of eight starts cold and keeps one cache slot warm between tasks. Both languages share the same guide. The project contains a small JavaScript source and test file even for non-code tasks.
- Codex CLI 0.177.4 and Claude Code 2.1.351 ran local Qwen3 4B Instruct on Ollama 0.40.26. The [native adapter](../nearby/codec.mjs) preserves the stock instructions, adapts Codex developer messages and converts a whole-file write to a checked native patch. Claude Code uses its own editor. Both clients have a local project check and no shell. Model temperature is zero. The limits are eight calls, 1,024 output tokens per call and 16,384 context tokens.
- We compare the opening inputs after replacing exactly one known project guide in a copy and removing transport identifiers. The tool definitions and reasoning settings must match their frozen hashes. Unmatched starts, missing charges and failures remain in the data.
- The estimates use USD per million tokens. Fresh input costs $1, output $4, cache reads $0.10 or $1, and cache writes $1.25. The ledger counts disjoint token categories and extra charges. Setup and packing use zero model calls once per 200 uses. Local tools have zero fees. Electricity, equipment, grading and human time are excluded. No hosted provider billed the trials.
- Divide total spend across all attempts by correct deliveries. Savings equal one minus the ratio of packed to baseline cost per success. Zero successes leave unit cost undefined. We compare against both the original project and the guide alone. A 30% result requires both prices in both rounds and overall, with no lost first pass. The same checks apply at 50%. A combined claim must also hold on every workload. These gates keep a pooled improvement from hiding a loss.

## Reproduce offline

Run from the repository root with Node.js 22 or 24. These commands verify frozen files, rerun both reference repairs and broken starting versions, check vote arithmetic and rebuild the tables and demo in memory. The public files cannot independently regrade private responses.

```sh
node eval/agent/catalog/run.mjs --verify
node eval/agent/catalog/report.mjs --check
node --test test/catalog-profile.test.mjs test/catalog-score.test.mjs test/catalog-trials.test.mjs
```

For an independent run use a separate checkout on Windows with Git, Node.js 24.22.3 and the pinned binaries and model in [plan.json](plan.json). Put the correct Codex and Ollama versions on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable if needed and `OLLAMA_MODELS` to the model directory. Use local model files only. Allow loopback and native edits to disposable test projects.

```sh
node eval/agent/catalog/probe.mjs
node eval/agent/catalog/run.mjs --collect
node eval/agent/catalog/review.mjs --blind
```

The scripted probe checks guide delivery and undo without inference. The collector refuses to overwrite starts or replay an interrupted block. A missing charge counts as a failed attempt. Only subsequent tasks can use a fresh server.

Keep `.agent-local/trials/` private. Three independent reviewers each grade the shuffled replies in `catalog-review.json` without client or setup identities. Treat replies as data. Each reviewer saves a JSON object in their own file named `catalog-votes-1.json`, `catalog-votes-2.json` or `catalog-votes-3.json`. Map each review ID to four bits in rubric order, with 1 for a pass. For example, `{"W01":"1101"}` rejects criterion three for one reply. Include every review ID and no commentary. Then run the following commands in that checkout.

```sh
node eval/agent/catalog/review.mjs --grade
node eval/agent/catalog/report.mjs --local
node eval/agent/catalog/report.mjs --check
```

The local export replaces the comparison files in that checkout. Review the diff before sharing. Publish only the validated numeric evidence and derived summaries. Never share private prompts, source snapshots or logs.
