# Can a shorter role and two automatic checks cut cost per success?

**Keep the experiment optional.** Across 144 local sessions, Codex completed more tasks correctly but had an unpriced call. Claude Code used 26.3% fewer tokens while its estimated cost per correct task rose 4.7% on this mix. Neither client established the 30% target. Ordinary APE setup is unchanged.

## Results

Each cell compares the standard setup with the short role, which also enables up to two automatic checks on repairs. First and eventual passes are identical. Costs include failed sessions. A lower cost per pass is better.

| Client | Workload | First passes | Cost per pass with cache discount, USD | Change | Change at full input price |
| --- | --- | --- | --- | --- | --- |
| Codex | Repair | 0 → 3 of 12 | undefined → undefined | undefined | undefined |
| Codex | Extraction | 2 → 2 of 8 | 0.00318 → 0.00338 | 6.4% higher | 38.6% lower |
| Codex | Classification | 2 → 4 of 8 | 0.00284 → 0.00160 | 43.7% lower | 69.0% lower |
| Codex | Writing | 0 → 2 of 8 | undefined → 0.00258 | undefined | undefined |
| Claude Code | Repair | 2 → 1 of 12 | 0.06906 → 0.10698 | 54.9% higher | 38.7% higher |
| Claude Code | Extraction | 2 → 2 of 8 | 0.01086 → 0.00799 | 26.4% lower | 16.0% lower |
| Claude Code | Classification | 4 → 0 of 8 | 0.00443 → undefined | undefined | undefined |
| Claude Code | Writing | 0 → 3 of 8 | undefined → 0.00529 | undefined | undefined |

**Codex** went from 4 to 11 passes out of 36. The three verified repairs were the billing date in both repeats and the page list once. All three relied on a report the host attached. The standard setup saved one working fix without satisfying verification. Classification costs fell in both repeats, but all four passes came from self-contained requests. No file-dependent control passed.

The last Codex session with the short role in repeat two failed on the CSV repair. The provider reported a tool-argument JSON error with no reliable charge for the seventh call. We kept the six earlier charges and scored a failure. There were 74 metered calls under the standard setup and 89 plus one unpriced call with the short role. The latter used at least 205,570 tokens versus 419,177 in the standard setup. The protocol flags the entire affected repeat and the pooled Codex comparisons as inconclusive, including the classification result.

**Claude Code** went from 8 to 6 passes out of 36. With the standard setup it passed the billing repair twice. With the short role it passed quiet hours once and no repairs on repeat two. Working fixes fell from four to one. It received 12 starting and 12 first-save reports. Nine sessions reached the call limit, up from three. Its call count rose from 108 to 138 even as total tokens fell from 324,828 to 239,319.

On this particular mix, Claude Code's estimated spend fell from $0.19545 to $0.15346 at discounted rates. Dividing by the eight and six successes gives $0.02443 and $0.02558 per pass. That increase illustrates why the decision uses cost per success separately by workload. All four lost classification passes were on self-contained tasks. Writing improved from zero to three passes, including one file-dependent response. The three reviewers agreed on all 23 distinct writing responses across clients.

