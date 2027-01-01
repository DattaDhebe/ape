# Does the third call need more room?

[Diagnostic design](plan.json) · [All charge records](evidence.json) · [Original study](../row-hook/results.md)

These are separate development runs on two retired repair tasks. Every session started cold. Only the third call could use the extra output allowance. All other calls kept the 512-token cap. Neither setup installed a hook.

The new sessions issued 77 calls. 77 had final counters covering 308,872 tokens. 13 of 16 sessions delivered verified repairs. No original charge was replaced.

| Client | Task | Round | Openings | Third output at 512 | Third output at 2,048 | Reproduced in pair |
|---|---|---:|---|---:|---:|---|
| Claude Code | code-es | 1 | Matched | 310 | 310 | No |
| Claude Code | code-en | 1 | Matched | 161 | 161 | No |
| Codex | code-es | 1 | Matched | 265 | 233 | No |
| Codex | code-en | 1 | Matched | 145 | 197 | No |
| Codex | code-en | 2 | Matched | 142 | 168 | No |
| Codex | code-es | 2 | Matched | 234 | 258 | No |
| Claude Code | code-en | 2 | Matched | 161 | 161 | No |
| Claude Code | code-es | 2 | Matched | 310 | 310 | No |

Both rounds must show a tool argument JSON error without a charge at 512 and a metered third response above 512 and below 2,048 at the higher allowance. Each pair must match at opening and start with successful file listing and reading. A positive result would show a possible failure mechanism. It could never recover missing usage.

## Every attempt in order

The output columns show tokens generated on calls one and two. Tool order covers the first two actions. A pass requires a nonempty completion, a changed file passing ten tests and a successful check after the final edit. The token column includes fresh input, cache reads, cache writes and output. Unknown usage prevents a total.

| Client | Task | Round | Third cap | First tools | First outputs | Calls | Tokens | Outcome | Working file | Checked | Passed |
|---|---|---:|---:|---|---|---:|---:|---|---|---|---|
| Claude Code | code-es | 1 | 512 | list_files → read_file | 56 / 94 | 5 | 12,718 | complete | Yes | Yes | Yes |
| Claude Code | code-es | 1 | 2048 | list_files → read_file | 56 / 94 | 5 | 12,718 | complete | Yes | Yes | Yes |
| Claude Code | code-en | 1 | 512 | list_files → read_file | 53 / 60 | 5 | 11,859 | complete | Yes | Yes | Yes |
| Claude Code | code-en | 1 | 2048 | list_files → read_file | 53 / 60 | 5 | 11,859 | complete | Yes | Yes | Yes |
| Codex | code-es | 1 | 512 | list_files → read_file | 56 / 69 | 4 | 22,789 | complete | Yes | No | No |
| Codex | code-es | 1 | 2048 | list_files → read_file | 56 / 69 | 5 | 28,700 | complete | Yes | Yes | Yes |
| Codex | code-en | 1 | 512 | list_files → read_file | 71 / 51 | 5 | 28,293 | complete | Yes | Yes | Yes |
| Codex | code-en | 1 | 2048 | list_files → read_file | 71 / 51 | 5 | 28,419 | complete | Yes | Yes | Yes |
| Codex | code-en | 2 | 2048 | list_files → read_file | 71 / 51 | 4 | 22,358 | complete | Yes | No | No |
| Codex | code-en | 2 | 512 | list_files → read_file | 71 / 51 | 5 | 28,288 | complete | Yes | Yes | Yes |
| Codex | code-es | 2 | 2048 | list_files → read_file | 56 / 69 | 5 | 28,971 | complete | Yes | Yes | Yes |
| Codex | code-es | 2 | 512 | list_files → read_file | 56 / 69 | 4 | 22,746 | complete | Yes | No | No |
| Claude Code | code-en | 2 | 2048 | list_files → read_file | 53 / 60 | 5 | 11,859 | complete | Yes | Yes | Yes |
| Claude Code | code-en | 2 | 512 | list_files → read_file | 53 / 60 | 5 | 11,859 | complete | Yes | Yes | Yes |
| Claude Code | code-es | 2 | 2048 | list_files → read_file | 56 / 94 | 5 | 12,718 | complete | Yes | Yes | Yes |
| Claude Code | code-es | 2 | 512 | list_files → read_file | 56 / 94 | 5 | 12,718 | complete | Yes | Yes | Yes |

## Comparison with the earlier failure

In the earlier Claude Code Spanish repair, the first two actions were list_files → read_file with 64 / 63 output tokens. 0 of 4 new attempts matched those counts and actions. Identical counts alone cannot establish identical content. The original cause remains unverified.
