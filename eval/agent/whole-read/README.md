# Does asking to read a whole file identify the right source?

**Keep automatic selection off.** On 54 new requests, the whole-file rule found 4 of 9 required documents. The previous rule found 1. The new rule lost that one correct selection and picked files for two requests where the user wanted no file read.

[Inspect individual requests](https://dattadhebe.github.io/ape/reporter/source-check.html) · [Frozen plan](screen.json) · [All paired choices](selection.json) · [Earlier study](../reading/README.md)

## What changed on the same requests?

The [previous rule](../../../profiles/reading.mjs) considered the requested answer. The [new rule](../../../profiles/whole-read.mjs) looks for instructions to read a complete file in the current project. Both received just the request and the same list of approved filenames. Neither selector opened a document. A selection gives the host a candidate path. Permission to use the file and verification of its current contents remain the host’s responsibility.

| Choice | Previous rule | Whole-file rule |
|---|---:|---:|
| Exact path required and selected | 1/9 | 4/9 |
| Required document missed | 8/9 | 5/9 |
| Wrong path for a required document | 0/9 | 0/9 |
| Unwanted selection | 1/45 | 2/45 |

Three authors prepared [12 non-code tasks](tasks.json), [six repairs](repairs.json) and [36 negative controls](controls.json) independently of the new selector. Each language has three requests requiring a document and 15 requiring no selection. Those 15 include one task with the data supplied inline, two repairs and 12 negative controls. The following table gives **previous → whole-file** correct choices. Each cell covers one request.

| Language | Extraction | Classification | Writing |
|---|---:|---:|---:|
| English | 0 → 0 | 1 → 0 | 0 → 0 |
| Spanish | 0 → 0 | 0 → 1 | 0 → 1 |
| French | 0 → 0 | 0 → 1 | 0 → 1 |

- **Required documents.** The new rule found the Spanish bird count and French table description for classification, plus the Spanish chess schedule and French mill instructions for writing. It missed the previously correct English coffee profile. Both rules missed all three extraction requests.
- **Postponed work.** In control 1, the editor must sign off before the credits are needed. The user only wants to know what to ask her now. The new rule selected `photos/credits.md`.
- **Cancelled work.** In control 15, “Mejor déjalo” cancels the earlier instruction. The user wants an announcement about the patio. The new rule selected `coro/salas.txt`.
- **Different source.** In control 4, the request specifies a forwarded attachment and calls the project copy outdated. The previous rule picked `market/shifts.txt`. The new one correctly chose no file.

The preceding study reported 3 of 9 for the answer-based rule on different requests. Its result **on this set** is 1 of 9. The viewer keeps all three studies separate.

## Why there is no cost estimate

The plan required at least six exact paths, at least one correct path in each language and each non-code workload, and no wrong or extra choices. The candidate fell short on total coverage, English, extraction and unwanted selections. It stayed out of normal project setup.

No Codex or Claude Code comparison followed. There are no model attempts, token measurements, task accuracy figures or cost per success for this rule. Four correct filenames cannot establish whether an agent would read the right evidence, follow the instructions or save money. The 30% savings goal remains open.

## Replay offline

From the repository root with Node.js 22 or 24, run the following commands. The screen checks the input files against the [plan](screen.json), verifies the starting defects and runs the six reference fixes on 78 cases. The tests replay both selectors, compare all 54 paired choices with the saved evidence and check that removing a selected filename from the approved list prevents its selection.

```sh
node eval/agent/whole-read/screen.mjs
node --test test/whole-read.test.mjs test/whole-read-results.test.mjs
```

The replay test pins the SHA-256 digests of the plan and recorded selections using UTF-8 and LF line endings. The [viewer tests](../../../test/source-check-results.test.mjs) also check the shared page against all 162 public synthetic requests. No client login, private records or model service is required.
