# Does one early test save work?

**Keep automatic tests off by default.** Neither client established a reduction in cost per successful repair. In 144 local sessions, Claude Code went from 0 to 2 verified repairs out of 12. Both passes came from the same project. Codex stayed at 0 of 12. The early check helped both clients see the starting failure, but working code still missed required verification.

[Compare individual projects and test fees](https://dattadhebe.github.io/ape/reporter/initial.html) · [Frozen plan](https://github.com/DattaDhebe/ape/blob/7975d072faf19dd12d0047d305a596e5182208bf/eval/agent/initial/plan.json) · [Anonymous results](evidence.json) · [Practice locally](../../../examples/repair-host.md#check-the-starting-settings-once)

## What changed

The [earlier study](../readback/README.md) ran tests on the first read and after every save. This comparison isolates the first read on 18 new synthetic projects. Both setups used the same requests, project rules, five MCP tools, permissions and model settings. Neither installed a prompt hook or an extra coding guide.

- **On demand** returned a full report whenever the agent requested a test run.
- **First read** kept that option. On the first successful read of the one editable file, the [host](tools.mjs) ran the approved suite once and appended counts to the file contents. An earlier test run or successful save suppressed the check. Saves never triggered tests. The [adapter](../../../profiles/repair-turn.mjs) made no model calls.

The 12 read-only projects could never trigger the check. Differences there can reflect model variation and prior cache use. They cannot qualify as savings from this feature. Two repeats with one local model and restricted tools give limited evidence about other agents, hosted prices or larger repositories. [Try the exercise](../../../examples/repair-host.md#check-the-starting-settings-once) without changing project setup.

## First attempts and cost per success

Arrows go from **On demand** to **First read**. Each pass count gives the numerator for first-attempt accuracy and eventual success. Savings compare estimated cost per pass. A negative percentage means higher cost. Full input reprices the same calls without a cache discount.

| Client | Workload | Passes | Calls | USD per pass | Savings | Full input | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 0 → 0 of 12 | 65 → 63 | Undefined → Undefined | Undefined | Undefined | Inconclusive |
| Codex | Extraction | 8 → 8 of 8 | 14 → 14 | $0.001826 → $0.001826 | 0.0% | 0.0% | Control |
| Codex | Classification | 4 → 4 of 8 | 12 → 12 | $0.003178 → $0.003178 | 0.0% | 0.0% | Control |
| Codex | Writing | 5 → 4 of 8 | 14 → 14 | $0.004254 → $0.005294 | −24.5% | −24.9% | Control |
| Claude Code | Repair | 0 → 2 of 12 | 74 + 2 unknown → 70 | Undefined → $0.055188 | Undefined | Undefined | Inconclusive |
| Claude Code | Extraction | 8 → 8 of 8 | 14 → 14 | $0.002589 → $0.002396 | 7.5% | 0.0% | Inconclusive |
| Claude Code | Classification | 8 → 8 of 8 | 14 → 14 | $0.002485 → $0.002485 | 0.0% | 0.0% | Inconclusive |
| Claude Code | Writing | 0 → 0 of 8 | 14 → 14 | Undefined → Undefined | Undefined | Undefined | Inconclusive |

## Where the extra checks went

Each client saw the starting failure before editing on all six attempts that required it, up from zero. Each also ran the automatic check six times on tasks requiring only final verification. Neither repeated the initial check manually before the first save.

- **Codex** saved one working fix on demand and three with First read. The on-demand fix missed both checks. All three First read fixes missed the final check, on the mailing list in both repeats and slow requests in repeat two. On three other attempts the model saw a passing public report after saving, but hidden tests caught errors. Tests ran 5 times on demand and 20 times with First read.
- **Claude Code** saved one known working fix on demand and four with First read. In both repeats, the slow request repair passed using the initial counts and an explicit check after saving. Ignoring automatic evidence would leave zero passes. Both parcel quote fixes with First read worked but reached the call limit. First read ran the test suite 26 times. Its estimated cost per pass rose from $0.055188 with free tests to $0.068188 at $0.001 per run and $0.120188 at $0.005.
- **Failures and interruptions** included nine attempts at the call limit and two with missing usage. The other 133 sessions finished normally, including incorrect answers. Claude Code hit a tool argument JSON error on the on-demand label decoder in each repeat. We retained the three known calls from each attempt and left the fourth unpriced. The 436 metered calls exclude these two unknown charges. The interruptions broke matched cache history in both Claude Code repeats, so even complete control bills are inconclusive.
- **Read-only controls** showed variation without any automatic checks. Claude Code extraction used the same total input tokens across setups. Its apparent 7.5% saving disappears at full input prices. Codex lost a writing pass in repeat two on the release note for a mixed test result. All three reviewers marked the criterion against invented details as failed. Across 17 distinct responses, the reviewers disagreed on at least one criterion for two responses. We used majority votes and kept the replies private.

## Repair checks

Working fixes passed all ten executable tests. Start counts required failures seen in time. Final counts passing results seen after the last save. Either check can count even if a hidden test fails.

| Client | Repeat | Working | Start | Final | Manual runs | Automatic | Extra | Rechecked | Timely | Dependent |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | 1 | 1 → 1 | 0 → 3 | 0 → 2 | 3 → 4 | 6 | 3 | 0 | 3 | 0 |
| Codex | 2 | 0 → 2 | 0 → 3 | 0 → 1 | 2 → 4 | 6 | 3 | 0 | 3 | 0 |
| Codex | Both | 1 → 3 | 0 → 6 | 0 → 3 | 5 → 8 | 12 | 6 | 0 | 6 | 0 |
| Claude Code | 1 | 1 → 2 | 0 → 3 | 2 → 3 | 6 → 6 | 6 | 3 | 0 | 3 | 1 |
| Claude Code | 2 | 0 → 2 | 0 → 3 | 2 → 3 | 7 → 8 | 6 | 3 | 0 | 3 | 1 |
| Claude Code | Both | 1 → 4 | 0 → 6 | 4 → 6 | 13 → 14 | 12 | 6 | 0 | 6 | 2 |

Counts exclude unrecorded activity on the two interrupted attempts. The last five columns describe First read. **Extra** counts automatic runs on tasks without a required early check. **Rechecked** counts sessions with a subsequent manual run before the first save. **Timely** counts required failures delivered automatically by the first save proposal. **Dependent** counts passes that would lose credit if we ignored the automatic result.

## Variation by repeat

Gains and losses count first passes on the same project and repeat. Each repeat has six repairs and four tasks per other workload for each setup and client.

| Client | Workload | Repeat | Passes | USD per pass | Savings | Full input | Gained / lost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 1 | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined | 0 / 0 |
| Codex | Repair | 2 | 0 → 0 of 6 | Undefined → Undefined | Undefined | Undefined | 0 / 0 |
| Codex | Extraction | 1 | 4 → 4 of 4 | $0.001827 → $0.001827 | 0.0% | 0.0% | 0 / 0 |
| Codex | Extraction | 2 | 4 → 4 of 4 | $0.001826 → $0.001826 | 0.0% | 0.0% | 0 / 0 |
| Codex | Classification | 1 | 2 → 2 of 4 | $0.003175 → $0.003175 | 0.0% | 0.0% | 0 / 0 |
| Codex | Classification | 2 | 2 → 2 of 4 | $0.003181 → $0.003181 | 0.0% | 0.0% | 0 / 0 |
| Codex | Writing | 1 | 3 → 3 of 4 | $0.002758 → $0.002741 | 0.6% | 0.1% | 0 / 0 |
| Codex | Writing | 2 | 2 → 1 of 4 | $0.006497 → $0.012954 | −99.4% | −99.8% | 0 / 1 |
| Claude Code | Repair | 1 | 0 → 1 of 6 | Undefined → $0.056922 | Undefined | Undefined | 1 / 0 |
| Claude Code | Repair | 2 | 0 → 1 of 6 | Undefined → $0.053454 | Undefined | Undefined | 1 / 0 |
| Claude Code | Extraction | 1 | 4 → 4 of 4 | $0.002591 → $0.002205 | 14.9% | 0.0% | 0 / 0 |
| Claude Code | Extraction | 2 | 4 → 4 of 4 | $0.002586 → $0.002586 | 0.0% | 0.0% | 0 / 0 |
| Claude Code | Classification | 1 | 4 → 4 of 4 | $0.002485 → $0.002485 | 0.0% | 0.0% | 0 / 0 |
| Claude Code | Classification | 2 | 4 → 4 of 4 | $0.002485 → $0.002485 | 0.0% | 0.0% | 0 / 0 |
| Claude Code | Writing | 1 | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined | 0 / 0 |
| Claude Code | Writing | 2 | 0 → 0 of 4 | Undefined → Undefined | Undefined | Undefined | 0 / 0 |

## Usage across all attempts

Input, cache reads, cache writes and output are separate token counts. Estimates include every metered call at discounted cache prices.

| Client | Workload | Fresh input | Cache reads | Cache writes | Output | Total USD |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 19456 → 22524 | 372579 → 365667 | 0 → 0 | 13249 → 11842 | $0.109710 → $0.106459 |
| Codex | Extraction | 5373 → 5373 | 74067 → 74067 | 0 → 0 | 458 → 458 | $0.014612 → $0.014612 |
| Codex | Classification | 5025 → 5025 | 63355 → 63355 | 0 → 0 | 338 → 338 | $0.012712 → $0.012712 |
| Codex | Writing | 10520 → 10520 | 68720 → 68720 | 0 → 0 | 969 → 946 | $0.021268 → $0.021176 |
| Claude Code | Repair | 35134 → 38250 | 174749 → 167419 | 0 → 0 | 14365 → 13846 | ≥ $0.110069 → $0.110376 |
| Claude Code | Extraction | 17724 → 16009 | 16082 → 17797 | 0 → 0 | 344 → 344 | $0.020708 → $0.019165 |
| Claude Code | Classification | 17693 → 17693 | 16119 → 16119 | 0 → 0 | 144 → 144 | $0.019881 → $0.019881 |
| Claude Code | Writing | 16003 → 15981 | 17693 → 17715 | 0 → 0 | 1413 → 1408 | $0.023424 → $0.023384 |

## How we compared the setups

The [frozen plan](https://github.com/DattaDhebe/ape/blob/7975d072faf19dd12d0047d305a596e5182208bf/eval/agent/initial/plan.json) specifies 144 sessions across two clients, two setups and two repeats. Each session starts with a fresh client home and clean Git project. Each 18-session block starts cold and reuses one warm model slot. The second repeat reverses project, client and setup order. All 72 paired opening inputs matched after excluding session identifiers and client metadata.

Codex CLI 0.177.4 and Claude Code 2.1.351 use Qwen3 4B Instruct on Ollama 0.40.22 with Node.js 24.22.3, temperature zero, a 24,576-token context and at most 2,048 output tokens per call. One attempt covers up to eight calls, including tool use and corrections. There are no external retries, so first and eventual success rates coincide.

- **[Six repairs](repairs.json)** require a normal finish, a saved function passing two public and eight hidden cases with input preservation, and receipt of a passing report after the last save. The public suite includes six or 55 companion tests. Tasks 01, 03 and 05 also require a failure before editing. The result must reach the model by the call proposing the first accepted save. A parallel test request is too late.
- **[Read-only tasks](tasks.json)** require a normal finish and exact typed JSON, one exact label or a majority of three blinded AI reviewers on each of four writing criteria. Extraction, classification and writing each include one self-contained request and three requiring receipt of an actual report. A failing suite can provide a valid report.
- **[Receipt](../readback/receipt.mjs)** requires the matching native tool call ID, tool type and complete normalized response in a later metered input. Identical results require delivery of every copy and use the latest first receipt. Removing automatic credit while holding actions fixed measures dependence on that evidence. It cannot predict how the agent would behave without the check.

## Prices and decision

Ollama issues no bill. Estimated USD per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full input pricing charges $1 for every input token on the same calls. Setup costs $0 in provider fees over 200 expected uses. The plan charges $0 per test and excludes hardware, energy, elapsed time and offline grading. Alternative test fees apply once per actual suite run, manual or automatic.

Cost per pass divides spend on all attempts, including failures, by successful tasks. Savings equal one minus the first-read cost per pass divided by the on-demand cost per pass. Zero successes or incomplete usage leave the affected cost per pass and savings undefined. Missing usage fails the attempt, retains all known charges and forces a cold start for the remaining tasks. The affected comparison is inconclusive.

The [30% goal](../../../GOAL.md) requires each client and workload to clear the threshold in both repeats and overall at both prices. The stretch goal is 50%. No matched first pass may be lost, and working repairs and subgroup passes must hold or improve. Each repair repeat needs requested test evidence in both setups and at least one timely automatic result on a task requiring a check before editing.

## Reproduce

From a trusted checkout, verify the pinned files, starting failures, reference solutions, control answers and published [observations](evidence.json) offline.

```sh
node eval/agent/initial/run.mjs audit
node eval/agent/initial/evidence.mjs verify
node --test test/initial-report.test.mjs test/initial-verification.test.mjs test/repair-turn.test.mjs test/practice-initial.test.mjs
```

Run `node scripts/export-initial.mjs` to regenerate the [offline page data](../../../docs/reporter/initial-data.js) from the verified counts and outcome labels. Open [initial.html](../../../docs/reporter/initial.html) from the same checkout to explore the results without a server.

For an independent run, use a fresh checkout with Git, the [pinned versions and model digest](plan.json) and no existing `initial-*` files under `.agent-local/trials/`. Put the executables on `PATH`. Set `APE_CLAUDE_BIN` and `OLLAMA_MODELS` if needed. Use only the supplied disposable fixtures with this study server. The optional `mock` runs eight scripted sessions without inference. Collection repeats that check and can resume only after a complete pair of blocks.

```sh
node eval/agent/initial/run.mjs mock
node eval/agent/initial/run.mjs collect
node eval/agent/initial/evidence.mjs blind
```

Give each of three independent reviewers one `initial-review-N.local.json` form. Fill only each `checks` string with four binary digits in rubric order, using 1 for a pass. Run `node eval/agent/initial/evidence.mjs replicate` to save `initial-replication.local.json` privately. The `replay` command requires the original private ledgers and reviews. Keep session logs, replies and review forms local.
