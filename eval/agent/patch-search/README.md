# Can project tests identify a useful edit?

[Compare 144 sessions](https://dattadhebe.github.io/ape/reporter/patch-search.html) · [Full tables](results.md) · [Try three examples](https://dattadhebe.github.io/ape/reporter/patch-lab.html) · [Connect an approved file reader](../../../integrations/patch-search/README.md) · [Why Acorn and TokenTrial](../comparisons.md#which-tools-should-ape-use)

On **18 new projects**, the earlier comparison scanner found **1** correct edit. APE's [Acorn](https://github.com/acornjs/acorn) search found **5**. All five passed eight additional cases, including checks that the input stayed intact. It offered nothing on 13 projects. These figures measure proposed edits. Agent accuracy, tokens and cost require separate measurements.

## How many edits worked?

| Projects | Search and visible cases | Passed all 13 | Failed a case | No suggestion |
|---|---|---:|---:|---:|
| 18 new | Earlier comparison scanner, 2 | 1 | 0 | 17 |
| 18 new | Acorn, 2 | 5 | 0 | 13 |
| 18 new | Acorn, 5 and rechecks | 5 | 0 | 13 |
| 42 development | Earlier comparison scanner, 2 | 1 | 0 | 41 |
| 42 development | Acorn, 2 | 7 | 1 | 34 |
| 42 development | Acorn, 5 and rechecks | 10 | 0 | 32 |

The new tasks each have two focused checks, three regression checks and eight withheld cases. Three authors supplied six projects each. All functions are JavaScript. The five-case search suggested edits on 2 of 6 English requests, 1 of 6 Spanish requests and 2 of 6 French requests. It ran 101 local suite checks, found no matching edit on 11 projects and skipped two unsupported functions. Language groups are too small to rank.

The extra checks made no difference to coverage on new tasks. They helped on older projects used during development. Keep those results separate. Even a unique edit can fail a different input. The search never sees requests, task IDs, references or withheld answers. It leaves the file intact and abstains if two alternatives pass.

[Design frozen before scoring](https://github.com/DattaDhebe/ape/blob/bcb9522e9c1c441856052952cc8d77c42f6cb4c3/eval/agent/patch-search/DESIGN.md) · [New projects](fresh-screen.json) · [Development projects](history-screen.json). In the JSON, `true` means the proposed copy passed all 13 cases, `false` means it failed and `null` means no proposal. The `reason` and `probes` fields apply to the five-case search.

## Matched agent trial

Five correct suggestions and no wrong ones cleared the [predeclared minimum](DESIGN.md). The [frozen trial plan](https://github.com/DattaDhebe/ape/blob/9031fef941d979313663b234879c35b22e427999/eval/agent/patch-search/plan.json) specifies 144 sessions in Codex and Claude Code. The trial uses all 18 projects in each setup, twice with reversed order, on the same local Qwen3 4B Instruct model. This tests a change to the file reader. It cannot measure the effect of installing the standard guide.

Each session started in a clean synthetic Git project with the same client instructions and five tools. The original reader returned file contents. The experimental reader could append one hint on its first complete read of the approved target before editing. We matched opening inputs within each pair. The second round reversed task order and switched which setup ran first for each client.

The agent must save a working change and receive a passing report for that version. Nine projects also require a failing report before the first edit. Project reports include four fixed smoke tests and five task checks. Checks on copies never count toward delivery. A report from the same batch as the first edit cannot prove the agent saw the failure in time. The independent grader checks all 13 task cases. We allow one attempt with up to eight calls, including corrections. No retry means first and eventual success are identical.

### What changed?

**Claude Code** saved 23 working fixes per setup. Verified fixes increased from 18 to 19 of 36. Across the five eligible projects, estimated cost per verified fix fell 31.44% with discounted reads. The rounds differed (21.51% and 41.33%) and one previously verified repair was lost. Across all 18 projects the reduction was 10.41%. All 41,510 fewer tokens came from the eligible group. On the remaining projects both setups had the same token totals and verified outcomes.

**Codex** saved 19 working fixes per setup and verified 13 → 10 of 36. The second round cost 15.68% more per verified fix with discounted reads. In round one the local server reported malformed tool arguments on project 10 with search. Four prior calls count. The missing charge invalidates that round and pooled savings. Known spend already exceeded the target at both prices. The session counts as a failure and the next began with a cold cache.

| Client and round | Lost verified repairs | Gained verified repairs | Lost working repairs | Gained working repairs |
|---|---|---|---|---|
| Codex 1 | 04, 14, 16 | 02 | 14 | 08 |
| Codex 2 | 04, 18 | 02 | 18 | 01 |
| Claude Code 1 | 01 | 15 | None | None |
| Claude Code 2 | None | 17 | None | None |

In both rounds Codex saved working code on project 04 but missed the passing report with search. Claude Code's lost verification on project 01 came from missing the pre-edit failure. The [attempts CSV](../../../docs/reporter/patch-search.csv) separates these steps. All 20 offered hints were received. An exact file match cannot tell whether an agent followed the hint or independently found the edit.

The 831 recorded model calls include failed sessions. We counted setup once over 200 uses. Local setup, tools and copy checks added zero provider fees. [Both price scenarios](results.md) are estimates. This is a small study of JavaScript functions, three request languages, two clients and one local model. The search remains off by default.

## Reproduce locally

Run from an APE checkout with Node.js 24. The audit checks the pinned plan, inputs and script hashes. The two replays execute only the synthetic study functions against the recorded results. They need no model or account and can take several minutes. Use an isolated environment for the replays. Do not substitute untrusted code.

```sh
node eval/agent/patch-search/run.mjs audit
node eval/agent/patch-search/report.mjs verify
node scripts/export-patch-search.mjs
node eval/agent/patch-search/screen.mjs replay fresh
node eval/agent/patch-search/screen.mjs replay history
node --test test/patch-search*.test.mjs test/patch-lab.test.mjs
node scripts/export-patch-lab.mjs --check
```

The verifier checks the [public grades, tool events and usage](evidence.json) against the frozen schedule. The exporter regenerates the Markdown tables, dashboard data and CSV. Raw transcripts and generated code stay private. Regrading the saved edits requires the original private records and `node eval/agent/patch-search/report.mjs replay`.

For a separate replication use a clean checkout, the exact tool and model versions in [plan.json](plan.json), Git and a local model store. Review the [isolated client setup](client.mjs) first. Run `node eval/agent/patch-search/run.mjs mock` to check activation, then `node eval/agent/patch-search/run.mjs collect` for a new set of 144 sessions. The collector creates private ledgers under `.agent-local` and refuses duplicate starts. Do not commit local records. This can take hours. A new run can differ even at temperature zero.
