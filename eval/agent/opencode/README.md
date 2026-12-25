# OpenCode activation and session titles

[Choose OpenCode in APE](https://dattadhebe.github.io/ape/#start/opencode) · [Reproduce the check](../../../scripts/check-opencode.mjs) · [OpenCode instructions](https://opencode.ai/docs/instructions/) · [OpenCode command line](https://opencode.ai/docs/cli/)

In 16 fresh OpenCode 2.6.7 starts, the coding request carried the APE rule once after setup and zero times before setup or after undo. The client's read, edit, write and shell tools remained available. A separate request for the session title included the user's task. Providing a title removed that request in all eight pairs.

For scripted runs that already have a task name, pass it to OpenCode. This example uses the client's own provider and can run tools, so use it only in an appropriate project. APE does not change your session titles, provider settings or permissions.

```sh
opencode run --standalone --title "Cart repair" "Fix the cart total so that an empty cart returns zero. Keep the existing export."
```

## Results

We used Windows, Node.js 24.22.3 and the official `@opencode/cli-windows-x64@2.6.7` binary. Each row is a pair of standalone starts with a fresh client home, one with an automatic title and one with a supplied title. We reversed the order in the subfolder. A fixture server rejected every request before any model or coding tool ran.

| Project guides | Working directory | APE copies in each coding request | Automatic title, coding + title tokens | Supplied title, coding tokens |
| --- | --- | ---: | ---: | ---: |
| Original | Root | 0 | 3,133 + 479 | 3,133 |
| Original | shop | 0 | 3,178 + 479 | 3,178 |
| OpenCode setup | Root | 1 | 3,217 + 479 | 3,217 |
| OpenCode setup | shop | 1 | 3,262 + 479 | 3,262 |
| All-agent setup | Root | 1 | 3,217 + 479 | 3,217 |
| All-agent setup | shop | 1 | 3,262 + 479 | 3,262 |
| Restored | Root | 0 | 3,133 + 479 | 3,133 |
| Restored | shop | 0 | 3,178 + 479 | 3,178 |

- All eight ordinary starts sent two requests. All eight titled starts sent one. Only the coding request carried project rules. The original root policy appeared once at both locations. The existing shop policy appeared once inside shop and never at the root.
- The coding messages within each pair matched after replacing one temporary scratch-directory path in each system message. Tool definitions matched across all starts. Nothing was changed on the wire.
- Token counts use `js-tiktoken@1.0.21` and `o200k_base` over each serialized `messages` array as sent. Temporary paths may shift totals on another machine. Setup itself **added 84 reference tokens** to the coding request in this fixture. The 479-token difference comes from OpenCode's optional title flag, independently of APE.
- The counts exclude tool definitions, provider framing, generated tokens, cache effects, charges and retries. The mock rejected both requests. We did not measure model answers, accuracy or savings per successful task. Other providers, session types and versions can behave differently.

## Repeat locally

Use Git and the OpenCode 2.6.7 executable on your path or set `APE_OPENCODE_BIN` to its path. The first command checks activation, title requests, tools and restoration using only a disposable Git project. The second also counts tokens if `js-tiktoken@1.0.21` is available to Node's `require`.

```sh
node scripts/check-opencode.mjs
node scripts/check-opencode.mjs --tokens
```

The fixture uses a [custom provider](https://opencode.ai/docs/providers/) with a random loopback path and a mock credential. It passes no account credentials to the client. It does not require an installed model. It runs the same approved setup and verification flow for `--agent opencode` and `--agent all`, checks the original guides after undo and stores no conversations.
