# Can the function itself help APE identify a plain-code request?

[Compare both experiments](https://dattadhebe.github.io/ape/fields/repairs.html) · [216 attempts](attempts.csv) · [All rounds and languages](results.md) · [Frozen experiment](https://github.com/DattaDhebe/ape/commit/c8cf99afa43b46c0c963dbcef2a4eaf63cb05af2)

**Keep automatic removal off.** The structural check recognized 3 of 12 new requests. It removed a fence from three installed Codex replies. All three still failed the executable checks. Two other wrapped functions passed the code checks but remained wrapped. The filter changed no installed Claude Code reply. It recovered no first passes on either client.

Each setup ran twelve tasks three times per client. We rotated the order of two independent original runs and one run with APE installed. We scored each installed response twice, before and after the proposed formatting change. The table uses cache reads priced at 10% of fresh input.

| Agent | Original | Unchanged repeat | Installed → proposed | Tokens, original → proposed | Estimated cost per pass | Cost change |
|---|---:|---:|---:|---:|---:|---:|
| Codex | 6/36 | 4/36 | 3/36 → 3/36 | 199,464 → 204,897 | $0.0094021 → $0.0206320 | 119.44% more |
| Claude Code | 3/36 | 1/36 | 2/36 → 2/36 | 60,730 → 68,706 | $0.0237951 → $0.0412767 | 73.47% more |

The proposed check itself spent zero tokens and produced the **same number of passes** as the unmodified installed replies. The changes in total tokens and passes were already present before the check. The comparison cannot isolate the guide from ordinary model variation.

The repeated original run lost two passes per client. Against that weaker original, Claude Code looks 42.03% cheaper per success at discounted prices. However, some rounds had zero passes and its primary comparison lost a pass overall. Its result is inconclusive. Codex failed the 30% goal against both originals. No usage or matching evidence was missing.

The [line reminder](../return-code/README.md#how-the-line-reminder-works) is separate from the proposed delivery change. It only points to the lines of a returned block. It cannot repair a function or judge its behavior.

## What the second check tests

In the [first study](../return-code/README.md), a check based on the start of a request and an explicit language name recognized one of eight tasks. The second [experimental selector](../../../profiles/function-reply.mjs) uses the supplied function to identify the language. It looks for an instruction to fix the code, a request for only the function and a direction against Markdown. Conflicting signals leave the answer unchanged. It can suggest removing the outer fence from a single matching function. Syntax checks never execute the code.

The two panels have different tasks. Their pass rates cannot establish which selector works better. The second panel uses [12 new repairs](cases.json) and [64 negative controls](controls.json) by separate authors. Each language has three tasks and 16 negative controls. We developed the checks on four separate practice tasks. Each repair has ten executable tests, including input preservation. All twelve original functions failed the checks and all twelve references passed.

| Language | Eligible tasks | Wrapped reference recovered | Negative controls left unchanged |
|---|---:|---:|---:|
| English | 1/3 | 1/3 | 16/16 |
| Spanish | 0/3 | 0/3 | 16/16 |
| French | 0/3 | 0/3 | 16/16 |
| Japanese | 2/3 | 2/3 | 16/16 |

A wrapped reference is a synthetic boundary check. It does not show how often a model produced a wrapped answer. All tasks, including misses, remain in the measured sample.

## How we measured cost and accuracy

The [shared method](../return-code/README.md#method-shared-by-both-studies) explains installation, isolation, code checks, transport and accounting. We used the stock Codex and Claude Code roles with the same local Qwen3 4B Instruct digest. Each run kept the user's request and pasted function unchanged. Each group of twelve started with a cold server. The ordering rotated across three rounds. Each setup opens fresh isolated client sessions. The installed arm uses real project setup, verification and undo.

The three arms produce 216 calls, including a repeat on an unchanged project. The original comparison, unchanged repeat and installed reply each count one attempt for a given task and round. The proposed delivery is a second grade on the installed reply at the same cost. There are no extra attempts or fallback charges. After setup, the [runner](run.mjs) grades functions offline and stores only result fields and private matching fingerprints. It discards generated code. First and eventual passes are the same.

We count failed attempts and all disjoint token classes. Each million fresh input tokens costs $1 in the estimate. Output costs $4, cache writes $1.25 and cache reads $0.10 or $1. Local setup once over 200 uses and the local check cost zero provider tokens. We measured no provider bills. Hardware, human time and grading are excluded. Cost per success divides all spend by passes. Missing usage or no successes makes cost per success undefined. The target requires at least 30% savings per success, the stretch goal 50%, with no first-pass decline in any round or overall against either original setup at either price. The additional activation checks are in the [plan](plan.json).

## Reproduce

From the repository with Git and Node.js 22 or 24, check the frozen sources, screening results, executable references and public totals without a model.

```sh
node eval/agent/plain-reply/run.mjs --verify
node eval/agent/return-code/report.mjs plain-reply --check
node --test test/repair-reply.test.mjs test/code-block-notice.test.mjs
```

For a new local measurement, use a clean checkout and the [pinned setup](../return-code/README.md#reproduce) including Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.26. These commands verify practice requests without inference, collect new calls and regenerate the public results in that checkout.

```sh
node eval/agent/plain-reply/run.mjs --mock
node eval/agent/plain-reply/run.mjs --collect
node eval/agent/return-code/report.mjs plain-reply --write
```

Keep `.agent-local/trials/plain-reply/` private. Only complete blocks can be reused. The [CSV columns](../return-code/README.md#how-to-read-the-csv) describe grades and usage. They permit recomputing the results without disclosing prompts or replies.
