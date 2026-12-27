# Can APE confirm a fix as soon as it’s saved?

[Explore the results](https://dattadhebe.github.io/ape/reporter/aftersave.html) · [Download CSV](https://dattadhebe.github.io/ape/reporter/aftersave.csv) · [Track your own usage](../../../examples/savings.md)

**The experimental shortcut stays off.** Across 112 fresh sessions, both clients delivered more correct answers with fewer tokens. Codex also produced three fewer working files. Claude Code confirmed the same incorrect repair twice.

## Before and after

Each client attempted 14 tasks twice with the ordinary agent and twice with local verification enabled. Setup order varied by round and client. The estimates below include cache pricing. The local model generated no provider bill.

| Before → after | Correct first try | Tokens | Estimated spend | Cost per success | Savings per success |
|---|---:|---:|---:|---:|---:|
| Codex | 0/28 → 5/28 | 607,967 → 574,531 | $0.150359 → $0.143593 | No passes → $0.028719 | Undefined |
| Claude Code | 5/28 → 12/28 | 299,030 → 232,934 | $0.169210 → $0.144994 | $0.033842 → $0.012083 | 64.3% |

- **Codex** used 5.5% fewer tokens and made 94 model calls instead of 100. The baseline produced 10 working files out of 16 repair attempts. Seven had a verified final test result and reached review. Five replies failed the requirement to give a test result in the request language and two failed the explanation check. With the shortcut, seven files worked and five deliveries qualified. Without a baseline success, a savings percentage would be misleading.
- **Claude Code** used 22.1% fewer tokens and made 84 calls instead of 103. Both setups produced 12 working files out of 16. Estimated spend fell 14.3%. The larger reduction in cost per correct task reflects more successful deliveries.
- **False confirmations** occurred on the thumbnail exporter in both Claude Code rounds. The project suite and four extra checks passed. Hidden cases 2 and 3 in [repair 05](repairs-b.json) failed on a file without an extension in a dotted folder and on a filename starting with a dot. Both attempts count as failures. Of 15 local replies across the clients, 13 passed independent grading.
- **Controls** saw no correct writing deliveries in either setup. Both clients also failed all repairs that required an explanation. Claude Code delivered four correct extraction or classification answers per setup. Codex delivered none. The shortcut never activated on these tasks.
- **Coverage** includes all 381 metered calls. Two Codex attempts with the shortcut and two Claude Code attempts in each setup reached the request limit. No charges were missing. Three reviewers agreed on all 63 criteria across 24 distinct assignments. These are AI judgments, and agreement does not guarantee accuracy.

## Results by task, language and round

Savings columns compare estimated cost per success. Each subgroup includes only its own attempts. The two rounds used the same requests in opposite order.

### Codex

| Both rounds | Correct first try | Gained / lost | Tokens | Local replies | Savings with cache rates | Full price | 30% goal |
|---|---:|---:|---:|---:|---:|---:|---|
| All tasks | 0/28 → 5/28 | 5 / 0 | 607,967 → 574,531 | 5 | Undefined | Undefined | Unproven |
| Repairs | 0/16 → 5/16 | 5 / 0 | 521,050 → 487,606 | 5 | Undefined | Undefined | Unproven |
| Extraction | 0/4 → 0/4 | 0 / 0 | 43,996 → 44,004 | 0 | Undefined | Undefined | Unproven |
| Classification | 0/4 → 0/4 | 0 / 0 | 21,439 → 21,439 | 0 | Undefined | Undefined | Unproven |
| Writing | 0/4 → 0/4 | 0 / 0 | 21,482 → 21,482 | 0 | Undefined | Undefined | Unproven |
| Test result only | 0/12 → 5/12 | 5 / 0 | 408,191 → 381,112 | 5 | Undefined | Undefined | Unproven |
| Explanation required | 0/4 → 0/4 | 0 / 0 | 112,859 → 106,494 | 0 | Undefined | Undefined | Unproven |
| English | 0/12 → 0/12 | 0 / 0 | 273,295 → 267,449 | 0 | Undefined | Undefined | Unproven |
| Spanish | 0/8 → 3/8 | 3 / 0 | 140,740 → 123,484 | 3 | Undefined | Undefined | Unproven |
| French | 0/8 → 2/8 | 2 / 0 | 193,932 → 183,598 | 2 | Undefined | Undefined | Unproven |

| Run | Correct first try | Working files | Calls | Tokens | Spend | Cost per success |
|---|---:|---:|---:|---:|---:|---:|
| All tasks · 1 | 0/14 → 2/14 | 4 → 3 | 50 → 49 | 302,264 → 300,147 | $0.073112 → $0.075513 | No passes → $0.037756 |
| All tasks · 2 | 0/14 → 3/14 | 6 → 4 | 50 → 45 | 305,703 → 274,384 | $0.077247 → $0.068081 | No passes → $0.022694 |
| Repairs · 1 | 0/8 → 2/8 | 4 → 3 | 42 → 41 | 258,801 → 256,682 | $0.066453 → $0.068846 | No passes → $0.034423 |
| Repairs · 2 | 0/8 → 3/8 | 6 → 4 | 42 → 37 | 262,249 → 230,924 | $0.070625 → $0.061434 | No passes → $0.020478 |

### Claude Code

| Both rounds | Correct first try | Gained / lost | Tokens | Local replies | Savings with cache rates | Full price | 30% goal |
|---|---:|---:|---:|---:|---:|---:|---|
| All tasks | 5/28 → 12/28 | 7 / 0 | 299,030 → 232,934 | 10 | 64.3% | 67.1% | Unproven |
| Repairs | 1/16 → 8/16 | 7 / 0 | 264,786 → 198,690 | 10 | 89.6% | 90.4% | Unproven |
| Extraction | 2/4 → 2/4 | 0 / 0 | 17,410 → 17,410 | 0 | 0.0% | 0.0% | Unproven |
| Classification | 2/4 → 2/4 | 0 / 0 | 8,320 → 8,320 | 0 | 0.0% | 0.0% | Unproven |
| Writing | 0/4 → 0/4 | 0 / 0 | 8,514 → 8,514 | 0 | Undefined | Undefined | Unproven |
| Test result only | 1/12 → 8/12 | 7 / 0 | 207,347 → 141,251 | 10 | 90.3% | 91.2% | Unproven |
| Explanation required | 0/4 → 0/4 | 0 / 0 | 57,439 → 57,439 | 0 | Undefined | Undefined | Unproven |
| English | 1/12 → 2/12 | 1 / 0 | 126,474 → 101,125 | 4 | 56.3% | 59.5% | Unproven |
| Spanish | 0/8 → 4/8 | 4 / 0 | 65,858 → 38,511 | 4 | Undefined | Undefined | Unproven |
| French | 4/8 → 6/8 | 2 / 0 | 106,698 → 93,298 | 2 | 39.7% | 41.3% | Unproven |

| Run | Correct first try | Working files | Calls | Tokens | Spend | Cost per success |
|---|---:|---:|---:|---:|---:|---:|
| All tasks · 1 | 3/14 → 6/14 | 6 → 6 | 51 → 41 | 146,456 → 113,468 | $0.083711 → $0.071399 | $0.027904 → $0.011900 |
| All tasks · 2 | 2/14 → 6/14 | 6 → 6 | 52 → 43 | 152,574 → 119,466 | $0.085499 → $0.073595 | $0.042750 → $0.012266 |
| Repairs · 1 | 1/8 → 4/8 | 6 → 6 | 43 → 33 | 129,334 → 96,346 | $0.069929 → $0.057617 | $0.069929 → $0.014404 |
| Repairs · 2 | 0/8 → 4/8 | 6 → 6 | 44 → 35 | 135,452 → 102,344 | $0.071718 → $0.059813 | No passes → $0.014953 |

## How to read these results

**Working file** means a saved change passed two public cases, four additional project regressions and eight hidden cases without changing the input. The starting version fails at least one case in each set. Each reference solution passes all 14. The host only sees the public and regression cases during an attempt.

**Correct delivery** also requires normal completion, a passing project suite on the final save and a truthful result in the language of the request. Two tasks require a brief explanation of the original bug and the fix. Three blind AI reviewers score each otherwise qualifying reply against anonymized execution facts. They see the original and final code for explanation tasks. Each criterion needs at least two votes. Identical review inputs share votes. AI votes can be wrong.

Six read-only requests cover extraction, classification and writing. Each workload includes one inline task and one that requires the specified file to appear in a billed context. Extraction requires typed JSON and classification requires the exact label. Writing requires the stated word range and majority approval on each of four criteria.

**Accuracy** counts correct deliveries on the first attempt. Eventual accuracy is identical because there is one attempt per task per round. Internal corrections, failed calls and failed attempts count toward spend. A paired loss means the baseline passed that task in that round and the optimized setup failed it. A gain is the reverse. The two repair subgroups partition repairs. Language rows cover all workloads and overlap with those subgroups.

### What changed

We froze [the protocol and source hashes](plan.json) in [1c36bd2](https://github.com/DattaDhebe/ape/commit/1c36bd288be24f301836236bc2c571dc353932f5) before collecting model answers. Independent authors supplied [four repairs](repairs-a.json), [four more repairs](repairs-b.json) and [six controls](controls.json). These fixtures are now public. Future tuning needs a new holdout.

Both setups received identical project guidance, tools, starting files and user requests. A temporary isolated Git repository and client home were created for each session. Each client first had to pass five scripted cases with a separate development task. We checked hashes of model-facing opening inputs for each pair. Round two reversed task, setup and client order. Each block of 14 sessions started cold and allowed cache reuse within it. Actual cache hits can vary.

- The **baseline** relies on the agent to save the fix, request tests and report the outcome.
- **With APE**, a trusted host can [confirm a save locally](../../../profiles/finish-save.mjs). Only six requests authorize a brief confirmation. The host requires one successful edit in the tool log, a matching native acknowledgement and a changed revision. It runs the project suite on the saved file. On success, it runs four more project checks. If both sets pass on the same revision, the host returns the exact counts in English, Spanish or French. Otherwise the model continues normally. The host never feeds the independent grading cases or their results back to the agent.
- A local reply uses one of the eight allowed client requests. It incurs no inference charge. The native client must exit normally delivering that exact response. One project suite run and one group of four regressions count as two host runs. The suite includes 6 or 55 fixed background tests plus the two public repair cases.
- The host knows the permitted response, approved tests, scope and language from the task contract. A real integration must independently authorize those decisions, serialize writes, isolate the checks and bind the revision to all mutable project state. The project instruction files alone cannot do this. Use only the synthetic projects with this runner.

Codex CLI 0.177.4 and Claude Code 2.1.351 ran Qwen3 4B Instruct locally through Ollama 0.40.22. Temperature was zero, context was 24,576 tokens and each generation allowed up to 2,048 output tokens. The benchmark measures these clients with a local model. Results cannot predict hosted model performance.

### Prices and limits

Estimated spend uses USD per million tokens at $1 fresh input, $4 output, $0.10 cache reads and $1.25 cache writes. Full price uses $1 for every input category. The local model produced no provider invoice. One local setup spread over 200 uses, tools, automatic verification and local confirmations had zero provider fees. Estimates exclude hardware, power, labor and evaluation overhead. Extra tests still take time.

Cost per success divides all metered spend by correct deliveries. Savings subtract the ratio of optimized to baseline cost per success from one. Positive percentages mean lower cost per success. Zero passes or missing usage leave the comparison undefined. The 30% goal and 50% stretch require both prices to clear the threshold in both rounds and overall, no lost passes or working files, complete metering for the client, a local reply in each round and no locally confirmed incorrect file for that client. Without exposure, changes can reflect ordinary session variation. Two rounds on small synthetic projects give limited evidence.

## Reproduce the comparison

Run the offline checks from the repository root with Node.js 22 or 24.

```sh
node eval/agent/aftersave/run.mjs audit
node eval/agent/aftersave/evidence.mjs verify
node eval/agent/aftersave/tables.mjs markdown
node --test "test/aftersave-*.test.mjs"
```

[Public evidence](evidence.json) contains counts, tool outcomes and review votes. Charges are fresh input, cache read, cache write and output in order. A tool event records the name, one-based model turn and outcome. Completed checks also include the pass count and the first billed turn confirming receipt when known. A host entry records the stage, zero-based position of the successful save and number passed. `finish` means the client delivered the local reply. A successful test alone does not guarantee a correct answer.

Omit `markdown` to print the CSV. The `baseline` and `optimized` rows give totals for each setup. Paired gains, losses and savings fractions apply to the comparison and repeat on both rows. Empty price or savings fields mean the quantity is undefined.

For fresh inference, use a separate checkout with the pinned client, Node and Ollama versions and the matching model digest. Set `APE_CLAUDE_BIN` to the Claude executable and `OLLAMA_MODELS` to the local model directory if necessary. Run `node eval/agent/aftersave/run.mjs mock` to check both native clients with a loopback provider. Replace `mock` with `collect` to run the full study. Only complete blocks with matching openings can be reused. Preserve any interrupted attempt. Never silently retry a failed trial.

Run `node eval/agent/aftersave/evidence.mjs panel`. Give only the anonymous panel to three independent reviewers. Save `aftersave-votes-1.json` through `aftersave-votes-3.json` under `.agent-local/trials`. Each file maps review IDs to strings of binary votes in rubric order, two for short replies, three for explanations and four for writing. Replace `panel` with `export` to generate aggregate files there. Use `replay` with the original private ledgers to compare them with the public evidence. Keep raw transcripts, individual reviews, prompts and edits local.
