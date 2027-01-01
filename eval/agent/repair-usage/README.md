# Investigating a missing charge during a repair

[Results by attempt](results.md) · [Frozen design](plan.json) · [All counters](evidence.json) · [Original field study](../row-hook/README.md)

The same Spanish repair lacked a charge on call three in four earlier Claude Code sessions. A [previous stress test](../desk/README.md#reproducing-a-missing-usage-record) showed that truncating a tool call can leave a local stream without final counters. The original four sessions did not capture the error category, so their cause remains unknown.

**The gap did not recur.** All 77 calls had final counters. The longest third response used 310 tokens at either setting. None of the eight matched pairs demonstrated a need for the higher limit. Keep the current allowance. The earlier missing amounts remain unknown.

All 16 final files passed the independent tests. Claude Code verified all eight repairs. Codex verified five of eight, leaving three otherwise working files without the requested successful check after saving. The two limits produced different outcomes in both directions for Codex. On the Spanish repair, Claude Code generated 56 and 94 tokens on the first two calls in all four new sessions, compared with 64 and 63 in the earlier study. The runs diverged before the tested change.

This isolated diagnostic uses the retired public English and Spanish repair tasks. We compare a 512-token limit with 2,048 tokens **only for call three**. Every other call retains 512. Each task runs twice per setup in both clients, for 16 sessions. The second round reverses the order. Every session has a fresh project and a cold local server. The hook is absent. Earlier field trials used a warm cache within each block. The temporary project path can also differ across studies.

A repair passes only with a nonempty completed answer, a changed file passing two public and eight hidden tests and a successful check after the last edit. A complete usage report alone says nothing about whether the file works. This diagnostic makes no savings claim and cannot supply any missing historical charge.

## Reproduce

Verify the public numbers offline from the checkout root.

```sh
node eval/agent/repair-usage/run.mjs --verify
node eval/agent/repair-usage/report.mjs --check
node --test test/repair-usage-transport.test.mjs test/repair-usage-report.test.mjs
```

Use a fresh checkout with the [original local prerequisites](../row-hook/README.md#reproduce) for an independent diagnostic. The collector refuses to overwrite its ledger. The local report command replaces generated outputs in that checkout.

```sh
node eval/agent/repair-usage/run.mjs --collect
node eval/agent/repair-usage/report.mjs --local
node eval/agent/repair-usage/report.mjs --check
```

The [transport](measure.mjs) drains each response once. It retains validated final counters or a fixed failure category. It discards provider error text and never treats partial counters as a charge. The public report excludes local opening digests, arguments, generated code and reply text.
