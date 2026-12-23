# First screen for automatic document selection

**Stopped before inference.** The [selector](../../../profiles/reference.mjs) found three of nine requested documents. It missed every writing task. The [design](DESIGN.md) required at least five matches with at least one in each document workload.

| Sample | Requested | Selected correctly | Missed | Wrong document | Unwanted on controls |
| --- | ---: | ---: | ---: | ---: | ---: |
| Independent path cases | 8 | 5 | 3 | 0 | — |
| Independent title cases | 8 | 4 | 4 | 0 | — |
| Independent negative controls | 0 | 0 | 0 | 0 | 0/32 |
| Extraction projects | 3 | 2 | 1 | 0 | 0/1 |
| Classification projects | 3 | 1 | 2 | 0 | 0/1 |
| Writing projects | 3 | 0 | 3 | 0 | 0/1 |
| Repairs | 0 | 0 | 0 | 0 | 0/6 |

The [frozen screen](https://github.com/DattaDhebe/ape/tree/862be7f6f0c6e78354d2388437970e308a3d1e5b/eval/agent/inline) used preapproved synthetic snapshots. We supplied two documents per project, including distractors. Approval was external to the request. No cost or answer accuracy can be inferred because none of the planned 216 sessions ran. This selector stays out of project setup.

Run `node eval/agent/inline/audit.mjs` to recount the held-out selections and `node --test test/reference.test.mjs` for independent development checks.
