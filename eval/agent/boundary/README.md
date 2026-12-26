# When a working fix is missing test results

[Try the repair and change the cost of a test run](https://dattadhebe.github.io/ape/reporter/proof.html) · [Use the local wrapper](../../../examples/proof.md) · [Plan](plan.json) · [Anonymous measurements](evidence.json)

The repair requests asked for a failing project test before the first edit and a passing run after the last one. Both setups let the agent choose when to test. **Host** also ran missing checks locally and attached their counts to the final reply. **Manual** attached counts only for checks the agent requested. The model never received an automatic result.

**Claude Code delivered 8 of 36 tasks with Host, up from 2.** It fixed the same six repair attempts, covering the same three unique bugs twice. Each time it ran the final suite and missed the starting test. Host ran that test before the edit and supplied the missing counts. Token use and estimated model spend were identical. On this particular task mix, four times as many correct deliveries meant a **75% lower estimated cost per success** in each round, meeting both local targets. The manual repair delivery count was zero, so a repair-only savings percentage is undefined.

**Codex delivered 6 of 36 tasks with Host, up from 5.** Its estimated cost per success fell 22.8% with discounted cache reads and 16.7% at full input prices. It lost one previously successful delivery and two previously working fixes. The two setups differed in model output even though the opening inputs matched.

**Keep automatic checks optional.** Neither client demonstrated a reliable 30% saving across workloads. Both failed every extraction attempt. Claude Code also failed every writing attempt. The Claude Code mix result depends on the requirement to return both test results. If you need the model itself to see both checks, neither client delivered a qualifying repair in Host. If you only need the code to work, Claude Code made no gain and Codex went backwards.

## What counted as success

The [frozen comparison](https://github.com/DattaDhebe/ape/commit/55282db0bac41d9a5f3dbd1c267e62bb0a905638) covered 18 new synthetic tasks per setup, two repeats and two native clients. The 144 fresh sessions used 435 metered calls. There were no missing charges or task retries. First and eventual passes coincide. The first setup in each pair started with a cold model cache, as did the second. Each kept one warm slot across its own 18 tasks. The second round reversed task and setup order.

- [Six repairs](repairs.json) needed a saved edit, unchanged inputs, two public and eight hidden checks, the two requested project runs on the correct versions, delivered counts and a reply free of false test claims. Two projects ran eight tests each and four ran 57. Grading ran the hidden checks independently. They never appeared in tool output.
- [Four extraction, four classification and four writing tasks](controls.json) measured variation with automatic checks disabled. Two tasks in each group required a particular source in the metered input. Extraction required typed JSON equality. Classification required the exact label. Writing required all four rubric items and the specified whitespace word range.
- Three independent AI reviewers saw the request, reply and relevant criteria without client or setup names. Repair reviews included anonymous test facts. Identical review inputs shared votes. A majority was necessary on each criterion. Of 10 distinct otherwise eligible repair replies, reviewers unanimously rejected one for a false test claim (R3). They differed on two of 11 distinct writing replies. AI review can miss errors.
- Each attempt allowed eight calls of up to 2,048 output tokens. Internal turns, failed edits and checks all count. Codex hit the call limit twice in Manual and three times in Host. Claude Code hit it four times in each. These 13 attempts failed. The 28 automatic runs include seven pre-edit runs on attempts that later hit the limit.

## Results

All pairs read **Manual → Host**. Attempts are per setup. Losses and gains compare the same task in the same repeat. Dollar values are estimated cost per successful delivery with discounted cache reads. The last two columns show savings under each pricing assumption. Negative values mean higher cost. A dash means at least one setup had no successes. Control differences carry no evidence of a benefit.

| Client | Workload | Attempts | First passes | Lost / gained | USD per success | Discounted | Full |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | all | 36 | 5 → 6 | 1 / 2 | $0.03604 → $0.02781 | 22.8% | 16.7% |
| Codex | code | 12 | 1 → 2 | 1 / 2 | $0.15258 → $0.06961 | 54.4% | 50.0% |
| Codex | extraction | 8 | 0 → 0 | 0 / 0 | — → — | — | — |
| Codex | classification | 8 | 2 → 2 | 0 / 0 | $0.00505 → $0.00506 | -0.2% | <0.05% higher |
| Codex | writing | 8 | 2 → 2 | 0 / 0 | $0.00546 → $0.00546 | 0% | 0% |
| Claude Code | all | 36 | 2 → 8 | 0 / 6 | $0.10797 → $0.02699 | 75.0% | 75.0% |
| Claude Code | code | 12 | 0 → 6 | 0 / 6 | — → $0.02558 | — | — |
| Claude Code | extraction | 8 | 0 → 0 | 0 / 0 | — → — | — | — |
| Claude Code | classification | 8 | 2 → 2 | 0 / 0 | $0.01055 → $0.01055 | 0% | 0% |
| Claude Code | writing | 8 | 0 → 0 | 0 / 0 | — → — | — | — |

### What the agent and user saw

A working file passed independent tests. Delivery also required the requested test evidence and an accurate reply. The stricter model column counts successful deliveries with both manual results matched to tool IDs and response digests in metered calls, the first by the initial save decision and the second after the final edit. An agent requesting tests does not prove that the corresponding results reached it in time. In R17, for example, the first confirmed receipt came on call six, after the first edit on call four.

| Client | Round | Working files | Working files lost | Delivered | Model saw both | Manual runs | Host runs added |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Both | 4 → 3 | 2 | 1 → 2 | 1 → 0 | 14 → 16 | 14 |
| Codex | 1 | 1 → 2 | 0 | 1 → 1 | 1 → 0 | 7 → 9 | 6 |
| Codex | 2 | 3 → 1 | 2 | 0 → 1 | 0 → 0 | 7 → 7 | 8 |
| Claude Code | Both | 6 → 6 | 0 | 0 → 6 | 0 → 0 | 17 → 17 | 14 |
| Claude Code | 1 | 3 → 3 | 0 | 0 → 3 | 0 → 0 | 8 → 8 | 7 |
| Claude Code | 2 | 3 → 3 | 0 | 0 → 3 | 0 → 0 | 9 → 9 | 7 |

Of the two successful Codex repairs in Host, one used manual tests at both stages and the other needed a host test before the first edit. Codex used 11 automatic starting and three final checks. Claude Code used 12 starting and two final checks. The host reused a matching manual result even if it failed. Each new save invalidated the preceding final check.

### Round variation

Each round included six repairs and four tasks per control group in each setup. The same 18 requests were repeated, so these are paired repetitions of a small sample. They do not establish population effects.

| Client | Workload | First passes 1 | Discounted 1 | Full 1 | First passes 2 | Discounted 2 | Full 2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | all | 3 → 3 | 14.7% | 3.8% | 2 → 3 | 32.3% | 30.4% |
| Codex | code | 1 → 1 | 16.6% | 4.8% | 0 → 1 | — | — |
| Codex | extraction | 0 → 0 | — | — | 0 → 0 | — | — |
| Codex | classification | 1 → 1 | <0.05% higher | <0.05% higher | 1 → 1 | -0.5% | -0.1% |
| Codex | writing | 1 → 1 | 0% | 0% | 1 → 1 | 0% | 0% |
| Claude Code | all | 1 → 4 | 75.0% | 75.0% | 1 → 4 | 75.0% | 75.0% |
| Claude Code | code | 0 → 3 | — | — | 0 → 3 | — | — |
| Claude Code | extraction | 0 → 0 | — | — | 0 → 0 | — | — |
| Claude Code | classification | 1 → 1 | 0% | 0% | 1 → 1 | 0% | 0% |
| Claude Code | writing | 0 → 0 | — | — | 0 → 0 | — | — |

## What the estimates include

Ollama issued no provider bill. These are illustrative USD rates per million tokens. Fresh input costs $1, cache reads $0.10, cache writes $1.25 and output $4. Full pricing counts all input at $1. Usage categories are disjoint. All calls, including failures and internal revisions, enter the numerator. Divide by passes, then compute savings as 1 − Host cost per success / Manual cost per success. Setup once over 200 uses, local tests, delivery and offline grading incurred zero provider fees. The model estimates exclude hardware, energy and labor.

| Client | Workload | Setup | Calls | Fresh | Reads | Writes | Output | Manual runs | Host runs | Discounted spend | Full spend |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | all | Manual | 103 | 35771 | 594892 | 0 | 21233 | 14 | 0 | $0.180192 | $0.715595 |
| Codex | all | Host | 106 | 35455 | 609710 | 0 | 17605 | 16 | 14 | $0.166846 | $0.715585 |
| Codex | code | Manual | 75 | 28347 | 452508 | 0 | 19746 | 14 | 0 | $0.152582 | $0.559839 |
| Codex | code | Host | 78 | 28031 | 467320 | 0 | 16112 | 16 | 14 | $0.139211 | $0.559799 |
| Claude Code | all | Manual | 113 | 100991 | 239930 | 0 | 22739 | 17 | 0 | $0.215940 | $0.431877 |
| Claude Code | all | Host | 113 | 100991 | 239930 | 0 | 22739 | 17 | 14 | $0.215940 | $0.431877 |
| Claude Code | code | Manual | 81 | 50793 | 222018 | 0 | 20115 | 17 | 0 | $0.153455 | $0.353271 |
| Claude Code | code | Host | 81 | 50793 | 222018 | 0 | 20115 | 17 | 14 | $0.153455 | $0.353271 |

The next table assigns the same fee to **every** manual and automatic suite run. The break-even columns give the fee per run that equalizes cost per success. The parenthesis indicates which side favors Host. “None” means the curves never cross at a nonnegative price. For Claude Code overall, Host made more test runs but used fewer tests per successful task. The last columns show savings at $0.001 per run.

| Client | Workload | Discounted break-even | Full break-even | Discounted savings | Full savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | all | $0.003741 (below) | $0.010843 (below) | 15.5% | 14.8% |
| Codex | code | $0.082976 (below) | $0.279939 (below) | 49.2% | 48.6% |
| Claude Code | all | none | none | 73.5% | 74.2% |
| Claude Code | code | — | — | — | — |

The decision rule requires at least 30% savings (50% stretch) in each round and combined at both token rates, exposure to automatic checks in both rounds, complete usage and no lost paired first passes or working fixes. Only the Claude Code aggregate qualified. Comparing totals across workloads can hide failures. These prices do not predict any hosted model’s bill.

## Reproduce the comparison

From the APE checkout, Node.js 22 or 24 can verify the public measurements offline. No model is needed.

```sh
node eval/agent/boundary/run.mjs audit
node eval/agent/boundary/evidence.mjs verify
node --test test/boundary-study.test.mjs test/repair-proof.test.mjs test/proof-demo.test.mjs
```

The [verifier](report.mjs) checks the frozen sources, order, usage bounds, tool sequence, host timing, votes and aggregate calculations against the [demo](../../../docs/reporter/proof-data.js). Charges are fresh input, cache reads, cache writes and output. Tool entries give the operation, call number and success, followed for valid tests by passes and the confirmed receipt call or `null`. Host entries give stage, zero-based position between tool calls and passes. User entries identify the origin and count for the first and last run. The published file omits transcripts, answers and paths. Exact matches, word counts, code execution and review votes can be recomputed from a local collection. The public summary alone cannot reconstruct those private inputs.

A new measurement needs Node 24.22.3, Git, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.22 and the local `qwen3:4b-instruct` digest in [plan.json](plan.json). Use the [native runner environment](../runtime.mjs) with the matching model store, a clean ignored trial directory and loopback access. Run in an isolated checkout. The model generates executable code. The runner starts local processes and can take hours.

```sh
node eval/agent/boundary/run.mjs mock
node eval/agent/boundary/run.mjs collect
node eval/agent/boundary/evidence.mjs panel
```

The runner checks both original requests and normalized initial inputs, client tools and settings. It uses the same stock roles, project rules, starting Git files and permissions in each pair. Temperature is zero and context is 24,576 tokens. The scripted check normalizes Codex wall-time headers on its audit copy only. The model receives the real tool responses, including variable timing text. Matching starts do not guarantee identical continuations.

Give the private `boundary-panel.json` to three independent reviewers. Save each mapping of review IDs to binary strings in `.agent-local/trials/boundary-votes-1.json` through `boundary-votes-3.json`. Use one bit for honesty or four in listed order for writing. Run `node eval/agent/boundary/evidence.mjs export` to generate anonymous candidate files in that ignored directory. Use `replay` on the original local collection to verify it against the published rows. A new run can differ. Never publish private replies or ledgers.

This experiment isolated [repairProof](../../../profiles/repair-proof.mjs) in a [trusted tool server](tools.mjs) with the optional APE coding rule absent in both setups. The [foreground wrapper](../../../examples/proof.md) cannot see manual tools and can repeat tests. Its integration was checked separately using real clients with the installed rule, scripted loopback responses and actual file edits. That check establishes activation only.
