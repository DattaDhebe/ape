# Did the agent save a source change?

Local qwen3:4b-instruct repair sessions, both rounds. The public ledger counts saved source changes per session. It has no first-save timestamp or call index. A session with no save may still have attempted an edit.

## All starts

Delivery requires a completed response, a working change and a passing test receipt after the last save. Incomplete usage counts as a failed delivery.

| Client | Setup | Starts | Complete | Exit | Limit | Invalid | Unmetered | Delivered | Failed |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | baseline | 16 | 11 | 0 | 1 | 4 | 0 | 0 | 16 |
| Codex | nearby | 16 | 9 | 0 | 5 | 1 | 1 | 0 | 16 |
| Codex | both | 32 | 20 | 0 | 6 | 5 | 1 | 0 | 32 |
| Claude Code | baseline | 16 | 11 | 0 | 2 | 0 | 3 | 3 | 13 |
| Claude Code | nearby | 16 | 12 | 0 | 0 | 0 | 4 | 3 | 13 |
| Claude Code | both | 32 | 23 | 0 | 2 | 0 | 7 | 6 | 26 |

## Fully metered sessions

The remaining tables exclude sessions marked unmetered. The grader checks the final saved source against three public and eight independent cases. A receipt covers only the public cases. Hint and receipt columns count sessions.

| Client | Setup | Metered | No save | Saved | Hinted | Failed grade | Working | Receipt | Working without receipt |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | baseline | 16 | 13 | 3 | 0 | 3 | 0 | 0 | 0 |
| Codex | nearby | 15 | 12 | 3 | 2 | 3 | 0 | 0 | 0 |
| Codex | both | 31 | 25 | 6 | 2 | 6 | 0 | 0 | 0 |
| Claude Code | baseline | 13 | 3 | 10 | 0 | 6 | 4 | 3 | 1 |
| Claude Code | nearby | 12 | 3 | 9 | 9 | 5 | 4 | 3 | 1 |
| Claude Code | both | 25 | 6 | 19 | 9 | 11 | 8 | 6 | 2 |

The last column counts completed responses without a save whose final call recorded exactly 1024 output tokens. Reaching that ceiling alone cannot establish truncation or explain a failure.

| Client | Setup | Complete | Complete without save | Of those, at ceiling |
|---|---|---:|---:|---:|
| Codex | baseline | 11 | 10 | 4 |
| Codex | nearby | 9 | 8 | 6 |
| Codex | both | 20 | 18 | 10 |
| Claude Code | baseline | 11 | 3 | 0 |
| Claude Code | nearby | 12 | 3 | 0 |
| Claude Code | both | 23 | 6 | 0 |

## Usage in sessions without a save

Calls and tokens show no-save usage / all fully metered usage. Each share uses the corresponding fully metered total. These figures cannot establish a bill, avoidable spend or savings.

Estimated prices per million tokens are $1 for fresh input, $4 for output, $1.25 for cache writes and $0.1 for cache reads. Full pricing uses $1 for cache reads.

| Client | Setup | Calls | Tokens | No save USD | Total USD | Share | No save USD (full) | Total USD (full) | Share (full) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex | baseline | 73/93 | 536,207/678,976 | $0.1305617 | $0.1613524 | 80.9% | $0.5864990 | $0.7362400 | 79.7% |
| Codex | nearby | 77/98 | 576,301/726,250 | $0.1482937 | $0.1779913 | 83.3% | $0.6373420 | $0.7926490 | 80.4% |
| Codex | both | 150/191 | 1,112,508/1,405,226 | $0.2788554 | $0.3393437 | 82.2% | $1.2238410 | $1.5288890 | 80.0% |
| Claude Code | baseline | 21/91 | 75,018/323,962 | $0.0329202 | $0.1417444 | 23.2% | $0.0877230 | $0.3773410 | 23.2% |
| Claude Code | nearby | 21/73 | 75,018/253,995 | $0.0329202 | $0.1150641 | 28.6% | $0.0877230 | $0.2953890 | 29.7% |
| Claude Code | both | 42/164 | 150,036/577,957 | $0.0658404 | $0.2568085 | 25.6% | $0.1754460 | $0.6727300 | 26.1% |
