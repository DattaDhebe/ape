# Does a second suite catch incorrect repairs before the agent leaves?

Freeze these fixtures and the installed reporter before running the comparison. This is a test of **feedback on identical code**. It does not measure how a model reacts to that feedback.

## Inputs

Use three fresh JavaScript projects. The requests describe a studio calendar in English, a catalogue parser in Spanish and parcel status counts in French. Each has its own developer-provided focused suite (two cases), public regression suite (three cases), independent suite (four cases with additional input variations), starting implementation and reference implementation. The fixture author checked the starting and reference versions when creating the projects.

A different author saw only the request, starting implementation and two focused cases for each project when writing four candidate revisions. These are synthetic edits, deliberately including incomplete fixes and regressions. Neither author trains a selector. Do not adjust any suite or edit after seeing the results. Retain misses. These projects and edits are ineligible as fresh tasks for a later agent trial.

## Comparison

Use Node 24.22.3 on Windows for the report. Run all six revisions per language once, then repeat all 18 unchanged to check reproducibility. Do not count the duplicate runs as additional evidence. Retain per-language counts and separate authored edits from the six starting and reference controls. Use the Node spec renderer without color for ordinary output.

1. Run the original two focused tests.
2. Run both public suites together without APE. This separates the benefit of the additional tests from the behavior of the reporter.
3. Run the unchanged Node arguments from the installed npm test script with APE. Run the extra suite only after a full focused pass. Require the exit status to agree with the combined public tests and the regression marker to appear exactly once per focused pass. Treat any infrastructure discrepancy as an invalid run.
4. Only then copy in the independent suite and grade the same file. Remove it before the next revision. Count a false pass when the public check passes and the independent check fails. Count a false rejection for the reverse. Show all outcomes. A passing independent check is limited to the behaviors it exercises.

## Output size and release rule

Compare the normalized test output with the focused command and with running both suites. Count UTF-8 bytes and, for the published report, tokens with `js-tiktoken` 1.0.21 using `o200k_base`. Normalize temporary directory names, file URLs, timing, ANSI color and line endings as specified in `run.mjs`. Include failure text. Exclude npm banners, shell wrappers, setup output and independent grading. Show the cost in extra output of surfacing more failures, including any cases where APE increases the total.

There are no agent or provider calls, no measured spend, no model accuracy result and no inference about savings per successful task. Reuse volume and cache prices do not apply to this deterministic check. Ship only as an explicit project-owner option if the installed verdict agrees with the full public checks on every revision, no independent pass is lost against the focused checks and at least one false pass is caught. Never switch on by default from this evidence.
