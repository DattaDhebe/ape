# Can a shorter agent role lower the cost of a correct result?

[Interactive comparison](https://dattadhebe.github.io/ape/reporter/workbench-role.html) · [Results by workload and language](results.md) · [All 288 attempts](../../../docs/reporter/workbench-role.csv) · [Reproduce the calculations](#reproduce-the-published-calculations)

**Keep the usual client instructions.** The shorter role helped with extraction in both clients. The gains masked lost repairs and writing tasks, and every setup failed classification. Neither candidate met the [full acceptance criteria](../../../GOAL.md).

## Results against stock

Each row compares 48 matched attempts per setup with the same client and local model. The prices below are estimates using discounted cache reads. Losses and gains refer to the same task in the same round.

| Client | Candidate | First and final passes | Lost / gained | Total tokens | USD per success | Savings | Round 1 / 2 |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Short role | 9 → 11 | 0 / 2 | 648,544 → 281,538 | $0.014981 → $0.007153 | 52.3% † | 53.0% / 51.7% |
| Codex | Role + reporter | 9 → 11 | 1 / 3 | 648,544 → 282,248 | $0.014981 → $0.007784 | 48.0% | 58.2% / 35.7% |
| Claude Code | Short role | 14 → 14 | 6 / 6 | 357,225 → 316,415 | $0.015310 → $0.015331 | −0.1% | −0.5% / 0.2% |
| Claude Code | Role + reporter | 14 → 15 | 6 / 7 | 357,225 → 263,048 | $0.015310 → $0.010009 | 34.6% | 31.6% / 37.3% |

† For Codex with the role alone, the two rounds disagreed on the working-repair requirement. The pooled comparison is inconclusive even though costs fell in both rounds.

### What changed

- **Extraction improved.** With the short role alone, Codex went from 2 to 4 correct out of 12 and Claude Code went from 4 to 10. Estimated cost per success fell 71.8% and 68.4% respectively. The same requests repeated twice, so each client saw only six distinct extraction problems.
- **Document access helped unevenly.** Across the 18 document requests per setup, Claude Code received the source on 5 with stock and 18 with either shorter setup. Correct deliveries rose from 2 to 8. Codex received the source on 6 with stock and 4 with either candidate. It passed zero document requests.
- **The combined setup lost previous successes.** Codex lost one repair and gained a different one. Claude Code lost two repairs and four writing tasks. Its seven gains came from six extractions and one repair. Without a cache discount, estimated savings for the combined setup were 62.4% for Codex and 29.7% for Claude Code.
- **The reporter had a separate cost.** Compared directly with the short role, adding the reporter increased estimated cost per success by 8.8% in Codex and reduced it by 34.7% in Claude Code. With full input prices the Claude Code reduction fell to 27.9%.
- **Classification failed in every setup.** None of the 72 classification attempts returned the exact expected label. Cost per successful classification and savings are undefined. All charges still count in the overall comparison.
  A [later review](../label-hook/README.md#earlier-project-failures) found 22 wrong choices and 50 other replies. No answer contained just an allowed choice in a recognized Markdown wrapper. In 24 of 36 attempts that required a file, the agent had no record of receiving it.

All 808 calls had usage records. Twelve sessions reached the call limit and two ended with failed exits. Three reviewers graded 30 distinct writing replies. The [charge breakdown](results.md#charges-including-failed-attempts) separates failed spend within each total.

## How the trial worked

The [frozen plan](plan.json) and [implementation](https://github.com/DattaDhebe/ape/commit/471871322a836c913da92109e9ff34a3d90357da) preceded inference. Three authors prepared the [repairs](repairs.json), [exact answers](exact.json) and [writing tasks](writing.json) separately from the role. The scripted client checks used a separate doubling function.

| Setup | Client instructions | Test feedback |
|---|---|---|
| Stock (`baseline`) | The client's normal role | Run both public suites |
| Short role (`counts`) | [Four fixed lines](../../../profiles/workbench-role.mjs) covering direct answers, document reads, edits and output format | Run both public suites |
| Role + reporter (`optimized`) | The same short role | Use the [regression reporter](../../../profiles/regression-reporter.mjs) and run extra tests only after a focused pass |

All clients used the same five restricted project tools. The agent chose whether to look up files, edit and run tests. No classifier, additional model, prompt rewrite or automatic document attachment ran. The change applies only inside these isolated projects. Ordinary APE setup keeps the client's native instructions.

The [client adapter](client.mjs) started a clean committed project and fresh client home for every attempt. It supplied the role through Codex's `model_instructions_file` or Claude Code's `--system-prompt-file` outside the project. The [request checks](context.mjs) required the original request, project rules and tool settings, with one copy of the short role in its two setups and none in stock.

Claude Code also omitted a clean Git status reminder and changed one line ending in custom-role mode. The collector removed these differences only in its comparison copy. The charges cover everything delivered. The Claude Code comparison therefore includes both effects.

### What counted as a success

Each client attempted the same 24 projects twice in each setup. Each workload had two projects per language in English, Spanish and French. Each non-code workload had one self-contained request and one document request per language. Languages used different projects.

- **Repair** required a saved JavaScript function passing five public and eight independent cases without changing its inputs. A completed session also needed a passing test report after the final save. Repairs 01, 03 and 05 required seeing a failure before the first edit.
- **Extraction** required the exact typed JSON. **Classification** required the exact label.
- **Writing** required a majority of three independent, blinded AI reviewers on each of four criteria. Identical replies to the same task shared one set of votes.
- **Document requests** required the source through a read or search. For both tests and sources, a subsequent metered model call had to include the tool result. Calling a tool alone earned no credit.

One session is one attempt. The limit was eight model calls, including internal corrections, with at most 2,048 output tokens each. First and eventual passes coincide. Failed exits, limits and missing usage count as failures. No attempt was replaced.

### How to read the prices

Codex CLI 0.177.4 and Claude Code 2.1.351 used local Qwen3 4B Instruct on Ollama 0.40.22 with Node.js 24.22.3. The plan pins the model digest, temperature zero, 24,576-token context and client tools. Each 24-session block started cold and shared one model cache inside the block. Round two reversed the clients, tasks and order of stock versus combined. The short role always ran in the middle. Two repetitions measure variation on these tasks only.

Ollama issued no bill. Estimated USD per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. Full price charges $1 for all input on the same calls. It cannot simulate rerunning with a different cache. One local setup over 200 uses and the local tools added zero provider fees. Input counts already include delivered tool responses. The estimates exclude electricity, hardware and offline grading.

Cost per success divides total estimated spend, including failed deliveries and corrections, by correct deliveries. Savings equal one minus optimized cost per success divided by stock cost per success, or by short-role cost when isolating the reporter. A zero-success or incomplete bill leaves the affected price and savings undefined. A missing charge also invalidates the affected round's cache comparison. The scorer keeps all known charges.

The [target](../../../GOAL.md) requires at least 30% lower cost per success per client and workload and overall. The stretch target is 50%. The study also requires complete metering, no matched first-pass losses and at least as many working fixes. These checks apply at both prices in each round and pooled. The combined setup must qualify against both stock and the short role.

## Reproduce the published calculations

Run from the repository root. These checks need no model, network or account.

```sh
node eval/agent/workbench-role/run.mjs audit
node eval/agent/workbench-role/summary.mjs
node --test test/workbench-role.test.mjs test/tool-guide-demo.test.mjs test/tool-guide-results.test.mjs
node scripts/export-workbench-role.mjs
```

The [evidence](evidence.json) includes anonymous grades, votes, usage and tool events. The [CSV](../../../docs/reporter/workbench-role.csv) has one row per attempt. A blank tool field in an interrupted session means the history is unknown. Regrading actual answers requires the separate private records.

### Collect an independent replication

1. Start in a separate trusted checkout with an empty private trial directory. Put the pinned clients, Node.js, Git and Ollama on the path with the exact model already available locally. You can point `APE_CLAUDE_BIN` at the Claude Code executable.
2. Run `node eval/agent/workbench-role/run.mjs mock`. This checks all six client configurations with scripted responses, including a failure, an edit and a passing report.
3. Run `node eval/agent/workbench-role/run.mjs collect` for 288 sessions. The collector checks versions and refuses to overwrite trials. It can resume after a complete three-setup group.
4. Run `node eval/agent/workbench-role/publication.mjs blind`. Assign one private form to each independent reviewer. Fill only `checks` with four bits in rubric order, using 1 for met and 0 for unmet.
5. In the separate checkout, preserve the original evidence under a different filename. Run `node eval/agent/workbench-role/publication.mjs record` to create a new file, then `node eval/agent/workbench-role/publication.mjs replay` to verify it against that collection and the completed forms. Use the summary command above to view the replication. The website exporter pins the original evidence digest.

Keep the raw logs, answers, projects and review forms local.
