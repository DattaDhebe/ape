# Can a local assistant answer a command lookup directly?

**No automatic interception.** On an [independent screen](questions.json) of 100 synthetic messages, the detector selected only 7 of the 40 eligible requests. It made no incorrect selections. The [frozen plan](plan.json) required at least half the eligible questions in each category and no wrong answers before an agent trial.

| Request | Correct direct answers | Deferred to agent |
| --- | ---: | ---: |
| Test command | 4 | 16 |
| Build command | 3 | 17 |
| Other | 0 | 60 |

The [previous experiment](../work/README.md) passed a verified command to a model as a hint. This experiment tested whether an application expecting just the command could return it locally. Many people ask what to type, refer to a script or mention the project root in another sentence. The strict grammar missed those variations. No one should infer cost savings from the seven matches.

The [experimental helper](../../../profiles/command-answer.mjs) requires a trusted host to opt in, enforce project permissions and confirm a fresh request with a command-only response contract. A caller supplies [in-memory command history](../../../profiles/work.mjs) and a fresh [project snapshot](../work/project.mjs). Only six fixed test or build commands from npm, pnpm and Yarn can be returned. A previous success is no guarantee that running the command again is safe or will pass. The helper never runs a command. It returns null on a miss so the host can keep the original request.

```sh
node eval/agent/commands/audit.mjs
node eval/agent/commands/audit.mjs fixture
```

The first command replays the same messages under three simulated managers. Count each question once. The second also creates a temporary npm project and observes four fixed Node version checks across two sessions. It verified that both commands were confirmed, same-session replays were rejected, and changes to a script, the lockfile or the environment invalidated earlier observations. The decisions on all 100 questions matched the simulated results. Only npm used real subprocesses. No user project scripts or inference services are involved.
