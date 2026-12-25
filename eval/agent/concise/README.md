# What did shorter instructions save on the first call?

**Keep the default setup.** Both clients used fewer tokens on these self-contained tasks. Neither delivered a fully correct repair or extraction. Codex moved from zero to four correct answers, leaving baseline cost per success undefined. Claude Code lost a classification pass. Neither qualified for automatic use.

[Compare the tasks and adjust prices](https://dattadhebe.github.io/ape/concise/) · [Frozen plan](plan.json) · [Anonymous grades and charges](evidence.json) · [Synthetic requests and references](cases.json)

## Token totals and accuracy

Each row covers 32 attempts including failures. One answer per attempt means first and eventual accuracy are identical. No delivery edits or retries were allowed. The token totals include cache reads. No cache writes were reported.

| Client | Instructions | Fresh input | Cache reads | Output | Total tokens | Estimated spend | Correct |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Default | 13,834 | 143,190 | 4,408 | 161,432 | $0.04579 | 0/32 |
| Codex | Concise | 6,974 | 40,290 | 1,814 | 49,078 | $0.01826 | 4/32 |
| Claude Code | Default | 49,008 | 3,106 | 3,198 | 55,312 | $0.06211 | 4/32 |
| Claude Code | Concise | 20,118 | 1,180 | 1,664 | 22,962 | $0.02689 | 3/32 |

Total tokens fell 69.6% in Codex and 58.5% in Claude Code. **Cost per success** divides total estimated spend by delivered passes, including the expense of failures. One model and two repeats cannot predict hosted bills or other projects.

### First passes by repeat

Each pair shows default → concise. Each workload had four attempts per condition per repeat. The last two columns report pooled cost per success in US dollars and the percentage change under two price assumptions. Positive savings mean a lower estimate.

| Client | Workload | Repeat 1 | Repeat 2 | Cost per success | Savings at discounted / full input prices |
| --- | --- | ---: | ---: | --- | --- |
| Codex | Code | 0 → 0 | 0 → 0 | undefined → undefined | undefined |
| Codex | Extraction | 0 → 0 | 0 → 0 | undefined → undefined | undefined |
| Codex | Classification | 0 → 0 | 0 → 0 | undefined → undefined | undefined |
| Codex | Writing | 0 → 2 | 0 → 2 | undefined → $0.00091 | undefined |
| Codex | All | 0 → 2 | 0 → 2 | undefined → $0.00456 | undefined |
| Claude Code | Code | 0 → 0 | 0 → 0 | undefined → undefined | undefined |
| Claude Code | Extraction | 0 → 0 | 0 → 0 | undefined → undefined | undefined |
| Claude Code | Classification | 1 → 0 | 1 → 1 | $0.00672 → $0.00495 | 26.3% / 27.4% |
| Claude Code | Writing | 1 → 1 | 1 → 1 | $0.00719 → $0.00326 | 54.7% / 54.1% |
| Claude Code | All | 2 → 1 | 2 → 2 | $0.01553 → $0.00896 | 42.3% / 42.6% |

Only Claude Code writing cleared the thresholds in both repeats. It passed the same single task twice. Claude Code’s pooled 42.3% reduction across workloads is inconclusive. The first repeat saved 12.7% and lost a matched pass. The second saved 57.0% and preserved all passes. Neither includes a correct repair or extraction. The Codex writing gains came from two requests repeated twice.

### Where answers failed

A separate [post-study diagnostic](diagnose.mjs) tested whether a single Markdown wrapper could explain the failures. It recovered **zero** code or extraction passes. Four Claude Code repair answers and four Codex extractions in the default setup had wrappers. With concise instructions all 16 extraction replies parsed as JSON objects, but each missed at least one expected value. Both clients repeatedly missed the prop count, duration in seconds and number of bikes. This check did not change any grade.

A separate [pretrial screen](screen.json) of a proposed wrapper removal recognized 8 of 20 eligible replies and changed 1 of 40 controls. The false match asked for mandatory fields but supplied no list. We excluded the change from both arms before any model runs. See the [frozen policy](https://github.com/DattaDhebe/ape/commit/fd05a2e).

## How we compared

- **Inputs** were [fixed before collection](https://github.com/DattaDhebe/ape/commit/669bb1b). Each client had the same clean Git tree, the same project rule and a fresh home for each request. The only treatment was the [concise role](../../../profiles/concise.mjs) loaded using the client’s native instruction file option. Neither arm could use tools. This is an isolated local experiment on pasted code and data. It does not measure normal workspace editing or the APE setup rule.
- **Matching** verified the exact project rule and request at the provider boundary and compared inputs outside the native role, session identifiers and Claude Code’s automatic clean Git status. The custom role omits that status reminder, so the observed impact includes that difference. The comparison used native CLI settings, the same local model, temperature zero, a 12,288-token context and a 768-token output cap. Every block of 16 began with a private cold server and allowed reuse within the block. Repeat two reversed client, condition and task order.
- **Grading** used 44 executable tests across four JavaScript fixes, exact typed JSON and literal labels. The four writing tasks required the inclusive word range and all four rubric criteria. Three independent blinded AI reviewers scored each of 16 distinct replies. Each criterion needed two votes. We counted whitespace-separated pieces containing a letter or number. Reviewers can share biases.
- **Pricing** used $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output per million tokens. Full pricing charges both kinds of cache tokens at $1. All 128 calls had usage data. Setup has zero fees over 200 uses. There were no model calls for optimization or paid tools. Hardware, electricity and grading costs are excluded. Missing charges or no successes would leave the corresponding cost undefined.
- **Decision** requires at least 30% savings at both prices, without losing a previously correct answer, for each workload and client in both repeats and pooled. The stretch target is 50%. A combined result cannot rescue a failing workload. Normal project behavior stays unchanged.

## Reproduce

Run these from the checkout root. The first command checks the plan and executable fixtures. The second recomputes 30 comparisons from public evidence, including both repeats and both prices. The third generates the offline demo.

```sh
node eval/agent/concise/run.mjs audit
node eval/agent/concise/run.mjs verify
node scripts/export-concise.mjs
```

The original verify command imported itself during startup. A [recorded reporting fix](verification-fix.json) reuses the already loaded study. The [regression test](../../../test/concise-demo.test.mjs) checks the original runner digest after reversing only the reporting and source verification changes. Collection, scoring, results and the original plan are unchanged. Private replay reproduced all 128 records.

For new trials use a disposable checkout with Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.22. Use local Qwen3 4B Instruct with the digest in the plan. Put the binaries on PATH or set `APE_CLAUDE_BIN` for Claude. Use a matching local `OLLAMA_MODELS` directory. No provider keys are needed.

```sh
node eval/agent/concise/run.mjs mock
node eval/agent/concise/run.mjs collect
node eval/agent/concise/run.mjs blind
```

Give each independent reviewer one private `.agent-local/trials/concise-review-N.local.json` file. Set each `checks` to four bits in rubric order, using 1 for met and 0 for missed. Judge length separately. Run `node eval/agent/concise/run.mjs replicate` for a new private result. The original collectors can use `replay` to verify their local records. Run `node eval/agent/concise/diagnose.mjs` for the separate wrapper and field check. Keep local files private. Only anonymous grades, review votes, word counts and token charges are public.
