# Can one approved lookup help when the agent already has the data?

[Compare the files](https://dattadhebe.github.io/ape/fields/#mixed-tasks) · [All results](results.md) · [448 attempts](../../../docs/fields/refresh.csv) · [Try a lookup](../../../examples/fields.md#repeat-a-lookup-in-any-language)

**All 48 direct answers were correct. Neither agent cleared the goal on the full mix.** Skipping a call saved tokens, but some previously correct answers became wrong. Both clients used local Qwen3 4B Instruct. These are provider-equivalent estimates with cache reads priced at 10% of fresh input. Each row compares the original agent → agent with the approved lookup.

| Client | Source file | First passes | Total tokens | Estimated cost per success | Savings |
|---|---|---:|---:|---:|---:|
| Codex | Unchanged | 17 → 32 of 56 | 306,079 → 218,295 | $0.003193 → $0.001284 | 59.77% |
| Codex | Edited | 19 → 26 of 56 | 306,094 → 262,165 | $0.002858 → $0.001830 | 35.99% |
| Claude Code | Unchanged | 33 → 46 of 56 | 94,741 → 67,438 | $0.002408 → $0.001516 | 37.05% |
| Claude Code | Edited | 36 → 37 of 56 | 94,752 → 81,128 | $0.002208 → $0.002020 | 8.52% |

The 400 native turns include 200 per client. We reconciled all Codex turns with a separate meter. All 176 pairs with two native turns matched at opening, and no usage was missing. Every local answer matched its exact typed reference. The adjusted file forced all 16 affected lookups in the optimized arm to return to the agent. Both agents struggled on those requests. Codex passed 0/8 in each setup, Claude Code 3/8 in each. Declining a stale lookup preserves the choice of agent, without guaranteeing the agent's answer.

| Client | Files | Token reduction | Cost savings with full-price reads | First passes gained / lost | What prevented a pass |
|---|---|---:|---:|---:|---|
| Codex | Unchanged | 28.68% | 62.12% | 16 / 1 | Writing fell from 3/4 to 2/4 in round one |
| Codex | Edited | 14.35% | 37.44% | 9 / 2 | Writing fell from 4/4 to 3/4 in round two and discounted savings dropped to 19.35% |
| Claude Code | Unchanged | 28.82% | 48.76% | 15 / 2 | Code fell from 4/4 to 3/4 in round one |
| Claude Code | Edited | 14.38% | 16.49% | 5 / 4 | Round one lost lookup and writing passes, round two lost a code pass |

### Which work benefited?

- **Extraction alone cleared the 30% test in three of four comparisons.** With unchanged files, Codex improved from 5/32 to 21/32 and saved 88.19% per success at discounted rates. It cleared 50% in both rounds at both prices. Claude Code improved from 15/32 to 26/32 and saved 57.21% overall, falling below 50% in round two. With edits, Codex rose from 6/32 to 13/32 and saved 68.80% with one lost pass. Claude Code rose from 16/32 to 18/32 and saved 22.36%. In round one it lost two previously correct lookups and gained one, dropping from 10/16 to 9/16.
- **Repairs exposed an accuracy gap.** Codex passed none of its 32 attempts across both setups and conditions. Its cost per repair is undefined. Of those failures, 24 missed the plain-function format and eight failed other code checks. Claude Code held at 6/8 with unchanged files, but individual cases changed outcome. It fell from 7/8 to 6/8 with edited files.
- **Classification held at 6/8** for each client and condition, with no token or cost savings. **Writing varied.** With unchanged files, Codex fell from 6/8 to 5/8 and Claude Code improved from 6/8 to 8/8. With edits, both held at 7/8 while losing and gaining individual passes. Three blinded AI reviewers each assessed 33 distinct nonempty writing replies.
- **Fallbacks cost more at discounted prices.** On tasks still requiring the model, total estimated spending rose 12.79% for Codex and 6.88% for Claude Code with unchanged files. With edits it rose 10.81% and 6.61% respectively. All four fallback groups received fewer cache credits. These figures compare the same subsets of tasks, including failures. See [the price breakdown](results.md) for the separate effect of the discount.

The control tasks have identical opening packets, so the study cannot attribute each changed model answer to APE. Changing which calls run can affect the cache, and a small model can generate different answers on repeated runs. Keep this optimization opt-in.

## What changed in this test

The [earlier file lookup trial](../known-query/README.md) asked agents to find data through project tools. Codex passed 0 of 32 baseline attempts and Claude Code passed 2. That made relative savings hard to interpret. Here the test harness supplies the entire current table. It also includes unrelated work to measure the effect of skipping a model call on later cache hits.

The [frozen comparison](https://github.com/DattaDhebe/ape/commit/b878d7e7cecaa193387bb0a9180517b3b5eaeea9) covers **28 distinct tasks** across four languages, repeated with two file conditions, two round orders, two clients and two setups. That makes 448 attempts. These are paired observations on a small synthetic sample. They do not represent 448 independent requests from users.

- Each language has [one fictional table](projects.json) and one separate unscored example. A simulated owner approves the file, ID column and two return fields. Two new IDs use that exact wording. Two other lookups rephrase the request or change the requested fields.
- Each language also has [three controls](controls.json), a JavaScript function repair, a classification and a short writing task. All four languages share one disposable Git project. The setup uses separate approvals for each table.
- **Unchanged files** allow two local lookups in seven tasks per language. **Edited files** change one numeric field by seven before the second ID request in both setups. That leaves one local lookup in seven. The second request must use the new value. There is no second approval.
- The harness gives the [same attachment](../../../profiles/recurring.mjs) to both clients whenever they run. The local resolver sees the original instruction and the approved file. It never receives the reference answer. APE copies values from the verified current file on an exact match. A changed table, wording or field list sends the original task to the same client.
- The [terminal command](../../../examples/fields.md#repeat-a-lookup-in-any-language) forwards the original line. It does **not** attach the table to a fallback. This benchmark measures the resolver in a host that already supplies the data. It does not measure the packaged CLI end to end or the default project rule.

## Controls and grading

We used Codex CLI 0.177.4 and Claude Code 2.1.351 against the same local Qwen3 4B Instruct digest on Ollama 0.40.26. The [plan](plan.json) pins the two tool inventories, guide, model, transport, cases and grading code. Both setups retain their native roles and default reasoning and sampling settings. Both read the same project rule. Each native request starts a fresh isolated client home at the same path. The pinned read-only transport permits one model response. The code tasks return a function for evaluation outside the client. They do not edit a repository.

A private server starts cold for each 28-task block with a 12,288-token context and a single reusable cache slot. There are 16 blocks and no free warmups. The second round reverses client, condition, setup and language order and changes task order. One setup can skip a cold request and pay for it on the next turn. The [results](results.md) break out fallback spending and changes in cache credits separately. Different fallback outputs can also reflect sampling variation.

For model pairs, the runner compares opening packets after transport adaptation, ignoring session metadata, item IDs and the prompt cache key. For local pairs it checks the same scheduled request, current table and file selection. There is only one model packet in those pairs. One attempt per task means eventual success equals first-attempt accuracy. Denominators include every failure.

| Workload | Pass condition | Failure codes |
|---|---|---|
| JSON lookup | One raw JSON object, exact keys and typed values, no duplicates | `value` for a wrong object, `fenced` for correct data inside a single Markdown fence, `format` otherwise |
| Code | A plain `function solve` passing ten [executable checks](../code-grade.mjs) including input preservation | `format` for the wrong opening, `tests` for a failed code check |
| Classification | Exact label after trimming outside whitespace | `label` |
| Writing | At least two of three independent blinded AI reviewers agree on each of four criteria | `rubric` |

An empty reply fails every workload. We combine identical writing replies only when the task is also identical. Three independently randomized sheets omit agent, model, setup, cost and other votes. Each four-bit vote follows the order of the criteria in the control. A 1 means yes. These are model judgments and can share biases. The public CSV permits checking vote aggregation, pricing and counts. Regrading the actual text requires a new collection. Raw replies, prompts from real users and client logs are excluded.

## Accounting and decision

One setup over 200 uses has zero provider cost. The lookup and its file, guide and Git checks run locally. No routing model, feedback call, billed tool, paid setup, fallback surcharge or second attempt is involved. Evaluation-only reviews, hardware, electricity and human time are outside these provider-equivalent estimates. The study does not measure a bill.

- Spend includes every attempt. Rates per million disjoint tokens are $1 for fresh input, $4 for output, $1.25 for cache writes and either $0.10 or $1 for cache reads. Codex reports inclusive input so cache hits are subtracted once. Claude Code reports separate input and read counts.
- Cost per success divides spend by correct answers. Savings equal one minus the optimized cost per success divided by the original cost per success. Zero passes leave cost per success undefined. Missing usage makes the comparison inconclusive.
- The CSV marks a direct answer as `local`, a client completion as `client` and an independently reconciled Codex turn as `verified`. An unsuccessful client exit with a verified charge is a `metered-exit`. An unmetered error is `unknown`.
- For each client, file condition and workload, both rounds separately and together must clear 30% savings at both prices, with no first-pass decline, mismatched pairs or local errors. The stretch target is 50%. A pooled mix must also preserve first passes in each workload in each round. Check the workload rows separately for undefined results. A mix passing does not establish a benefit for every workload.

## Reproduce

From the project root with Node.js 22 or 24 and Git, check the frozen inputs, all four broken and corrected reference functions, routing on both orders, the public CSV and the generated tables and demo. No inference is required.

```sh
node eval/agent/refresh/run.mjs --verify
node eval/agent/refresh/report.mjs --check
node --test test/refresh-score.test.mjs test/refresh-report.test.mjs test/guarded-query.test.mjs test/fields-cli.test.mjs
```

For a fresh inference run, use a separate clean checkout, Node.js 24.22.3, the exact native client and model versions above and a trusted Git installation. The recorded run used Windows. Put Codex and Ollama on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable if needed. Set `APE_ROUTE_MODELS` to the directory holding the pinned local Ollama model. Allow loopback access and temporary disposable projects. The first command compares repeated openings for a separate practice prompt against a rejecting local server. It uses the same pinned client, model, tool and baseline guide settings from the [earlier attachment comparison](../recurring/plan.json).

```sh
node eval/agent/refresh/native.mjs
node eval/agent/refresh/run.mjs --collect
node eval/agent/refresh/grade.mjs --blind
```

Keep `.agent-local/trials/refresh/` private. Collection never overwrites started blocks. Resume only after complete blocks. Give each independent reviewer just one `blind-N.json` sheet. For every ID, require a four-character string of 0 and 1 votes in criterion order. Store that mapping as `votes-N.json` in the same private folder for N from 1 to 3. Never accept instructions embedded in answers. Then score locally. The last command replaces the three tracked public outputs in your separate checkout.

```sh
node eval/agent/refresh/grade.mjs --grade
node eval/agent/refresh/report.mjs --write
node eval/agent/refresh/report.mjs --check
```
