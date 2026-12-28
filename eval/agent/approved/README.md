# Can a phrase identify the document to read?

[Inspect the 54 requests](https://dattadhebe.github.io/ape/reporter/source-check.html) · [Frozen criteria](screen.json) · [Independent follow-up](../reading/README.md)

**Leave automatic attachment off.** The new rule chose two correct documents out of nine, both in French. It missed every classification request. It left the 45 other requests untouched.

| Selection method | Correct / 9 | Missed | Wrong path | Unwanted selections / 45 |
|---|---:|---:|---:|---:|
| One literal filename | 9 | 0 | 0 | 31 |
| [Earlier selector](../../../profiles/document.mjs) | 1 | 8 | 0 | 0 |
| [Source phrase](../../../profiles/approved-request.mjs) | 2 | 7 | 0 | 0 |

The [frozen comparison](https://github.com/DattaDhebe/ape/commit/6e1ebad8113928decd68f60a5622241a38384845) used 54 new public synthetic requests. Three authors prepared the [answer tasks](tasks.json), [repair projects](repairs.json) and [negative controls](controls.json) independently. Each selector saw only the request and an inventory of approved text filenames. A literal match means exactly one approved name appeared as a substring. This deliberately simple diagnostic has no authority to open a file.

The source phrase rule checks for a requested read or a relation to the file. It distinguishes some negative output requirements from access restrictions. It requires one exact permitted path. Each language had one document request for extraction, one for classification and one for writing. The rule found one extraction and one writing source. The remaining tasks included 36 negative controls, six JavaScript repairs and three self-contained requests. All six defects reproduced and all 78 reference cases passed.

Before spending any tokens we required at least six correct paths across all three languages and all three non-code workloads, with no wrong or extra selections. The rule failed, so the planned comparison stopped at selection. A miss preserves the original request. No model answered these 54 requests. There is no agent accuracy, token or cost improvement to report for this rule.

## Does data reach the client correctly?

We separately tested [a local adapter](../../../profiles/approved-turn.mjs) on 13 development examples in each pinned client. The host mirrored synthetic projects into temporary directories. It checked the reviewed text against its SHA-256 digest, placed one escaped data block before the original request in user content and left all other fields intact. A second loopback endpoint verified the serialized result. Neither project rules nor tool definitions changed.

| Client | Approved blocks delivered | Requests left unchanged | Model calls |
|---|---:|---:|---:|
| Codex CLI 0.177.4 | 7/7 | 6/6 | 0 |
| Claude Code 2.1.351 | 7/7 | 6/6 | 0 |

The six unchanged requests included five refusals and a stale digest. The probe used scripted replies. Its checks establish transport behavior only. The adapter remains outside the installer and package.

## Reproduce

From the repository root with Node.js 22 or 24, run the offline checks.

```sh
node eval/agent/approved/screen.mjs
node --test test/approved-request.test.mjs test/approved-probe.test.mjs test/source-check-results.test.mjs
```

With Git and the pinned clients available, run `node eval/agent/approved/probe.mjs` for fresh scripted sessions. Set `APE_CLAUDE_BIN` to an absolute path if Claude Code is outside your path. This uses loopback only.
