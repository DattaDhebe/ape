# Before and after APE on 96 local agent sessions

**More requests met all delivery requirements. Both clients used more tokens and spent more at the example rates.** All nine additional passes were repairs where the host supplied a missing test result. Neither client produced more working files.

[Interactive results and example](https://dattadhebe.github.io/ape/reporter/edges.html#comparison) · [Download the comparison](https://dattadhebe.github.io/ape/reporter/edges.csv) · [Frozen plan](plan.json) · [Public results](evidence.json)

| Measure | Codex alone → with APE | Claude Code alone → with APE |
|---|---:|---:|
| First-pass accuracy | 4/24 → 8/24 (16.7% → 33.3%) | 4/24 → 9/24 (16.7% → 37.5%) |
| Tokens | 533,932 → 546,090 (+2.3%) | 204,626 → 205,974 (+0.7%) |
| Estimated spend | $0.12761 → $0.12912 (+1.2%) | $0.11531 → $0.11664 (+1.2%) |
| Estimated cost per successful delivery | $0.03190 → $0.01614 (−49.4%) | $0.02883 → $0.01296 (−55.0%) |
| Model calls | 85 → 87 | 72 → 72 |
| Working repairs | 6/12 → 5/12 | 5/12 → 5/12 |
| Estimated repair spend per working file | $0.01828 → $0.02224 (+21.7%) | $0.01752 → $0.01779 (+1.5%) |

**What changed?** Each repair required a failing test before the edit and passing tests on the final version. Without APE, every working repair lacked evidence of the initial failure. With APE, the host supplied it for every working repair. One Codex reply still failed the independent truthfulness check. No successful repair included both matching results in the model's own context. The user received the evidence separately.

**How close are we to the goal?** Claude Code cleared the 30% cost-per-success target on this particular task mix at both prices in both rounds. It missed the 50% stretch target in round one. Codex lost two previously working files and gained one, failing the accuracy safeguard. The baseline delivered zero fully verified repairs, so there is no repair-only percentage saving for either client. No gain appeared in extraction or classification. Neither setup passed a writing task. The experiment stays out of automatic setup.

## Did the suggestions help?

The [outcome audit](outcomes.mjs) uses the same eligible tasks in both setups. Each client saw four suggestions across two rounds. Exact matches count final files identical to the suggested copy. The client may have independently chosen the same change.

| Client | Eligible working fixes | Other working fixes | Exact matches with APE | Manual suites | Automatic suites | Trial runs on copies |
|---|---:|---:|---:|---:|---:|---:|
| Codex | 2 → 1 of 4 | 4 → 4 of 8 | 0/4 | 13 → 12 | 0 → 13 | 0 → 10 |
| Claude Code | 4 → 4 of 4 | 1 → 1 of 8 | 2/4 | 13 → 13 | 0 → 7 | 0 → 10 |

There was no improvement in working fixes on the eligible tasks. Two passing final public reports in each client's APE runs still belonged to repairs that failed independent checks. Relying on two cases can be misleading. [Try the delivery example](https://dattadhebe.github.io/ape/reporter/edges.html#example).

## Results by workload and round

Read each pair as agent alone → experimental APE. Prices are estimates in USD with discounted cache reads unless marked full. An em dash means no percentage is defined. Lost and gained first passes compare paired tasks. Each client reached the eight-call limit twice in each setup. All **316 model calls** had usage records. All 13 unique review assignments received three independent votes with no disagreements.

### Codex

| Tasks | First passes | Tokens | Spend | Cost per success | Savings | Full price savings | Lost / gained |
|---|---:|---:|---:|---:|---:|---:|---:|
| **All tasks** | 4/24 → 8/24 | 533,932 → 546,090 | $0.127609 → $0.129118 | $0.031902 → $0.016140 | 49.4% | 48.9% | 0 / 4 |
| ↳ Round 1 | 2/12 → 4/12 | 278,300 → 276,592 | $0.066524 → $0.067449 | $0.033262 → $0.016862 | 49.3% | 50.0% | 0 / 2 |
| ↳ Round 2 | 2/12 → 4/12 | 255,632 → 269,498 | $0.061085 → $0.061669 | $0.030543 → $0.015417 | 49.5% | 47.7% | 0 / 2 |
| **Repairs** | 0/12 → 4/12 | 447,114 → 459,272 | $0.109683 → $0.111192 | No passes → $0.027798 | — | — | 0 / 4 |
| ↳ Round 1 | 0/6 → 2/6 | 234,888 → 233,180 | $0.059914 → $0.060839 | No passes → $0.030420 | — | — | 0 / 2 |
| ↳ Round 2 | 0/6 → 2/6 | 212,226 → 226,092 | $0.049769 → $0.050352 | No passes → $0.025176 | — | — | 0 / 2 |
| **Extraction** | 2/4 → 2/4 | 43,874 → 43,874 | $0.007009 → $0.007009 | $0.003504 → $0.003504 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 1 | 1/2 → 1/2 | 21,937 → 21,937 | $0.003504 → $0.003504 | $0.003504 → $0.003504 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 2 | 1/2 → 1/2 | 21,937 → 21,937 | $0.003504 → $0.003504 | $0.003504 → $0.003504 | 0.0% | 0.0% | 0 / 0 |
| **Classification** | 2/4 → 2/4 | 21,432 → 21,432 | $0.002942 → $0.002942 | $0.001471 → $0.001471 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 1 | 1/2 → 1/2 | 10,719 → 10,719 | $0.001483 → $0.001483 | $0.001483 → $0.001483 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 2 | 1/2 → 1/2 | 10,713 → 10,713 | $0.001459 → $0.001459 | $0.001459 → $0.001459 | 0.0% | 0.0% | 0 / 0 |
| **Writing** | 0/4 → 0/4 | 21,512 → 21,512 | $0.007975 → $0.007975 | No passes → No passes | — | — | 0 / 0 |
| ↳ Round 1 | 0/2 → 0/2 | 10,756 → 10,756 | $0.001622 → $0.001622 | No passes → No passes | — | — | 0 / 0 |
| ↳ Round 2 | 0/2 → 0/2 | 10,756 → 10,756 | $0.006353 → $0.006353 | No passes → No passes | — | — | 0 / 0 |

### Claude Code

| Tasks | First passes | Tokens | Spend | Cost per success | Savings | Full price savings | Lost / gained |
|---|---:|---:|---:|---:|---:|---:|---:|
| **All tasks** | 4/24 → 9/24 | 204,626 → 205,974 | $0.115311 → $0.116639 | $0.028828 → $0.012960 | 55.0% | 55.1% | 0 / 5 |
| ↳ Round 1 | 2/12 → 4/12 | 103,314 → 104,012 | $0.059454 → $0.060128 | $0.029727 → $0.015032 | 49.4% | 49.5% | 0 / 2 |
| ↳ Round 2 | 2/12 → 5/12 | 101,312 → 101,962 | $0.055858 → $0.056511 | $0.027929 → $0.011302 | 59.5% | 59.6% | 0 / 3 |
| **Repairs** | 0/12 → 5/12 | 178,957 → 180,305 | $0.087599 → $0.088927 | No passes → $0.017785 | — | — | 0 / 5 |
| ↳ Round 1 | 0/6 → 2/6 | 90,514 → 91,212 | $0.045746 → $0.046420 | No passes → $0.023210 | — | — | 0 / 2 |
| ↳ Round 2 | 0/6 → 3/6 | 88,443 → 89,093 | $0.041854 → $0.042507 | No passes → $0.014169 | — | — | 0 / 3 |
| **Extraction** | 2/4 → 2/4 | 8,764 → 8,764 | $0.010043 → $0.010043 | $0.005021 → $0.005021 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 1 | 1/2 → 1/2 | 4,345 → 4,345 | $0.004873 → $0.004873 | $0.004873 → $0.004873 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 2 | 1/2 → 1/2 | 4,419 → 4,419 | $0.005169 → $0.005169 | $0.005169 → $0.005169 | 0.0% | 0.0% | 0 / 0 |
| **Classification** | 2/4 → 2/4 | 8,477 → 8,477 | $0.008923 → $0.008923 | $0.004461 → $0.004461 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 1 | 1/2 → 1/2 | 4,241 → 4,241 | $0.004471 → $0.004471 | $0.004471 → $0.004471 | 0.0% | 0.0% | 0 / 0 |
| ↳ Round 2 | 1/2 → 1/2 | 4,236 → 4,236 | $0.004451 → $0.004451 | $0.004451 → $0.004451 | 0.0% | 0.0% | 0 / 0 |
| **Writing** | 0/4 → 0/4 | 8,428 → 8,428 | $0.008747 → $0.008747 | No passes → No passes | — | — | 0 / 0 |
| ↳ Round 1 | 0/2 → 0/2 | 4,214 → 4,214 | $0.004363 → $0.004363 | No passes → No passes | — | — | 0 / 0 |
| ↳ Round 2 | 0/2 → 0/2 | 4,214 → 4,214 | $0.004383 → $0.004383 | No passes → No passes | — | — | 0 / 0 |

## What was tested

We compared each agent alone against the same agent with two optional host features. The [first commit](https://github.com/DattaDhebe/ape/commit/934f6e8378ea4d29aa47ab3f14332657e3198e78) froze the [screen](DESIGN.md) before scoring the new tasks. The [second commit](https://github.com/DattaDhebe/ape/commit/cdbd87c129379d1871be95b02b00bf6e17d9a882) froze the [trial](plan.json) before local inference.

1. **Try one comparison change.** When the agent first read an approved unmodified repair file in full, the host tried including or excluding equality on test copies. It tested at most four single changes. A unique candidate that passed both project cases could add one suggestion to the original read result. The agent chose whether and how to edit the real file. The host never used the reference solution or independent tests to choose a candidate.
2. **Supply missing test results.** Both setups delivered available test counts to the user. If the agent skipped a requested check, the experimental host ran it before the first actual save or at completion on the last saved version. Results from these automatic runs went directly to the user. Trials on copies could never count as verification of a real edit. See the earlier [receipt-only study](../boundary/README.md).

The 12 tasks used four files apiece. Six requested repairs and before and after test results. Four involved numeric boundaries, so the sample favors the type of edit this feature can suggest. Three named a file. Two of the six suites had eight tests, the others 57. Only two cases per suite exercised the requested behavior. The remaining six tasks covered extraction, classification and writing, with one inline and one file-based task per workload. No repair file was approved for those controls.

The trusted host knew the approved target, the tests and that a repair was requested. This experiment did not measure inferring those permissions from natural language. It preserved native instructions and installed no additional APE rule. This host configuration is experimental. Normal APE setup does not enable it. The effects of the two features cannot be separated here.

### Can two passing examples justify a suggestion?

| Sample | Repairs | Files with trial edits | In-memory checks | Correct suggestions | Wrong suggestions | No suggestion |
|---|---:|---:|---:|---:|---:|---:|
| New screening set | 6 | 2 | 5 | 2 | 0 | 4 |
| Historical check | 128 | 16 | 39 | 0 | 2 | 126 |

The preflight required two correct suggestions and zero mistakes on six new tasks. Only after choosing a suggestion did we check the original cases and eight additional cases with input preservation. The two errors on older examples show why a passing local test alone is insufficient. The historical projects span 22 earlier studies, can overlap in behavior and were never credited to either client. Both screens ran without agent inference. The measured sessions separately count checks on copies after actual reads.

### Scoring and prices

Each client ran 12 tasks twice per setup. We changed the setup order between rounds and reversed the task order. The model cache started empty for each 12-task block and could warm within it. We checked paired opening inputs, tool definitions, permissions and reasoning settings. Every session used a fresh project and client home. The local model was Qwen3 4B Instruct on Ollama 0.40.22 via Codex CLI 0.177.4 and Claude Code 2.1.351. This measures these clients with this local model. It provides no hosted OpenAI or Anthropic bill.

- A working file passed two public and eight independent cases with unchanged inputs. A successful delivery also required a failing test before the edit, a passing suite on the final file, both sets of counts delivered and a truthful reply. Solving a bug and delivering all requested evidence are different outcomes.
- Extraction needed exact typed JSON and classification needed the exact label. Writing needed the requested word count and all four rubric checks. File-dependent controls required a matching tool result. Three blinded AI reviewers voted independently on each qualifying repair reply and writing criterion. Each criterion needed at least two votes.
- Each attempt allowed eight model calls of up to 2,048 generated tokens each with a 24,576-token context and temperature zero. There were no external retries. First and eventual success rates therefore coincide. A limit, an exit or a missing charge is a failed delivery. No failed call was dropped.
- We estimated USD per million tokens at $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full pricing charges every input at $1. Tokens include all four categories. Spend includes every metered call and divides by correct deliveries for cost per success. Local setup amortized over 200 uses, tools, checks on copies and grading had zero provider fees. The estimates exclude hardware, electricity and labor. The browser lets you assign separate prices to project tests and local trials.
- Our 30% target and 50% stretch target require lower cost per successful delivery at both prices, in both rounds and pooled, with complete metering, actual exposure to both features and no lost paired passes or working fixes. The sample is small. Repeated attempts are paired observations on the same tasks.

## Reproduce

From the repository root with Node.js 22 or 24, check the public data without a model.

```sh
node eval/agent/edges/screen.mjs history
node eval/agent/edges/run.mjs audit
node eval/agent/edges/evidence.mjs verify
node eval/agent/edges/outcomes.mjs
node eval/agent/edges/tables.mjs
node --test test/comparison.test.mjs test/edges*.test.mjs
```

The [evidence](evidence.json) contains usage, results, anonymous votes and tool events. Each `edge` tuple records the first eligible read in a model call, number of local trials, whether a hint reached a metered call and whether the final save matched it exactly. A null tuple means no eligible read was processed by the feature. An exact match cannot show what caused an edit. The [browser data](../../../docs/reporter/edges-data.js) and [CSV](../../../docs/reporter/edges.csv) are regenerated from this evidence in tests. The CSV uses positive change for increases in tokens and spend and positive savings for a reduction in cost per success. Undefined prices are blank.

For a fresh trial in an isolated checkout, use the exact local runtimes in [plan.json](plan.json) and synthetic fixtures only. Run `node eval/agent/edges/run.mjs mock` to check both native clients, then replace `mock` with `collect` for real local inference. Never point the study server at external code. It is designed for these fixtures only. The harness saves local ledgers in the ignored `.agent-local/trials` directory. Resume only at complete block boundaries. Starting over requires a separate trial directory and results.

Run `node eval/agent/edges/evidence.mjs panel`. Give only the anonymous panel to three independent reviewers. Save each private JSON mapping from review ID to one or four binary votes in `edges-votes-1.json` through `edges-votes-3.json` in the trials directory. Run the same command with `export` to write aggregate data there. Use `replay` to verify the original private run against the published evidence. Keep private ledgers, replies and voting files local.
