# Repeated tool errors and one larger output allowance

[Protocol](plan.json) · [Public counters](evidence.json) · [CSV](../../../docs/scope/headroom.csv) · [Methods](README.md)

This diagnostic used three retired repair tasks. It leaves all charges in the [original comparison](../clubs/results.md#missing-charges) unchanged.

12 fresh sessions issued 58 model calls. 56 returned counters and 2 had unknown usage. 0 request prefixes qualified after the two learning rounds.

No prefix qualified, so the study stopped before comparisons. No adaptive benefit was measured.

## Results by client and round

Each setup gets one attempt per request in each round. No separate retries were allowed, so first and eventual passes coincide. Tokens and spend below cover measured calls only. Every failed attempt remains in the denominator for accuracy. Unknown calls leave total spend unknown.

| Client · setup · round | Passed | Changed | Metered | Missing | Known tokens | Known spend | Known failed spend | Setup share | USD per pass |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex · Learn · 1 | 0/3 | 0 | 12 | 0 | 107,812 | $0.04359280 | $0.04359280 | $0.00000000 | Undefined |
| Codex · Learn · 2 | 0/3 | 0 | 12 | 0 | 107,924 | $0.04380140 | $0.04380140 | $0.00000000 | Undefined |
| Codex · Learn · Both | 0/6 | 0 | 24 | 0 | 215,736 | $0.08739420 | $0.08739420 | $0.00000000 | Undefined |
| Claude Code · Learn · 1 | 1/3 | 0 | 16 | 1 | 95,696 | $0.04007330 | $0.02910160 | $0.00000000 | Unknown |
| Claude Code · Learn · 2 | 1/3 | 0 | 16 | 1 | 95,696 | $0.04007330 | $0.02910160 | $0.00000000 | Unknown |
| Claude Code · Learn · Both | 2/6 | 0 | 32 | 2 | 191,392 | $0.08014660 | $0.05820320 | $0.00000000 | Unknown |

Each agent’s adaptive setup uses its own two learning rounds. Charge that one-time setup over 200 future attempts. Do not add the learning rows again. Learning and original unit costs use their own calls alone. A missing learning charge prevents pricing the corresponding adaptive unit cost. Zero passes leave unit cost undefined.

Per million tokens, the estimates use $1 for fresh input, $4 for output, $1.25 for cache writes and $0.10 for reads. The next table prices reads at $1. There was no provider bill. All available tool-turn charges count. The tools themselves and local matching have zero provider fees. Grading, probes, hardware, time and electricity are excluded.

### Full-price cache reads

| Client · setup · round | Known spend | Known failed spend | Setup share | USD per pass |
|---|---:|---:|---:|---:|---:|
| Codex · Learn · 1 | $0.11442100 | $0.11442100 | $0.00000000 | Undefined |
| Codex · Learn · 2 | $0.11475200 | $0.11475200 | $0.00000000 | Undefined |
| Codex · Learn · Both | $0.22917300 | $0.22917300 | $0.00000000 | Undefined |
| Claude Code · Learn · 1 | $0.10691900 | $0.07559200 | $0.00000000 | Unknown |
| Claude Code · Learn · 2 | $0.10691900 | $0.07559200 | $0.00000000 | Unknown |
| Claude Code · Learn · Both | $0.21383800 | $0.15118400 | $0.00000000 | Unknown |

## Session outcomes

A working file passes all ten tests. Verification requires a successful public check after the last save. Both and a delivered reply are required for a pass. The observed status describes the session, independently of grading.

| Client · setup · round | Repair | Status | Working file | Verified | Passed | Known tokens | Known spend | Missing |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Codex · Learn · 1 | code-en | complete | 0 | 0 | 0 | 36,315 | $0.01509150 | 0 |
| Codex · Learn · 1 | code-es | complete | 0 | 0 | 0 | 35,696 | $0.01435850 | 0 |
| Codex · Learn · 1 | code-fr | complete | 0 | 0 | 0 | 35,801 | $0.01414280 | 0 |
| Claude Code · Learn · 1 | code-en | limit | 0 | 0 | 0 | 36,510 | $0.01457910 | 0 |
| Claude Code · Learn · 1 | code-es | tool-json | 0 | 0 | 0 | 30,067 | $0.01452250 | 1 |
| Claude Code · Learn · 1 | code-fr | complete | 1 | 1 | 1 | 29,119 | $0.01097170 | 0 |
| Claude Code · Learn · 2 | code-fr | complete | 1 | 1 | 1 | 29,119 | $0.01097170 | 0 |
| Claude Code · Learn · 2 | code-es | tool-json | 0 | 0 | 0 | 30,067 | $0.01452250 | 1 |
| Claude Code · Learn · 2 | code-en | limit | 0 | 0 | 0 | 36,510 | $0.01457910 | 0 |
| Codex · Learn · 2 | code-fr | complete | 0 | 0 | 0 | 35,948 | $0.01448180 | 0 |
| Codex · Learn · 2 | code-es | complete | 0 | 0 | 0 | 35,758 | $0.01458550 | 0 |
| Codex · Learn · 2 | code-en | complete | 0 | 0 | 0 | 36,218 | $0.01473410 | 0 |
