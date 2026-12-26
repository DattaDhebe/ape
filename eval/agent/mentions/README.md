# When a file name is part of the text to edit

[Inspect request 83](https://dattadhebe.github.io/ape/contextual/mentions.html#83) · [Compare all 108 requests](https://dattadhebe.github.io/ape/contextual/mentions.html) · [Plan](plan.json) · [Recorded inputs and sizes](openings.json)

**Keep automatic attachments off.** The new selector got 8 of 36 required documents right and added an unwanted document to one of 72 controls. The previous selector picked nothing on this same panel. Neither cleared the threshold for a model trial.

Request 83 asked for punctuation in a dictation. The dictated words asked someone to open `operations/loans.md` and check a deposit. The new selector treated that embedded instruction as the user's task. In both clients it added 96 reference tokens of irrelevant context. A host can have permission to share a file yet still pick it for the wrong task.

## Paired results

The [prior selector](../../../profiles/handbook.mjs) checked how the request started and rejected many words regardless of their role. The [new selector](../../../profiles/mentions.mjs) checks how a literal path relates to an answer and allows a few common output constraints and label choices. Both act locally without a model.

| Requests | Earlier correct files | New correct files | New misses | New unwanted files |
| --- | ---: | ---: | ---: | ---: |
| Extraction | 0/12 | 4/12 | 8 | 0 |
| Classification | 0/12 | 1/12 | 11 | 0 |
| Writing | 0/12 | 3/12 | 9 | 0 |
| Controls | — | — | — | 1/72 |

The new selector got requests **3, 5, 9, 11, 14, 29, 30 and 35** right. It missed all other required files. The only unwanted selection was in the indirect instructions group. Both selectors left all 60 deferred, ambiguous, code change, restricted and unrelated controls untouched. The previous selector left all 12 indirect instructions alone.

The [frozen comparison](https://github.com/DattaDhebe/ape/commit/18567e759a5786808fbefa0ec0affd4d3170ddb3) required 6 correct matches in **each** group of 12 and zero incorrect or unwanted attachments. Two independent authors supplied the [required lookups](positive.json) and [controls](negative.json) without seeing either selector. They named the same three [fictional documents](documents.json). The labels specify whether a document is needed. Its contents may be insufficient to answer a question. We did not grade answers.

During development the new selector matched 28 of 36 requests on the [previous panel](../handbook/README.md). A separate earlier control about disabled retrieval prompted a correction before freezing. The drop to 8 of 36 on fresh requests shows why development examples cannot establish coverage. In request 6, for instance, the question about building access tripped a check intended to detect limits on file access.

## What reached the agents

Only the new selector went through native delivery in this test. A local host prepared the user text before the client started. A one-use permission covered the three specific files in the synthetic project. Each attachment required the registered path and reviewed content digest. Each fresh opening carried the unmodified request once and the existing project policy alongside one copy of the APE rule. The runner checked tool definitions and looked for reference text outside the final user message. Setup and undo left the original guides and documents intact.

| Client | Openings | Delivered files | Original user tokens | After selection | Added |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex CLI 0.177.4 | 108 | 9 | 3,383 | 4,280 | 897 |
| Claude Code 2.1.351 | 108 | 9 | 3,383 | 4,280 | 897 |

The 216 openings cover 108 distinct requests. Token counts use `o200k_base` on the final user text only. A loopback server rejected each opening before inference. No model ran, tools did not execute and there was no provider bill. This check cannot show cost per correct task, model accuracy or a savings percentage. Standard APE setup never attaches these files.

## Reproduce

From the repository root with Node.js 22 or 24, check the selectors, verify the recorded choices and regenerate the offline viewer data.

```sh
node eval/agent/mentions/screen.mjs
node eval/agent/mentions/activation.mjs verify
node scripts/export-mentions.mjs
node --test test/mentions.test.mjs test/handbook-study.test.mjs
```

For a fresh delivery check use Node.js 24.22.3, Git, the client versions above and `js-tiktoken` 1.0.21 available to Node. Put `codex` and `claude` on the path or set `APE_CLAUDE_BIN` for Claude Code. The following commands use isolated homes and synthetic fixtures. The second compares every new observation with the public record.

```sh
node eval/agent/mentions/activation.mjs mock
node eval/agent/mentions/activation.mjs replay
```
