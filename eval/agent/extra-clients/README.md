# Short tasks in OpenCode, Pi and Qwen Code

[Compare clients](https://dattadhebe.github.io/ape/reporter/feedback.html#other-agents) · [Tables by workload and language](results.md) · [Attempts CSV](../../../docs/reporter/clients.csv) · [Public evidence](evidence.json) · [Frozen method](plan.json)

**The guide raised estimated cost per success for all three clients.** Each row compares the original project with the same project after installing APE.

| Agent | First passes | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| <picture><source media="(prefers-color-scheme: dark)" srcset="../../../docs/reporter/icons/opencode-logo-dark.svg"><img src="../../../docs/reporter/icons/opencode-logo-light.svg" alt="" width="17" height="21"></picture> OpenCode | 6/12 → 6/12 | 74,394 → 75,406 | $0.075036 → $0.076048 | $0.012506 → $0.012675 |
| <img src="../../../docs/reporter/icons/pi.svg" alt="" width="21"> Pi | 8/12 → 9/12 | 7,022 → 8,035 | $0.007562 → $0.008602 | $0.000945 → $0.000956 |
| <img src="../../../docs/reporter/icons/qwen-color.svg" alt="" width="22"> Qwen Code | 10/12 → 10/12 | 38,516 → 39,662 | $0.039080 → $0.040226 | $0.003908 → $0.004023 |

OpenCode and Qwen Code gave the same correct results before and after setup. Cost per success rose 1.3% in OpenCode and 2.9% in Qwen Code. Pi gained one correct French extraction. Its cost per success fell 8.5% in round one and rose 13.2% in round two, an increase of 1.1% overall. The single gain on six distinct tasks is too little to establish an accuracy benefit. None reached 30% savings.

## What did we test?

The [measurement commit](https://github.com/DattaDhebe/ape/commit/e4c24b403386b287478004fe6b6ea97b24dce78e) froze the [six requests and exact answers](tasks.json), client adapters, schedule, accounting and source hashes before inference. Each language had one classification and one typed JSON extraction. The topics differ, so these results cannot isolate language effects.

Each client received the same six plain-language requests twice under each setup. The first round ran original then APE for each pair. The second reversed the order of clients, tasks and setups. Every attempt used a fresh temporary Git project with a rule about preserving identifiers. In the installed setup we ran `setup --agent agents --yes --verify`, checked the installation, then undid it after the attempt. Each client had to include the existing project rule once, the original request once and the APE guide exactly once when installed. No template, manual skill invocation or rewritten request was used.

We matched each client's native messages and tool schemas across setups and rounds. The comparison ignores temporary directory paths, calendar date and the precise project instruction change, including Qwen Code's extra directory entry for the installer manifest. All these differences remained in the measured inputs.

- **OpenCode 2.6.7** used standalone mode and the same supplied session title in both setups. Its twelve tool schemas remained in both inputs. No savings from [skipping title generation](../opencode/README.md) are credited to APE.
- **Pi 1.12.0** loaded AGENTS.md in print mode with tools and extensions off.
- **Qwen Code 0.33.1** used project context from AGENTS.md in noninteractive mode with tools and auxiliary memory calls off. This client setting is part of the fixture.

Both setups used the same local Qwen3 4B Instruct model with temperature zero, 24,576 context tokens and a 192-token output cap. The local provider used the client's messages and tools, a single completion and the same generation settings. Tool proposals were blocked before execution and count as failures. A correct delivery required successful client completion and the exact requested label or JSON fields, including types. Extra prose and code fences failed. We counted only text delivered unchanged apart from surrounding whitespace. One attempt and one model call per start means first and eventual success are equal.

## What counts toward cost?

Usage comes from the local server. Each call began with the model unloaded. No cache reads, writes or separate provider tool fees were charged. Setup required no model call and was counted once per 200 uses. Total spend uses illustrative USD rates of $1 per million fresh input tokens and $4 per million output tokens, including failed calls. There was no model bill. The figures exclude hardware, electricity and grading. Cost per success divides total spend by correct deliveries and is undefined for zero successes.

This is a check of short, self-contained requests. It does not measure editing, test feedback, writing, tool use or retries. The [other study](../suite-feedback/README.md) includes those broader tasks with a different cache policy. Compare setups within each client. The two studies do not support a ranking of agents.

## Reproduce the calculations

No client installation or network connection is needed for the public accounting.

```sh
node eval/agent/extra-clients/score.mjs
node --test test/extra-clients*.test.mjs
```

The anonymized ledger lets readers check pair matching, rates, success counts and totals. Regrading the underlying replies requires the original local records. We publish no session paths, prompts from users, raw provider traces or model responses.

## Collect an independent sample

Use a disposable checkout on Windows with Git, Node 24.22.3, Ollama 0.40.22 and the local model digest from the plan. Install the three optional clients only for the collection. Set `APE_OPENCODE_BIN` to the absolute path of the OpenCode executable if it is absent from your PATH.

```powershell
npm install --ignore-scripts --prefix .agent-local/open-smoke --save-exact @opencode/cli-windows-x64@2.6.7
npm install --ignore-scripts --prefix .agent-local/pi-study --save-exact @earendil-works/pi-coding-agent@1.12.0
npm install --ignore-scripts --prefix .agent-local/qwen-study --save-exact @qwen-code/qwen-code@0.33.1
$env:APE_OPENCODE_BIN = (Resolve-Path '.agent-local/open-smoke/node_modules/@opencode/cli-windows-x64/bin/opencode.exe').Path
node eval/agent/extra-clients/run.mjs mock
node eval/agent/extra-clients/run.mjs collect
```

The mock checks the native round trip with a separate marker. Collection starts 72 real local sessions, uses a loopback provider and refuses to overwrite the private ledger. Use `score.mjs record` only in a fresh measurement checkout with no published evidence file. Use `score.mjs replay` to verify a local ledger against its corresponding evidence. The public exporter pins this study's original digest.
