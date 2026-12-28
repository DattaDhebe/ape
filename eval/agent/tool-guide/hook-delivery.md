# Can a submission hook answer a request locally?

**None of eight stopped requests delivered the requested JSON.** All eight processes exited normally without sending an inference request to the scripted provider. A successful process exit alone cannot establish that the user received an answer.

| Client | Stop or block | Exact answers | Visible result | Control |
|---|---:|---:|---|---:|
| Codex CLI 0.177.4 | 4 | 0/4 | Empty output or no assistant message | 1/1 exact |
| Claude Code 2.1.351 | 4 | 0/4 | Hook notice surrounding the JSON | 1/1 exact |

The [check](../../../scripts/check-submit-delivery.mjs) uses one synthetic file and one request. Each client tries two `UserPromptSubmit` responses, `continue: false` with a stop reason and `decision: "block"` with a reason. Each reason contains the requested answer. Both variants run once in plain mode and once in structured mode. We compare the delivered answer after trimming outer whitespace.

In a separate structured control, the hook supplies the same JSON as additional context. The local provider verifies that both the request and the added data arrived and sends the exact answer. Both clients delivered it. This confirms the delivery path. No model ran, so the check measures neither model accuracy nor cost savings. These ten sessions are separate from the tool guide comparison.

## Reproduce

Use Git, Node.js 24 and the two client versions above. Put `codex` and `claude` on your PATH or set `APE_CLAUDE_BIN` to the Claude Code executable. From the repository root, run the following command.

```sh
node scripts/check-submit-delivery.mjs
```

Each session gets a disposable Git project and client home. The script verifies the synthetic Codex hook before marking it trusted in that temporary home. A loopback server supplies the scripted responses. Only aggregate outcomes appear in the report.
