# Can project tests identify a useful edit?

[Try three examples](https://dattadhebe.github.io/ape/reporter/patch-lab.html) · [Connect an approved file reader](../../../integrations/patch-search/README.md) · [Why Acorn and TokenTrial](../comparisons.md#which-tools-should-ape-use)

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

The agent must save a working change and receive a passing report for that version. Nine projects also require a failing report before the first edit. Checks on copies never count toward delivery. Failures and corrections count toward cost. The feature stays off pending evidence of savings and preserved accuracy for each client.

## Reproduce locally

Run from an APE checkout with Node.js 24. The audit checks the pinned plan, inputs and script hashes. The two replays execute only the synthetic study functions against the recorded results. They need no model or account and can take several minutes. Use an isolated environment for the replays. Do not substitute untrusted code.

```sh
node eval/agent/patch-search/run.mjs audit
node eval/agent/patch-search/screen.mjs replay fresh
node eval/agent/patch-search/screen.mjs replay history
node --test test/patch-search*.test.mjs test/patch-lab.test.mjs
node scripts/export-patch-lab.mjs --check
```
