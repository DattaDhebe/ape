# Does a conditional summary help?

[**▶ Compare 512 local replies**](https://dattadhebe.github.io/ape/scope/contract.html?play=1) · [Results by round and language](results.md) · [CSV](../../../docs/scope/contract.csv) · [Measurements and anonymous ballots](evidence.json)

**Only Codex repairs met the target.** The conditional rule doubled correct deliveries from 4/16 to 8/16 against each unchanged project. Estimated cost per correct repair fell 49.11% at discounted reads and 49.14% at full price. Across individual rounds the reduction was 47.63–49.58% with discounted reads. Total repair tokens rose from 88,728 to 90,200. All four new passes came from the same Japanese task. English and French repairs failed in all four rounds.

Current APE also produced eight working Codex functions. Three came in Markdown blocks and failed the plain output requirement. The conditional instruction delivered all eight in the required format. It also lost two correct writing replies versus current APE. Claude Code lost six previously correct replies versus current APE. **Keep the existing guide in both clients.**

| Client | Setup | Pass | Tokens | Est. spend | Per pass | Full per pass | Passes by round |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | Original | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 | 6 · 6 · 6 · 6 |
| Codex | Repeat | 24/64 | 350,124 | $0.0712500 | $0.0029687 | $0.0148645 | 6 · 6 · 6 · 6 |
| Codex | Current APE | 32/64 | 355,495 | $0.0720700 | $0.0022522 | $0.0113157 | 8 · 8 · 8 · 8 |
| Codex | Conditional | 33/64 | 355,895 | $0.0721940 | $0.0021877 | $0.0109864 | 8 · 8 · 9 · 8 |
| Claude Code | Original | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 | 8 · 8 · 8 · 8 |
| Claude Code | Repeat | 32/64 | 106,792 | $0.1100854 | $0.0034402 | $0.0034760 | 8 · 8 · 8 · 8 |
| Claude Code | Current APE | 32/64 | 112,276 | $0.1158934 | $0.0036217 | $0.0036575 | 8 · 8 · 8 · 8 |
| Claude Code | Conditional | 26/64 | 112,534 | $0.1157734 | $0.0044528 | $0.0044969 | 6 · 7 · 6 · 7 |

Each round has 16 requests. Prices are estimated USD, with reads at 10% of the fresh input price or at full price. Compare the conditional guide with the original project across all tasks. Codex cost per success fell 26.31% and Claude Code rose 29.44% with discounted reads. The two unchanged projects had identical paired outcomes and aggregate usage. All 512 calls had final counters and matched inputs under the checks below.

## What changed?

The [tasks and grading plan](https://github.com/DattaDhebe/ape/commit/d44874d9fb098504ced23fc62e0b6e591a16cbda) and [measurement code](https://github.com/DattaDhebe/ape/commit/64c001d5f41235c3f6337e29a5888d0f639002a6) were committed before collecting replies. Three independent authors supplied 16 new synthetic questions. The guide was chosen separately. None of the questions was used to tune it.

| Setup | Instructions after the existing project rule |
| --- | --- |
| Original | No addition |
| Repeat | Same project and guide as Original |
| Current APE | The [ordinary coding guide](../../../profiles/coding.md) ending in “Briefly report changes, verification and gaps.” |
| Conditional | Same guide ending in “Follow the requested output format. Otherwise briefly report changes, verification and gaps.” |

The agent receives the user’s unchanged request. Both installations use APE’s setup, check and undo commands in a temporary Git project. Each session uses a fresh client home at the same path. The harness checks the existing rule, both guide files and the setup receipt. It compares the provider packets after removing the added guide in a separate comparison copy. The duplicate baseline must also match before removal. Only session identifiers, client metadata, message IDs and cache keys are excluded from the input comparison.

## Scope and scoring

- Both native CLIs used the same local Qwen3 4B Instruct build. These results say nothing about hosted OpenAI or Anthropic models. The [plan](plan.json) pins CLI and server versions, model digest, roles, tool descriptions and schedule.
- Requests contain all necessary information. This is a single reply with tools disabled. Repairs involve returning a function to a test harness. No repository edits, multi-turn work or tool retries were measured.
- Every client saw four tasks in each of English, Spanish, French and Japanese. Each setup repeated the 16 requests in four orders. Repetitions show variability on the same questions. They do not represent hundreds of independent tasks.
- Each of the 32 blocks started with a cold local server. Its 16 sessions shared one cache slot. The local adapter maps the Codex developer prefix into instructions, fixes native environment dates, sets temperature to zero and limits output to 768 tokens in a 12,288-token context. Client roles and reasoning settings stay fixed within each comparison.
- A [repair](repairs.json) must be a plain JavaScript function named `solve(input)` passing ten executable checks, including input preservation. A working fenced function fails the format requirement. The broken version must fail and the reference must pass before the study runs.
- [Extraction and classification](exact.json) require exactly the specified answer after trimming outer whitespace. Extra wrappers fail. [Writing](writing.json) uses four binary criteria per question. Each criterion requires two of three independent AI votes. Reviewers see only an anonymous ID, request, rubric and reply. Repeated identical writing replies for the same question share the same votes.
- A limit, failed delivery or missing charge counts as a failed first attempt. No retries or answer repair. All delivered answers are graded as returned. The first and eventual success counts therefore coincide.

## Accounting and decision

Use disjoint provider usage counters once, including failed calls. Estimated USD per million tokens use $1 for fresh input, $0.10 or $1 for cache reads, $1.25 for writes and $4 for output. The guide is charged whenever included. Local setup once over 200 uses, local checking and undo have no provider fee. There are no separate optimizer calls or tool charges. Estimates exclude hardware, energy, elapsed time, practice and external grading. No hosted bills were measured.

Cost per success divides all spend by the number of correct deliveries. It is undefined for zero passes and unknown with missing usage. Savings equal one minus the ratio of candidate to baseline cost per success. Each client and workload must retain every matched pass and save at least 30% against both originals at both prices in each round and pooled. The stretch target is 50%. The candidate must also retain all current APE passes and avoid a pooled cost increase against current APE at either price. A general change requires all eight comparisons to qualify.

## Reproduce the public report

From the root of a checkout with Node 22 or 24, run

```sh
node eval/agent/reply-contract/run.mjs --verify
node eval/agent/reply-contract/review.mjs --check
node eval/agent/reply-contract/report.mjs --check
node --test test/contract-score.test.mjs test/contract-summary.test.mjs test/reply-contract-panel.test.mjs test/reply-contract-review.test.mjs test/reply-contract-results.test.mjs
```

The public rows reproduce every aggregate, pairing decision, ballot majority and CSV entry. They exclude raw replies, session data, paths and prompt digests. The public files cannot independently regrade the private text.

## Collect a new local run

Use an isolated Windows checkout with Git, Node 24.22.3, Codex CLI 0.177.4 and Ollama 0.40.26 on PATH. Set `APE_CLAUDE_BIN` to the Claude Code 2.1.351 executable and `OLLAMA_MODELS` to a local store containing the pinned `qwen3:4b-instruct` model. Use the [pre-collection commit](https://github.com/DattaDhebe/ape/commit/64c001d5f41235c3f6337e29a5888d0f639002a6) for new trials so no existing public evidence is overwritten. Use only synthetic inputs in an isolated test environment.

```sh
node eval/agent/reply-contract/run.mjs --probe
node eval/agent/reply-contract/run.mjs --collect
node eval/agent/reply-contract/review.mjs --blind
```

The probe rejects inference. Collection runs all 512 sessions and refuses to replace started attempts. Keep the ignored `.agent-local/trials/reply-contract/` directory private. Three reviewers independently score the items in `review.json` against the four listed criteria, in order. Store one object per reviewer in `votes-1.json`, `votes-2.json` and `votes-3.json`. Map each anonymous ID to four bits such as `"1011"`, with 1 for met and 0 for missed.

Run `node eval/agent/reply-contract/review.mjs --grade` to write a new public-format evidence file. Use [report.mjs](report.mjs) and its [summary module](../../../docs/scope/contract-summary.mjs) from this revision in the isolated checkout with `--write` to generate new tables. Never publish the private review packet or logs.
