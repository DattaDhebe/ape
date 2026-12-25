# Do smaller project guides reduce cost per successful task?

**Keep folder guides opt-in.** In 144 matched sessions Claude Code completed 4 of 36 tasks with each setup. Its estimated cost per success fell **15.3%** at discounted cache prices and **14.8%** at full input prices. Codex completed 2 of 36 in both setups. A missing charge prevents an overall Codex estimate. Neither client established the [30% goal](../../../GOAL.md).

[Explore both clients, repeats and prices](https://dattadhebe.github.io/ape/scope/study.html) · [Inspect the frozen requests](../scoped/requests.json) · [Check the observations](evidence.json) · [Try the guide layout](https://dattadhebe.github.io/ape/scope/)

## First attempts and cost per success

Arrows go from the original handbook to `ape scope`. Both arms passed exactly the same tasks in each repeat. There were zero gained and zero lost first passes. Each client got the parcel queue right twice. Claude Code also got the purchase record right twice. The repeated successes cover only two distinct requests across the whole panel.

USD per pass uses discounted cache reads. The full input column reprices those same calls at the fresh input rate. Negative savings mean higher cost. An undefined price means the arm had zero successes or lacked a charge.

| Client | Workload | Passes | Provider calls | USD per pass | Savings | Full input |
| --- | --- | --- | --- | --- | ---: | ---: |
| Codex | Repair | 0 → 0 of 12 | 64 + 1 unknown → 66 | Undefined → Undefined | Undefined | Undefined |
| Codex | Extraction | 0 → 0 of 8 | 8 → 8 | Undefined → Undefined | Undefined | Undefined |
| Codex | Classification | 2 → 2 of 8 | 8 → 8 | $0.008313 → $0.004782 | 42.5% | 16.7% |
| Codex | Writing | 0 → 0 of 8 | 8 → 8 | Undefined → Undefined | Undefined | Undefined |
| Codex | Combined | 2 → 2 of 36 | 88 + 1 unknown → 90 | Undefined → $0.081702 | Undefined | Undefined |
| Claude Code | Repair | 0 → 0 of 12 | 73 → 74 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | Extraction | 2 → 2 of 8 | 8 → 14 | $0.016541 → $0.016287 | 1.5% | -49.5% |
| Claude Code | Classification | 2 → 2 of 8 | 8 → 8 | $0.015463 → $0.011081 | 28.3% | 28.2% |
| Claude Code | Writing | 0 → 0 of 8 | 8 → 8 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | Combined | 4 → 4 of 36 | 97 → 104 | $0.062182 → $0.052688 | 15.3% | 14.8% |

**No workload qualified.** Codex classification showed 42.5% lower estimated cost per pass with discounted cache reads. This dropped to 16.7% at full price. An interrupted repair also broke the matched cache history in the second repeat. Claude Code classification came closest with a complete bill, at 28.3% and 28.2%. Both clients classified only two of eight requests correctly.

### Where the gains went

- **Repairs.** None of 48 attempts fulfilled the whole request. Claude Code produced four working functions with the original handbook and three with scoped guides. One original invoice repair passed the official tests and added all requested cases, then hit the call limit before delivering. Codex produced no verified working functions in the 23 repairs with final records. The remaining attempt had an incomplete provider response. Counting only correct source code would hide missing or incorrect regression tests.
- **Extra reads.** Claude Code used 14 calls for scoped extraction, up from eight with the original guide. All four recorded reads of package guides occurred on the pickup details request with scoped Claude Code, two per repeat. Neither attempt passed. Estimated cost per success was 1.5% lower at discounted rates and **49.5% higher** at full price.
- **Writing.** Thirty of 32 responses missed the word range. The other two were the same response to the replacement email, which missed the delivery criterion. Three reviewers agreed on all four criteria for each of the 18 distinct responses. The word count was also checked independently in code.
- **Missing usage.** The provider returned malformed tool arguments during the original Codex room-booking repair in repeat two. We kept three metered calls and one unknown charge, counted the attempt as failed and restarted only the remaining tasks with an empty cache. Comparisons involving that repeat are inconclusive. Claude Code hit the eight-call limit on two repairs per arm. The other 139 sessions completed normally, including incorrect answers.

### Exploratory format check

After seeing Markdown fences in the first baseline block, we separately replayed the existing [single-fence filter](../../../profiles/json-object.mjs) on all 32 delivered extraction answers. Removing only the surrounding fence exposed the exact required values in four original Codex replies and three original Claude Code replies. The filter changed zero scoped replies. No trial scores or prices changed. This diagnosis assumes the caller knows an object is required. It cannot establish automatic task detection or a saving during a live run.

[Anonymous format checks](fences.json) can be summarized with `node eval/agent/folders/diagnose.mjs verify`. The original private collection can also run `node eval/agent/folders/diagnose.mjs replay`.

## Usage across all attempts

All 379 metered calls contribute to the totals. The original Codex amounts are lower bounds because of the one unknown call. Full-price and discounted cost estimates are available in the [interactive report](https://dattadhebe.github.io/ape/scope/study.html).

| Client | Setup | Calls | Fresh input | Cache reads | Cache writes | Output | Known USD at discounted rates |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Original | 88 + 1 unknown | 74,703 | 569,670 | 0 | 17,042 | At least $0.1998380 |
| Codex | Scoped | 90 | 44,590 | 519,790 | 0 | 16,709 | $0.1634050 |
| Claude Code | Original | 97 | 144,158 | 253,945 | 0 | 19,794 | $0.2487285 |
| Claude Code | Scoped | 104 | 108,963 | 217,568 | 0 | 20,008 | $0.2107518 |

## Variation by repeat

| Client | Repeat | Workload | Passes | USD per pass | Savings | Full input |
| --- | ---: | --- | --- | --- | ---: | ---: |
| Claude Code | 1 | Repair | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | 1 | Extraction | 1 → 1 of 4 | $0.016757 → $0.016121 | 3.8% | -46.4% |
| Claude Code | 1 | Classification | 1 → 1 of 4 | $0.015458 → $0.011078 | 28.3% | 28.2% |
| Claude Code | 1 | Writing | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | 1 | Combined | 2 → 2 of 18 | $0.060996 → $0.053053 | 13.0% | 7.9% |
| Claude Code | 2 | Repair | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | 2 | Extraction | 1 → 1 of 4 | $0.016326 → $0.016453 | -0.8% | -52.6% |
| Claude Code | 2 | Classification | 1 → 1 of 4 | $0.015468 → $0.011084 | 28.3% | 28.2% |
| Claude Code | 2 | Writing | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Claude Code | 2 | Combined | 2 → 2 of 18 | $0.063369 → $0.052322 | 17.4% | 21.2% |
| Codex | 1 | Repair | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined |
| Codex | 1 | Extraction | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Codex | 1 | Classification | 1 → 1 of 4 | $0.007985 → $0.004782 | 40.1% | 15.7% |
| Codex | 1 | Writing | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Codex | 1 | Combined | 1 → 1 of 18 | $0.097433 → $0.080214 | 17.7% | 13.4% |
| Codex | 2 | Repair | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined |
| Codex | 2 | Extraction | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Codex | 2 | Classification | 1 → 1 of 4 | $0.008641 → $0.004782 | 44.7% | 17.7% |
| Codex | 2 | Writing | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined |
| Codex | 2 | Combined | 1 → 1 of 18 | Undefined → $0.083191 | Undefined | Undefined |

## Reproduce

From the repository root, run these offline commands with Node.js 22 or 24.

```sh
node eval/agent/folders/run.mjs audit
node eval/agent/folders/evidence.mjs verify
node --test "test/folders-*.test.mjs"
```

The audit checks the [frozen inputs](plan.json) and runs the six starting failures, reference fixes and sample tests. Verification recomputes the tables from [public observations](evidence.json). It checks the trial matrix, token accounting, public grading fields and votes. It cannot rerun generated code or regrade private answers. A fresh collection can do that.

### Fresh local run

Use a disposable checkout, Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.22 with the local `qwen3:4b-instruct` digest in the plan. Use the native executables on PATH. If necessary set `APE_CLAUDE_BIN` to the absolute path of Claude Code. Use a local model directory containing the matching model. No API key is needed. This is a lengthy GPU or CPU workload.

```sh
node eval/agent/folders/run.mjs mock
node eval/agent/folders/run.mjs collect
node eval/agent/folders/evidence.mjs blind
```

The mock first tests a separate increment function. Each client must receive the same tools and matching opening messages, save new tests, see them fail, repair the module and receive a passing report. A guide edit must fail. Collection repeats this preflight and stores append-only trial files in the ignored `.agent-local/trials/` directory. Never publish these files. Collection can resume after a complete matched pair of blocks. An interrupted attempt stays in the count. Never replace it by rerunning the task.

Give each of three independent reviewers only one of `folders-review-1.local.json`, `folders-review-2.local.json` and `folders-review-3.local.json` in the same ignored directory. Keep client, setup, costs and other votes hidden. Reviewers change only `checks`, entering four bits in rubric order with 1 for pass and 0 for fail. Each distinct response to a task receives one set of votes across all repeats.

```sh
node eval/agent/folders/evidence.mjs replicate
```

This writes a private replication record. `replay` checks the original collector's private files against the published observations. `record` is for a new study before a public file exists. It refuses to overwrite evidence. `node scripts/export-folders.mjs` regenerates the [offline comparison](../../../docs/scope/study.html) from verified public counters.

## How the comparison works

The [18 requests](../scoped/requests.json) were independently written for the [opening study](../scoped/README.md) and kept unchanged for this trial. No model answer from these tasks was used to select or tune the guide. We [committed the scoring rules before inference](https://github.com/DattaDhebe/ape/tree/a17ee3f1fa0e691a2c050a299baafca359ddbfff/eval/agent/folders).

- **Original** starts with the same full [five-package handbook](../scoped/handbook.md) in both native guides. Both arms prepend the same [project conventions](layout.mjs) for JavaScript modules and test data.
- **Scoped** runs the released `ape scope --agent both --yes` and verifies the installation. Each reference moves to its package. The root retains shared rules, five lookup paths and one APE coding rule. The request never changes.
- **Matched sessions** use a fresh client home, the same clean project, tools, model, reasoning settings, temperature zero and a 24,576-token context. We require matching opening inputs after verifying guide content and masking guide blocks, child wrappers, session identifiers and the initial commit hash on an audit copy. All guide text delivered to the model counts. Both clients use the existing local provider adapter and a fixed environment date. The Codex adapter maps trusted developer content into Ollama's system field. Only the five project tools reach the model.
- **Reuse** starts each 18-task block with a private cold server and one warm slot for the rest of the block. Each client runs both arms twice. The second repeat reverses the task order and which arm runs first. An interrupted provider stream ends its cache segment. We count that session as a failure, preserve known charges and treat affected comparisons as inconclusive. No retries outside a session.
- **Timing** allows up to eight provider calls per session, each with up to 2,048 generated tokens. A completed session is one first attempt, including searches, reads, edits, checks and repairs. Sessions that fail delivery or reach the limit also count as first attempts. First and eventual accuracy are equal here.

### Grading

The [read-only requests](answers.json) require exact typed JSON, one exact label or a short piece of writing. Three blinded AI reviewers vote on four criteria for each distinct delivered writing answer. Each criterion needs at least two positive votes. The grader separately enforces the inclusive word range. No human quality review is implied.

For [repairs](repairs.json) the agent can save only the requested function and `tests.json`. The shared conventions specify an array of `args` and `expected` values. Public checks run two existing cases plus the submitted tests. The same five tools let the agent list files, search, read any guide or file, save and check. Search or file reads can load sibling references on demand.

A **working function** passes the two public cases and eight hidden cases, preserving inputs and parcel identity when required. A **complete repair** also needs normal delivery, both files saved, correct tests against the reference, coverage of all four or five requested scenarios and passing results on the submitted implementation. The requests ask for tests. The independent grader runs them even if the agent never invokes the check tool. It cannot give full credit for a prose answer or a working fix alone.

The [isolated grader](grade.mjs) accepts a named function with the original arity up to 16 KiB and up to 32 JSON cases in 32 KiB. The shipping boundary immediately below 5,000 cents is 4,999. Reordering credit uses exact packing for up to 16 ordinary parcels and requires a constructive greedy improvement beyond that. These strict checks can miss valid alternatives. They apply only to the synthetic fixtures. Treat the worker's Node permissions and timeouts as accident protection. Do not use it to run hostile submissions.

### Accounting and limits

Each attempt contributes every metered provider call exactly once. Charges use separate fresh input, cache read, cache write and output counts. The rates per million are $1, $0.10, $1.25 and $4 respectively. Full input pricing values both types of cache tokens at $1. The optimizer, setup and tools add no provider fees. Setup is counted once over 200 uses. Hardware, electricity and independent evaluation are excluded. Ollama issues no provider bill. The prices are illustrative estimates.

Cost per success divides total spend across all attempts by correct completions. Savings equal one minus the scoped cost per success divided by the original. No successes or incomplete usage leaves the affected cost per success undefined. A positive decision here requires at least 30% savings at both prices in both repeats and pooled, without a lost matched first pass. The stretch threshold is 50%. A pooled result alone cannot compensate for a failing workload.

The two repeats share tasks. They provide a check on order and variability with one local model. Four requests per read-only workload and six repairs cannot establish typical performance for a hosted model, a different guide or an unrestricted agent. The opening study used different native tools and a reference tokenizer. Its percentages cannot be applied directly to completed tasks.
