# Interrupted collection and supplemental observations

The [original study](plan.json) stopped during attempt 92. It required resumption at a complete pair of blocks. The partial block ends after the fifth verified charge for Claude Code Standard, repeat 1, `suite-code-02`. There was no terminal result. The first 91 sessions have outcomes. No session from the second repeat has started.

## Rules for the remaining observations

- Preserve the original ledgers privately, including every earlier charge. Count the interrupted attempt as failed. Use the frozen verifier’s `unmetered` and `no-final` fields to indicate missing final accounting. We cannot tell whether another call reached the provider. The partial cost is a lower bound.
- The original run remains incomplete. Work in a separate copy of the frozen checkout and retain its original 3 complete blocks. Copy the interrupted prefix there as `.agent-local/trials/interruption.local.jsonl`. Do not reissue any of the 92 existing attempts.
- Use [supplement.mjs](supplement.mjs) to measure just the four unstarted Claude Standard requests in the first repeat, in their original order, starting a new cold server. The preceding process held its input fingerprints in memory. For each of the four, compare against a new Selector preflight without inference. These checks cannot establish pairing to the original four Selector runs.
- Treat **every** Claude Code first-repeat and pooled comparison as inconclusive. The four supplemental attempts are descriptive. Record no savings for an affected workload with unknown spend. Preserve all failed outcomes and prices. No result from this combined dataset can enable the selector.
- At the second-repeat boundary use the unchanged collector for the remaining four whole blocks. In each new pair, use one fixture path and compare both actual initial inputs. Keep all tasks, versions, policies, prices, scoring and run limits unchanged. Report both repeats separately and disclose the interruption alongside every pooled comparison.

Use the ordinary [collection protocol](plan.json) for new experiments. The supplement applies only to this interruption.
