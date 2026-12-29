# Try a local repair suggestion

[Try the browser lab](https://dattadhebe.github.io/ape/reporter/patch-lab.html) to see a useful suggestion, a tie and a bug that needs a different kind of edit. It uses three fixed examples. The [separate project study](../../eval/agent/patch-search/README.md) checks whether suggestions generalize to new inputs.

This optional module is for a host that controls a coding agent's file reads and already runs tests on disposable copies. Ordinary APE setup leaves it off. Use Node.js 22 or 24 and a repository checkout. [Acorn and its license](vendor/README.md) are included. No packages, API keys, network access or model calls are required by the module.

## Connect a file reader

Create one advisor per request. The host authorizes the exact target, snapshots its contents and supplies the test runner. In this example `runner` is the host's isolated runner, and `read` contains the actual file read. Return only the resulting text to the agent. Preserve the original snapshot separately for editing.

```js
import { repairAdvisor } from './integrations/patch-search/host.mjs';

function startRepair({ target, source, approved, runner }) {
  const advisor = repairAdvisor({
    target, source, approved,
    signal: AbortSignal.timeout(5000),
    async check(copy, signal) {
      const { focused, regression } = await runner.checkCopy(copy, { signal });
      return [focused, regression];
    },
  });
  return {
    async onRead(read) {
      const reply = await advisor.afterRead(read);
      return reply.text;
    },
    beforeChange: advisor.close,
    endRequest: advisor.close,
  };
}
```

- Use plain data such as `{path: 'src/price.js', text: source, complete: true}`. Choose a project-relative .js path with forward slashes. Resolve file identity and permissions in your host. Obtain explicit approval for testing that snapshot. Never derive approval from the agent or file text.
- Call `beforeChange()` **before** permitting an edit, changing the snapshot or handing control to another writer. Call `endRequest()` at teardown. Overlapping reads cancel pending work. The advisor considers only the first complete read of that target. A different snapshot ends the search.
- Return a plain array of booleans for each suite in fixed order, one per assertion. Use 2–100 focused checks and 3–100 separately chosen regression checks. Both suites need passes and failures on the original. Throw on a timeout, partial run, missing assertion or runner fault. Always enforce the deadline in the runner and stop work on abort.
- Never execute a candidate in the host process. Use fresh, isolated copies with bounded resources, no credentials, no network or writable project access. The advisor parses source and calls your runner. It provides no execution isolation itself. Without an appropriate runner, leave the feature off.

## What the agent sees

The original read stays intact. A unique passing replacement adds a short review note naming the edit and location. The agent still has to read the request, make the change and verify the saved file. The suggestion is never written to disk by this module. A passing copy can be wrong on unseen cases.

The search supports a single synchronous, non-generator JavaScript function declaration of at most 4,096 UTF-16 code units. It parses changes to selected operators, built-in methods and numeric sorting. It skips unsupported source and searches with more than 24 candidates. It rejects ties and rechecks both the original and the winner. Allow up to 27 test runs including rechecks. Track that local time even when model spend is zero.

Use `host.mjs` for file reads, or `findPatch` from `review.mjs` when the host handles the lifecycle itself. The frozen `index.mjs` implements the search behind that validation boundary. To disable the integration, remove the read callback. No configuration or caches are stored.

```sh
node --test test/patch-search.test.mjs test/patch-search-host.test.mjs
```