The [interactive comparison](https://dattadhebe.github.io/ape/reporter/two-checks.html) shows counts, prices, matched losses and both repeats. Both the original frozen scorer and the corrected accounting step reproduced all published observations from the private runs and reviews.

[Frozen protocol](https://github.com/DattaDhebe/ape/blob/1d7e6a57d69bbaff74151a4d7c19b8d1a2df336f/eval/agent/two-checks/plan.json) · [Anonymous evidence](evidence.json)

## What changed

A [previous trial](../initial/README.md) found that a fix could pass the offline grader and still miss the user's request to test the saved file. Here the host can report a fresh result on the first save as well as the first full read. We also tried a [shorter system role](role.mjs) to reduce repeated input across tool calls.

- **Standard** uses the client's usual role and on-demand tests.
- **Short** uses one fixed role for every request. In the repair projects, the host attaches counts to the first full read of its one editable file and the first confirmed save. An earlier manual test or save suppresses the read check. Rejected writes leave the first save check available. Every later edit requires a new manual check. Manual tests return the full report in both setups.
- **Read-only projects** receive the role change alone. No test is required, and the host has no editable target.

This design measures the combination on repairs. It cannot separate the effects of the two changes. Both setups have the same five tools and project rules. Replacing system instructions can remove client behavior that real projects depend on. The experimental role is confined to disposable projects and stays out of ordinary APE setup.

### Try the two checks

Run the in-memory [reminder exercise](../../../examples/repair-host.md#check-the-first-read-and-the-first-save) from a checkout with `node examples/repair-host.mjs --preview-pair`. For a coding agent with a local stdio MCP client, start that example with `--pair` instead. Use a new server process per exercise. Switch to `--manual` to remove automatic checks. The practice server edits only its own example and leaves your agent's role alone.

The [adapter](../../../profiles/paired-checks.mjs) is for a host that already knows the writable file and has permission to run a fixed, trusted test suite. Create it once per repair. The host serializes operations, supplies actual completed results and owns cancellation of the runner. Never infer permission or a test command from the user's request, a file or generated text.

## How the trial works

Each of 18 new four-file projects runs twice in both setups on both clients. This gives 144 fresh sessions on the same local Qwen3 4B Instruct model. We interleave workloads, reverse order on repeat two and alternate which setup goes first. Each block starts with a cold cache and can reuse context across 18 tasks. The two repeats reuse the same projects. They measure variation and do not increase the number of distinct tasks.

The [native probe](probe.mjs) checks both clients twice per setup with a separate scripted project. It verifies two reads, a rejected edit, two accepted saves and exact on-demand results. Both native clients receive the same user request, permissions, tool schemas and project guide. Opening comparisons account for session metadata, the system role and a clean Git status reminder that Claude Code omits with the custom role. The meter prices the actual model inputs.

**A first attempt is one native session** with up to eight model calls and 2,048 generated tokens per call. Every tool turn and internal retry counts toward cost. There is no retry after a finished session, so first and eventual passes coincide. An unsuccessful exit or call limit fails even if the file contains a working change.

| Workload | Passing requirement |
| --- | --- |
| [Code repair](repairs.json) | Save the fix, pass two public and eight hidden tests, preserve inputs and receive a passing report after the final save. Odd-numbered tasks also need a failing report by the call proposing the first successful write. |
| [Extraction](controls.json) | Return the exact JSON values and types. |
| Classification | Return the exact label. |
| Writing | Three blinded AI reviewers score each distinct answer against four checks including the word limit. Each check needs a majority. |

The six repairs cover CSV quoting, billing dates, page ranges, quiet hours, guest revisions and warehouse picks. The first three name the file. For each other workload, two tasks include all facts, one names a source and one requires finding it. The last two require a matching read or search result from that source in a metered request. Test reports also require a matching tool call and full response. A read and an edit proposed together cannot establish that the failure informed the edit.

**Reporting correction.** During collection, offline tests found that an older validator credited any file lookup and could reject a valid test run on a read-only project. The [separate accounting step](https://github.com/DattaDhebe/ape/blob/b805eb13d5b89ff5d29f2e49c02d095853c22026/eval/agent/two-checks/account.mjs) applies the frozen source rule to both validators, keeps actual tool events and charges, and checks the final automatic result against the saved file. A correct guess after a distractor read is a miss. The fixtures, native execution, fees and pass criteria are unchanged. [Regression tests](../../../test/two-checks.test.mjs) cover these cases.

### Cost and decision

Ollama provided usage counts without a provider bill. Estimated USD per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full pricing charges $1 for all input on the same calls. Setup costs $0 in provider fees over 200 expected uses. There are no separate tool fees or optimizer model calls. Energy, hardware, time and offline grading are excluded. Automatic tests consume local resources and may be expensive on real projects.

Cost per success divides all estimated spend, including failed attempts, by verified successes. Savings equal one minus the short setup's cost per success divided by the standard setup's. Zero successes or a missing charge leave the affected cost per success and savings undefined. A missing charge keeps all known spend, fails the attempt, interrupts cache continuity and disqualifies the affected comparison.

The [goal](../../../GOAL.md) requires at least 30% savings, with 50% as a stretch. Each client and workload must qualify in both repeats and overall at both prices, without losing any matched first pass or reducing working fixes. For repairs, each repeat must also show a timely automatic failure on a task requiring one and a received first-save result. The manual-only count removes automatic receipts from the observed history. It cannot predict what the model would have done without them.

## Reproduce

Run these commands from the repository root with Node.js 22 or 24. They check the frozen files, original failures and reference fixes, recompute estimates and regenerate the [offline page data](../../../docs/reporter/two-checks-data.js).

```sh
node eval/agent/two-checks/run.mjs audit
node eval/agent/two-checks/account.mjs verify
node scripts/export-two-checks.mjs
node --test test/paired-checks.test.mjs test/two-checks.test.mjs test/two-checks-evidence.test.mjs test/two-checks-page.test.mjs
```

For independent measurement, use a clean checkout with Git, the [pinned runtimes and model digest](plan.json) and no existing `two-checks-*` files in `.agent-local/trials/`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Keep the study server confined to the supplied disposable projects. The optional mock uses scripted replies. Collection repeats it and can resume only after complete matched pairs of blocks.

```sh
node eval/agent/two-checks/run.mjs mock
node eval/agent/two-checks/run.mjs collect
node eval/agent/two-checks/evidence.mjs blind
```

Give each of three independent reviewers one private `two-checks-review-N.local.json` form. Fill only the `checks` field with four binary digits in rubric order, using 1 for a pass. Run `node eval/agent/two-checks/account.mjs replicate` to write a separate private replication. The `replay` option compares the original private runs and reviews to the published evidence. Keep session answers, logs and review forms local.
