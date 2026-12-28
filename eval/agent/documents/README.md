# Can a request safely select one approved document?

**The selector missed all nine requests that needed a document.** It left the other 45 requests alone. We kept it out of project setup and the npm archive. This screen ended before model inference, so there is no accuracy, token or cost comparison.

Some earlier [agent sessions](../after-edit/README.md) ended without the file reaching the model. We tested whether a host could supply an approved document with the original request. The host would supply a list of public text files and a digest for each. Only the request and the approved names are visible during selection. A selected file must still match its approved bytes. The adapter puts the text in a separate data block in the user message and keeps the request last.

## Frozen selection check

The [decision rule](screen.json) and inputs were [committed together](https://github.com/DattaDhebe/ape/commit/1eaa986af9cf91d15ed31c7a356374d4c6d68a88). Separate authors prepared [ordinary requests](tasks.json), [repairs](repairs.json) and [cases requiring no attachment](controls.json). Each language had one document request for extraction, one for classification and one for writing. To proceed, the selector had to find at least six of nine, cover every language and workload, and make no extra or incorrect selections.

| Language | Right source selected | Controls left alone | Repairs left alone | Self-contained requests left alone |
|---|---:|---:|---:|---:|
| English | 0/3 | 12/12 | 2/2 | 1/1 |
| Spanish | 0/3 | 12/12 | 2/2 | 1/1 |
| French | 0/3 | 12/12 | 2/2 | 1/1 |

No files were selected. The [experimental rule](../../../profiles/document.mjs) checks the opening phrase, punctuation and exclusions across the whole request. A condition on the answer can therefore prevent a read. In a diagnostic after the screen, matching a path alone found all nine sources but would also have selected a file on **29 of 36 controls**. A filename can appear in an instruction to wait, a quotation or an edit. We did not tune on these cases. A future candidate needs new held-out requests.

## Can the clients carry approved text?

We checked **eight separate synthetic examples per client** with Codex CLI 0.177.4 and Claude Code 2.1.351. A local adapter added the approved data to three direct requests per client, one per language. Five per client remained unchanged for a prohibition, deferred permission, an edit, two documents and a stale digest. The check verifies the outgoing message, unchanged tools and original request, with a scripted response and no model. It does not show that a model used the document or that the clients activate this adapter on their own.

## Reproduce

Run the first two commands in a checkout with Node.js 22 or 24. The offline tests also reproduce a failure in each repair project and check the reference answers against 78 cases. The optional third command requires the [pinned local clients](../after-edit/plan.json) and Git. It uses disposable projects and a loopback service.

```sh
node eval/agent/documents/screen.mjs
node --test test/document.test.mjs
node eval/agent/documents/probe.mjs
```
