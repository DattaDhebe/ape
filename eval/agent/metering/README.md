# A delayed local reply can outlive the client connection

The [multilingual project study](../languages/interruption.md) stopped when Claude Code reported fewer or different input tokens than the local provider. In a separate scripted experiment we reproduced a way this can happen. The earlier trials did not record connection closure events, so we cannot attribute those failures to a specific cause.

## Before and after

We used an isolated Claude Code 2.1.351 project with synthetic event streams. No model ran. The numbers below are **scripted counters**, unsuitable for a cost or speed comparison. We requested one file listing, a reply ending at the output limit and a final answer. Both delayed variants spent 320 seconds waiting for the second reply.

| Buffered stream | Native requests | Provider replies | Duplicate request | Client input / server input¹ | Answer delivered | Usage matched |
|---|---:|---:|---|---:|---|---|
| No delay | 3 | 3 | No | 261 / 261 | Yes | Yes |
| Delay, no comments | 3 | 2 | Yes | 77 / 164 | No | No |
| Delay, periodic comments | 3 | 3 | No | 261 / 261 | Yes | Yes |

¹ Fresh input only. [The recorded counters](results.json) also include cache reads, cache writes and output. All five immediate controls matched, including one with consecutive 2,048-token outputs.

During the silent delay, the client closed its connection on the second turn and repeated the request. The local bridge refused the duplicate before a new inference. The original work was still counted by the provider. The client counted only the first turn. For the other delayed run, the [buffer helper](wait.mjs) sent an event-stream comment immediately and every 15 seconds until settlement. It conveyed no partial answer, model token or usage event. The client stayed connected and the final usage matched exactly.

This is a diagnostic for a local streaming host. Continue draining upstream charges after a disconnect. A keepalive cannot repair an invalid stream or guarantee a client will wait indefinitely. Check the final provider counters against the actual client receipt and exclude unverified costs from savings claims. The diagnostic does not modify earlier evidence, the project installer or the separate single-call study.

## Verify offline

```sh
node --test test/metering-wait.test.mjs
```

To repeat the client experiment, install the pinned client locally, set `APE_CLAUDE_BIN` if needed and run the commands below with Node.js 24.22.3 and Git. The second command includes both 320-second waits and all five controls. Timing and client versions can affect disconnect behavior.

```sh
node eval/agent/metering/probe.mjs
node eval/agent/metering/probe.mjs delayed
```

The sequence keys are `t` for a tool result request, `m` for a maximum-length reply and `e` for an ordinary end of turn. Each stream starts with provisional usage. The terminal usage for each measured turn supplies the counters. The recorded `sum` and `cli` arrays store fresh input, cache reads, cache writes and output in that order.
