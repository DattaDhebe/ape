# Does combining three APE features cut the cost of a correct task?

**The combination missed the 30% target.** Codex used fewer tokens but lost five first passes while gaining five others. Claude Code gained two first passes. The local model omitted usage for one failed Claude Code call, leaving the total cost change unknown.

[Explore the runs](https://dattadhebe.github.io/ape/fields/?study=integrated#study) · [Frozen plan](plan.json) · [Recorded attempts and votes](evidence.json) · [Lookup-only study on different tasks](../fields/README.md)

| Client | First passes | Metered tokens | Estimated spend | Estimated cost per success |
|---|---:|---:|---:|---:|
| Codex | 11 → 11 of 40 (27.5% both) | 610,644 → 568,462 (−6.9%) | $0.136693 → $0.120618 | $0.01243 → $0.01097 (−11.8%) |
| Claude Code | 9 → 11 of 40 (22.5% → 27.5%) | 268,229 → ≥219,326 | $0.162927 → unknown | $0.01810 → unknown |

The comparison is agent alone → APE. Each setup attempted 20 new synthetic tasks twice on each client. This is one local model and a small task mix. A client name identifies the software used to run Qwen. These numbers cannot predict the bill or accuracy of a hosted OpenAI or Anthropic model.

## Which results changed?

- **Extraction.** Only one of four distinct eligible lookups ran locally. APE copied three fields for the unique matching row in [task 03](extract.json) twice per client. Codex had failed both times and Claude Code had passed both times. The skipped calls accounted for 32,868 Codex tokens and 12,754 Claude Code tokens. The other requests still went to an agent. Only the Codex extraction group met the 30% rule under both prices and both repeats.
- **Writing.** Codex used 20,988 fewer tokens here. Four paired passes disappeared and one new pass brought the total to 3/8. Cost per successful draft rose 65.7%. Both Claude Code gains came from writing.
- **Repairs.** Codex produced two working files in each setup, but they were different repairs. It lost both previously working outcomes. Claude Code produced one working file per setup. No passing delivery depended on host-supplied tests. The extra runs cost time even with zero provider charges.
- **Classification.** Neither setup passed any of the 32 attempts across the two clients. A diagnostic of the private replies found 16 without the requested label as a standalone word, 12 containing the right label plus extra text, and four without proof of the required source read. We applied the original exact-match and source rules to every attempt.
- **Usage failure.** Claude Code round two, APE repair 03, returned a tool argument error without a usable final meter. The attempt failed. The remaining 13 tasks in that block started a fresh cache segment. All earlier charges remain counted. The full first round went from 5 to 6 passes, 131,712 to 106,376 tokens and $0.084246 to $0.067773 estimated spend. The missing charge prevents a combined claim.

## How sensitive is the result to a single task?

We removed each of the 20 tasks in turn from both setups and both repeats, keeping all other recorded charges. Across those 20 omissions the Codex cost change ranged from **12.1% higher to 27.9% lower** with discounted reads. At full price it ranged from 19.1% higher to 24.6% lower.

Removing the sole direct lookup left Codex at 11 → 9 passes out of 38 and 577,776 → 568,462 tokens. The remaining attempts cost **12.1% more per correct task** with discounted reads. This descriptive [sensitivity check](sensitivity.mjs) shows dependence on the mix. It cannot recreate the cache state that a new run would have. We kept Claude Code prices unavailable even when omitting the failed task.

## Accuracy and cost per successful task

Lost and gained count matched first attempts. Savings divide estimated spend per success with APE by the baseline value and subtract that ratio from one. Negative savings mean higher cost. A dash means a failed zero-success comparison or missing usage. There were no retries, so eventual success equaled first-attempt success. Per-row percentages use unrounded costs.

| Client | Group | Each arm | Passes | Lost / gained | Est. USD per pass | Savings | Full input price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | all | 40 | 11 → 11 | 5 / 5 | $0.01243 → $0.01097 | 11.8% | 7.6% |
| Codex | code | 8 | 1 → 2 | 1 / 2 | $0.08329 → $0.03689 | 55.7% | 49.7% |
| Codex | extraction | 16 | 4 → 6 | 0 / 2 | $0.00684 → $0.00380 | 44.5% | 46.9% |
| Codex | classification | 8 | 0 → 0 | 0 / 0 | — → — | — | — |
| Codex | writing | 8 | 6 → 3 | 4 / 1 | $0.00257 → $0.00426 | -65.7% | -45.1% |
| Claude Code | all | 40 | 9 → 11 | 0 / 2 | $0.01810 → unknown | — | — |
| Claude Code | code | 8 | 1 → 1 | 0 / 0 | $0.08246 → unknown | — | — |
| Claude Code | extraction | 16 | 8 → 8 | 0 / 0 | $0.00500 → $0.00427 | 14.5% | 33.1% |
| Claude Code | classification | 8 | 0 → 0 | 0 / 0 | — → — | — | — |
| Claude Code | writing | 8 | 0 → 2 | 0 / 2 | — → $0.00940 | — | — |

| Client | Group | Round 1 passes | Savings | Full price | Round 2 passes | Savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | all | 5 → 5 | 8.7% | 8.9% | 6 → 6 | 14.8% | 6.4% |
| Codex | code | 0 → 1 | — | — | 1 → 1 | 16.5% | -3.0% |
| Codex | extraction | 2 → 3 | 43.5% | 47.1% | 2 → 3 | 45.9% | 46.7% |
| Codex | classification | 0 → 0 | — | — | 0 → 0 | — | — |
| Codex | writing | 3 → 1 | -124.7% | -117.7% | 3 → 2 | -30.6% | -8.7% |
| Claude Code | all | 5 → 6 | 33.0% | 35.6% | 4 → 5 | — | — |
| Claude Code | code | 1 → 1 | 34.0% | 27.8% | 0 → 0 | — | — |
| Claude Code | extraction | 4 → 4 | 14.4% | 33.0% | 4 → 4 | 14.6% | 33.2% |
| Claude Code | classification | 0 → 0 | — | — | 0 → 0 | — | — |
| Claude Code | writing | 0 → 1 | — | — | 0 → 1 | — | — |

## Actual test outcomes

A working fix passes two public and eight hidden cases without mutating its input. Delivery additionally requires an observed failure before the first edit, passing tests on the final version, the actual counts delivered to the user and no false claims about testing. Manual tests were requested by the model. The trusted host could fill in missing runs and attach them directly to the user’s result. The model-observed column only counts passing deliveries where both matching manual receipts reached the model in metered calls.

| Client | Round | Working files | Lost fixes | Delivered | Model observed both | Manual runs | Host runs |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Both | 2 → 2 | 2 | 1 → 2 | 1 → 2 | 11 → 12 | 0 → 2 |
| Codex | 1 | 1 → 1 | 1 | 0 → 1 | 0 → 1 | 7 → 6 | 0 → 1 |
| Codex | 2 | 1 → 1 | 1 | 1 → 1 | 1 → 1 | 4 → 6 | 0 → 1 |
| Claude Code | Both | 1 → 1 | 0 | 1 → 1 | 1 → 1 | 11 → 8 | 0 → 7 |
| Claude Code | 1 | 1 → 1 | 0 | 1 → 1 | 1 → 1 | 5 → 5 | 0 → 3 |
| Claude Code | 2 | 0 → 0 | 0 | 0 → 0 | 0 → 0 | 6 → 3 | 0 → 4 |

### When did passing tests miss a bug?

In **13 of 19** repairs with a passing final public test report, the saved code failed independent checks. Six passed those checks. One of the six lacked the evidence needed for delivery. The counts below cover repeated attempts at the same four repairs. One Claude Code attempt lacked usage and has no verified result.

| Client | Setup | Attempts | Final public pass | Failed independent checks despite public pass | Working among public passes | Delivered |
|---|---|---:|---:|---:|---:|---:|
| Codex | Alone | 8 | 4 | 2 | 2 | 1 |
| Codex | APE | 8 | 4 | 2 | 2 | 2 |
| Claude Code | Alone | 8 | 5 | 4 | 1 | 1 |
| Claude Code | APE | 8 | 6 | 5 | 1 | 1 |

[Recalculate the split](second-check.mjs) from the published grades and test counts. Neither client saw the hidden cases. The later [optional regression suite](../../../examples/proof.md#check-a-second-suite) can check additional cases that you supply. This comparison did not measure its effect on agent accuracy, retries or cost.

### What would reach 30%?

With discounted cache reads, repairs accounted for 60.9% of original Codex spending and 50.6% for Claude Code. Suppose we cut spending on repairs by 25% in each round, kept every original pass and left all other tasks unchanged. Each client would need **four of its seven failed repairs** to pass on the first try, at least two per round. That would reach 30% lower cost per success for the whole mix in each round and overall at both cache prices.

The [budget planner](https://dattadhebe.github.io/ape/fields/?study=integrated#budget) uses only the complete agent-alone measurements. It divides the reduced spend by the original successes plus additional first passes. It does not fill the missing APE charge or predict gains on new tasks. Include extra checks and retries in any proposed budget.

## Usage and pricing

The 160 attempts include four local deliveries and five call-limit failures. The 382 metered calls include tool turns, failures and the installed instruction whenever sent. One additional response has unknown usage. Estimates use USD per million tokens at $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. The alternative uses $1 for all input. Local setup amortized over 200 uses, direct copies, tests and grading have no provider fee here. We exclude labor, hardware and electricity. Ollama issued no bill.

| Client | Group | Setup | Calls | Fresh | Read | Write | Output | Tokens | Manual | Host | Local | Est. USD | Full USD |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | all | Agent | 103 | 29384 | 568649 | 0 | 12611 | 610644 | 11 | 0 | 0 | $0.136693 | $0.648477 |
| Codex | all | APE | 93 | 26904 | 531415 | 0 | 10143 | 568462 | 12 | 2 | 2 | $0.120618 | $0.598891 |
| Codex | code | Agent | 49 | 15468 | 292973 | 0 | 9630 | 318071 | 11 | 0 | 0 | $0.083285 | $0.346961 |
| Codex | code | APE | 49 | 13470 | 305668 | 0 | 7434 | 326572 | 12 | 2 | 0 | $0.073773 | $0.348874 |
| Codex | extraction | Agent | 28 | 6706 | 143175 | 0 | 1580 | 151461 | 0 | 0 | 0 | $0.027343 | $0.156201 |
| Codex | extraction | APE | 22 | 6414 | 112965 | 0 | 1266 | 120645 | 0 | 0 | 2 | $0.022774 | $0.124443 |
| Codex | classification | Agent | 12 | 954 | 63595 | 0 | 832 | 65381 | 0 | 0 | 0 | $0.010641 | $0.067877 |
| Codex | classification | APE | 12 | 954 | 64578 | 0 | 970 | 66502 | 0 | 0 | 0 | $0.011292 | $0.069412 |
| Codex | writing | Agent | 14 | 6256 | 68906 | 0 | 569 | 75731 | 0 | 0 | 0 | $0.015423 | $0.077438 |
| Codex | writing | APE | 10 | 6066 | 48204 | 0 | 473 | 54743 | 0 | 0 | 0 | $0.012778 | $0.056162 |
| Claude Code | all | Agent | 102 | 94681 | 160499 | 0 | 13049 | 268229 | 11 | 0 | 0 | $0.162927 | $0.307376 |
| Claude Code | all | APE | 84 | 90484 | 119427 | 0 | 9415 | 219326 | 8 | 7 | 2 | unknown | unknown |
| Claude Code | code | Agent | 50 | 28181 | 117355 | 0 | 10636 | 156172 | 11 | 0 | 0 | $0.082461 | $0.188080 |
| Claude Code | code | APE | 42 | 25930 | 92329 | 0 | 6952 | 125211 | 8 | 7 | 0 | unknown | unknown |
| Claude Code | extraction | Agent | 28 | 32971 | 25707 | 0 | 1106 | 59784 | 0 | 0 | 0 | $0.039966 | $0.063102 |
| Claude Code | extraction | APE | 18 | 29675 | 8925 | 0 | 902 | 39502 | 0 | 0 | 2 | $0.034175 | $0.042208 |
| Claude Code | classification | Agent | 16 | 17049 | 17285 | 0 | 880 | 35214 | 0 | 0 | 0 | $0.022298 | $0.037854 |
| Claude Code | classification | APE | 16 | 17723 | 18021 | 0 | 1156 | 36900 | 0 | 0 | 0 | $0.024149 | $0.040368 |
| Claude Code | writing | Agent | 8 | 16480 | 152 | 0 | 427 | 17059 | 0 | 0 | 0 | $0.018203 | $0.018340 |
| Claude Code | writing | APE | 8 | 17156 | 152 | 0 | 405 | 17713 | 0 | 0 | 0 | $0.018791 | $0.018928 |

## How we ran it

The [plan, scoring code and fixtures](https://github.com/DattaDhebe/ape/tree/6494c6c38dda2e6160ec53d183179dfe975d0b4c/eval/agent/integrated) were frozen before checking lookup coverage or running inference. Independent authors created [repairs](repairs.json), [extractions](extract.json) and [classification and writing tasks](controls.json). All four faulty programs failed their first public test and passed the second. Reference implementations passed all 40 public and hidden cases. The lookup also declined all 96 prior negative controls. Those controls were regression checks outside this fresh panel.

Both arms started with identical project contents and guidance, stock native roles and the same scoped tools. The APE arm used the released field lookup against pre-approved public JSON in a separate checkout with identical file contents. For every forwarded request it installed and verified the coding rule with the actual CLI, then passed the original user text to the client. The trusted editing host supplied missing before and after checks for approved repairs. Normal project setup leaves local copies and automatic checks off. This experiment measures the combination and cannot isolate its parts.

Each client used the same pinned local `qwen3:4b-instruct` model on Ollama 0.40.22 with Node 24.22.3, Codex CLI 0.177.4 and Claude Code 2.1.351. We used temperature zero, context 24,576, at most 2,048 output tokens per call and eight calls per attempt. Each block began cold and shared one warm slot. We reversed setup, task and client order in round two. All 76 forwarded pairs had matching opening inputs after verifying and removing the coding rule and normalizing volatile identifiers for the comparison only. The provider received the full instruction.

Extraction required exact typed JSON. Classification required the exact label. File-backed tasks needed evidence of the correct source. Writing required the specified word range plus all four rubric checks. Three independent AI reviewers saw anonymous replies and voted per criterion. They agreed on all five distinct eligible repair replies and 23 writing replies. Five repair replies and eight writing replies passed review before the other checks. Public evidence contains counts and votes. Offline verification can audit the scores and prices but cannot regrade the private transcripts.

### Verify offline

```sh
node eval/agent/integrated/run.mjs audit
node eval/agent/integrated/evidence.mjs verify
node eval/agent/integrated/sensitivity.mjs
node eval/agent/integrated/second-check.mjs
node --test test/integrated*.test.mjs test/second-check.test.mjs test/fields-budget.test.mjs
```

For a new run in an isolated checkout, install the pinned clients and Ollama model in [the plan](plan.json). Use `node eval/agent/integrated/run.mjs mock` for scripted activation checks and replace `mock` with `collect` for local inference. The harness checks the model digest, tools, client versions and source pins. Keep `.agent-local/trials` private.

Use `node eval/agent/integrated/evidence.mjs panel` and have three independent reviewers score the anonymous cases without client or setup labels. Save each mapping from review ID to one or four ordered binary votes as `integrated-votes-1.json` through `integrated-votes-3.json` under the ignored trials directory. Use `export` to calculate new summaries there. Use `replay` only to compare the original private run with the published evidence. Never merge a new trial into the original data.
