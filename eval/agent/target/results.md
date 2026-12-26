# Word targets and first-attempt cost

[Study design and conclusions](README.md) · [Interactive results](https://dattadhebe.github.io/ape/length/target.html#results) · [Anonymous observations](evidence.json)

Each of the four setups got the same 24 requests twice per client. Baseline uses native instructions. Short uses the concise role. Fixed adds a general reminder to Short. Target adds a calculated reminder to Short on two selected requests. Each answer has one call and no retry, so first and eventual pass counts coincide.

Prices are estimated USD per million tokens at $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. Full prices charge $1 for all input. Local Ollama issued no bill. Setup over 200 uses and tool fees add $0. Hardware, power and independent review time are excluded. Cost per pass includes failed calls. Savings use unrounded costs per pass. A negative number indicates an increase.

Bounded covers the nine writing requests with a mandatory length. Selected is the subset of two where the detector fired. Both are diagnostics. In range counts only the length requirement. Passing a writing task also requires all four rubric criteria. Gains and losses count the same requests passing only under the new or old setup.

A dash indicates an undefined price or an inapplicable metric. Missing charges, zero passes or opposite savings directions across rounds make a comparison inconclusive. The 30% and 50% checks require both prices, both rounds, pooled results and no lost matched pass. The checks describe individual rows only. The detector failed the independent screen, so Target stays disabled regardless of the estimates.

## Codex

### Did more drafts meet the length requirement?

| Setup | Round | Writing passes | Four criteria met | Too short | Within range | Too long | Missing draft | Within range and correct | Selected passes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | both | 2/24 | 16/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| baseline | 1 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| baseline | 2 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| short | both | 4/24 | 16/24 | 15 | 3/18 | 0 | 0 | 2/18 | 0/4 |
| short | 1 | 2/12 | 8/12 | 7 | 2/9 | 0 | 0 | 1/9 | 0/2 |
| short | 2 | 2/12 | 8/12 | 8 | 1/9 | 0 | 0 | 1/9 | 0/2 |
| fixed | both | 2/24 | 16/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| fixed | 1 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| fixed | 2 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| target | both | 4/24 | 16/24 | 14 | 4/18 | 0 | 0 | 2/18 | 0/4 |
| target | 1 | 2/12 | 8/12 | 7 | 2/9 | 0 | 0 | 1/9 | 0/2 |
| target | 2 | 2/12 | 8/12 | 7 | 2/9 | 0 | 0 | 1/9 | 0/2 |

### Estimated costs, including failed attempts

| Setup | Round | Passes | Calls | Unknown | Fresh | Reads | Writes | Output | Discounted spend | Per pass | Full spend | Per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | both | 14/48 | 48 | 0 | 14180 | 219196 | 0 | 2535 | $0.0462396 | $0.0033028 | $0.2435160 | $0.0173940 |
| baseline | 1 | 7/24 | 24 | 0 | 7090 | 109598 | 0 | 1253 | $0.0230618 | $0.0032945 | $0.1217000 | $0.0173857 |
| baseline | 2 | 7/24 | 24 | 0 | 7090 | 109598 | 0 | 1282 | $0.0231778 | $0.0033111 | $0.1218160 | $0.0174023 |
| short | both | 16/48 | 48 | 0 | 7320 | 61416 | 0 | 2556 | $0.0236856 | $0.0014804 | $0.0789600 | $0.0049350 |
| short | 1 | 8/24 | 24 | 0 | 3660 | 30708 | 0 | 1289 | $0.0118868 | $0.0014858 | $0.0395240 | $0.0049405 |
| short | 2 | 8/24 | 24 | 0 | 3660 | 30708 | 0 | 1267 | $0.0117988 | $0.0014748 | $0.0394360 | $0.0049295 |
| fixed | both | 16/48 | 48 | 0 | 7432 | 63992 | 0 | 2332 | $0.0231592 | $0.0014475 | $0.0807520 | $0.0050470 |
| fixed | 1 | 8/24 | 24 | 0 | 3716 | 31996 | 0 | 1167 | $0.0115836 | $0.0014479 | $0.0403800 | $0.0050475 |
| fixed | 2 | 8/24 | 24 | 0 | 3716 | 31996 | 0 | 1165 | $0.0115756 | $0.0014470 | $0.0403720 | $0.0050465 |
| target | both | 16/48 | 48 | 0 | 12304 | 56664 | 0 | 2613 | $0.0284224 | $0.0017764 | $0.0794200 | $0.0049638 |
| target | 1 | 8/24 | 24 | 0 | 6152 | 28332 | 0 | 1315 | $0.0142452 | $0.0017806 | $0.0397440 | $0.0049680 |
| target | 2 | 8/24 | 24 | 0 | 6152 | 28332 | 0 | 1298 | $0.0141772 | $0.0017721 | $0.0396760 | $0.0049595 |

### baseline → short

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 7/24 → 8/24 | 7/24 → 8/24 | 14/48 → 16/48 | 4 | 2 | $0.0033028 → $0.0014804 | 55.2% | $0.0173940 → $0.0049350 | 71.6% | lost pass |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 2/4 | 3/4 → 2/4 | 6/8 → 4/8 | 0 | 2 | $0.0009813 → $0.0007860 | 19.9% | $0.0066993 → $0.0031890 | 52.4% | lost pass, below 30% |
| classification | 3/4 → 4/4 | 3/4 → 4/4 | 6/8 → 8/8 | 2 | 0 | $0.0007829 → $0.0002442 | 68.8% | $0.0065013 → $0.0014460 | 77.8% | ≥50% |
| writing | 1/12 → 2/12 | 1/12 → 2/12 | 2/24 → 4/24 | 2 | 0 | $0.0110539 → $0.0028642 | 74.1% | $0.0603730 → $0.0097735 | 83.8% | ≥50% |
| bounded | 0/9 → 1/9 | 0/9 → 1/9 | 0/18 → 2/18 | 2 | 0 | — → $0.0038055 | — | — → $0.0146190 | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 2 | 1 | 54.9% | 71.6% |
| all | 2 | 2 | 1 | 55.5% | 71.7% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 1 | 19.9% | 52.4% |
| extraction | 2 | 0 | 1 | 19.9% | 52.4% |
| classification | 1 | 1 | 0 | 68.8% | 77.8% |
| classification | 2 | 1 | 0 | 68.8% | 77.8% |
| writing | 1 | 1 | 0 | 71.0% | 83.8% |
| writing | 2 | 1 | 0 | 76.1% | 83.8% |
| bounded | 1 | 1 | 0 | — | — |
| bounded | 2 | 1 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### baseline → fixed

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 7/24 → 8/24 | 7/24 → 8/24 | 14/48 → 16/48 | 2 | 0 | $0.0033028 → $0.0014475 | 56.2% | $0.0173940 → $0.0050470 | 71.0% | ≥50% |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0009813 → $0.0005315 | 45.8% | $0.0066993 → $0.0022007 | 67.2% | ≥30% |
| classification | 3/4 → 4/4 | 3/4 → 4/4 | 6/8 → 8/8 | 2 | 0 | $0.0007829 → $0.0002498 | 68.1% | $0.0065013 → $0.0015020 | 76.9% | ≥50% |
| writing | 1/12 → 1/12 | 1/12 → 1/12 | 2/24 → 2/24 | 0 | 0 | $0.0110539 → $0.0055848 | 49.5% | $0.0603730 → $0.0199830 | 66.9% | ≥30% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 1 | 0 | 56.1% | 71.0% |
| all | 2 | 1 | 0 | 56.3% | 71.0% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 0 | 45.8% | 67.2% |
| extraction | 2 | 0 | 0 | 45.8% | 67.2% |
| classification | 1 | 1 | 0 | 68.1% | 76.9% |
| classification | 2 | 1 | 0 | 68.1% | 76.9% |
| writing | 1 | 0 | 0 | 43.9% | 66.9% |
| writing | 2 | 0 | 0 | 53.2% | 66.9% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### baseline → target

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 7/24 → 8/24 | 7/24 → 8/24 | 14/48 → 16/48 | 4 | 2 | $0.0033028 → $0.0017764 | 46.2% | $0.0173940 → $0.0049638 | 71.5% | lost pass |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 2/4 | 3/4 → 2/4 | 6/8 → 4/8 | 0 | 2 | $0.0009813 → $0.0007860 | 19.9% | $0.0066993 → $0.0031890 | 52.4% | lost pass, below 30% |
| classification | 3/4 → 4/4 | 3/4 → 4/4 | 6/8 → 8/8 | 2 | 0 | $0.0007829 → $0.0002442 | 68.8% | $0.0065013 → $0.0014460 | 77.8% | ≥50% |
| writing | 1/12 → 2/12 | 1/12 → 2/12 | 2/24 → 4/24 | 2 | 0 | $0.0110539 → $0.0040484 | 63.4% | $0.0603730 → $0.0098885 | 83.6% | ≥50% |
| bounded | 0/9 → 1/9 | 0/9 → 1/9 | 0/18 → 2/18 | 2 | 0 | — → $0.0061739 | — | — → $0.0148490 | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 2 | 1 | 46.0% | 71.4% |
| all | 2 | 2 | 1 | 46.5% | 71.5% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 1 | 19.9% | 52.4% |
| extraction | 2 | 0 | 1 | 19.9% | 52.4% |
| classification | 1 | 1 | 0 | 68.8% | 77.8% |
| classification | 2 | 1 | 0 | 68.8% | 77.8% |
| writing | 1 | 1 | 0 | 57.7% | 83.6% |
| writing | 2 | 1 | 0 | 67.2% | 83.6% |
| bounded | 1 | 1 | 0 | — | — |
| bounded | 2 | 1 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### short → fixed

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 8/24 | 8/24 → 8/24 | 16/48 → 16/48 | 2 | 2 | $0.0014804 → $0.0014475 | 2.2% | $0.0049350 → $0.0050470 | -2.3% | lost pass, below 30% |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 2/4 → 3/4 | 2/4 → 3/4 | 4/8 → 6/8 | 2 | 0 | $0.0007860 → $0.0005315 | 32.4% | $0.0031890 → $0.0022007 | 31.0% | ≥30% |
| classification | 4/4 → 4/4 | 4/4 → 4/4 | 8/8 → 8/8 | 0 | 0 | $0.0002442 → $0.0002498 | -2.3% | $0.0014460 → $0.0015020 | -3.9% | below 30% |
| writing | 2/12 → 1/12 | 2/12 → 1/12 | 4/24 → 2/24 | 0 | 2 | $0.0028642 → $0.0055848 | -95.0% | $0.0097735 → $0.0199830 | -104.5% | lost pass, below 30% |
| bounded | 1/9 → 0/9 | 1/9 → 0/9 | 2/18 → 0/18 | 0 | 2 | $0.0038055 → — | — | $0.0146190 → — | — | zero passes, lost pass |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 1 | 1 | 2.6% | -2.2% |
| all | 2 | 1 | 1 | 1.9% | -2.4% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 1 | 0 | 32.4% | 31.0% |
| extraction | 2 | 1 | 0 | 32.4% | 31.0% |
| classification | 1 | 0 | 0 | -2.3% | -3.9% |
| classification | 2 | 0 | 0 | -2.3% | -3.9% |
| writing | 1 | 0 | 1 | -93.4% | -104.5% |
| writing | 2 | 0 | 1 | -96.3% | -104.5% |
| bounded | 1 | 0 | 1 | — | — |
| bounded | 2 | 0 | 1 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### short → target

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 8/24 | 8/24 → 8/24 | 16/48 → 16/48 | 0 | 0 | $0.0014804 → $0.0017764 | -20.0% | $0.0049350 → $0.0049638 | -0.6% | below 30% |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 2/4 → 2/4 | 2/4 → 2/4 | 4/8 → 4/8 | 0 | 0 | $0.0007860 → $0.0007860 | 0.0% | $0.0031890 → $0.0031890 | 0.0% | below 30% |
| classification | 4/4 → 4/4 | 4/4 → 4/4 | 8/8 → 8/8 | 0 | 0 | $0.0002442 → $0.0002442 | 0.0% | $0.0014460 → $0.0014460 | 0.0% | below 30% |
| writing | 2/12 → 2/12 | 2/12 → 2/12 | 4/24 → 4/24 | 0 | 0 | $0.0028642 → $0.0040484 | -41.3% | $0.0097735 → $0.0098885 | -1.2% | below 30% |
| bounded | 1/9 → 1/9 | 1/9 → 1/9 | 2/18 → 2/18 | 0 | 0 | $0.0038055 → $0.0061739 | -62.2% | $0.0146190 → $0.0148490 | -1.6% | below 30% |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 0 | 0 | -19.8% | -0.6% |
| all | 2 | 0 | 0 | -20.2% | -0.6% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 0 | 0.0% | 0.0% |
| extraction | 2 | 0 | 0 | 0.0% | 0.0% |
| classification | 1 | 0 | 0 | 0.0% | 0.0% |
| classification | 2 | 0 | 0 | 0.0% | 0.0% |
| writing | 1 | 0 | 0 | -46.0% | -1.1% |
| writing | 2 | 0 | 0 | -37.6% | -1.2% |
| bounded | 1 | 0 | 0 | -61.9% | -1.5% |
| bounded | 2 | 0 | 0 | -62.6% | -1.6% |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

## Claude Code

### Did more drafts meet the length requirement?

| Setup | Round | Writing passes | Four criteria met | Too short | Within range | Too long | Missing draft | Within range and correct | Selected passes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | both | 5/24 | 23/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| baseline | 1 | 2/12 | 11/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| baseline | 2 | 3/12 | 12/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| short | both | 6/24 | 20/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| short | 1 | 3/12 | 10/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| short | 2 | 3/12 | 10/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| fixed | both | 2/24 | 16/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| fixed | 1 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| fixed | 2 | 1/12 | 8/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| target | both | 6/24 | 20/24 | 18 | 0/18 | 0 | 0 | 0/18 | 0/4 |
| target | 1 | 3/12 | 10/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |
| target | 2 | 3/12 | 10/12 | 9 | 0/9 | 0 | 0 | 0/9 | 0/2 |

### Estimated costs, including failed attempts

| Setup | Round | Passes | Calls | Unknown | Fresh | Reads | Writes | Output | Discounted spend | Per pass | Full spend | Per pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | both | 16/48 | 48 | 0 | 67818 | 8388 | 0 | 2970 | $0.0805368 | $0.0050336 | $0.0880860 | $0.0055054 |
| baseline | 1 | 8/24 | 24 | 0 | 33909 | 4194 | 0 | 1384 | $0.0398644 | $0.0049831 | $0.0436390 | $0.0054549 |
| baseline | 2 | 8/24 | 24 | 0 | 33909 | 4194 | 0 | 1586 | $0.0406724 | $0.0050840 | $0.0444470 | $0.0055559 |
| short | both | 16/48 | 48 | 0 | 27372 | 2610 | 0 | 2262 | $0.0366810 | $0.0022926 | $0.0390300 | $0.0024394 |
| short | 1 | 8/24 | 24 | 0 | 13686 | 1305 | 0 | 1127 | $0.0183245 | $0.0022906 | $0.0194990 | $0.0024374 |
| short | 2 | 8/24 | 24 | 0 | 13686 | 1305 | 0 | 1135 | $0.0183565 | $0.0022946 | $0.0195310 | $0.0024414 |
| fixed | both | 12/48 | 48 | 0 | 29724 | 2946 | 0 | 2120 | $0.0384986 | $0.0032082 | $0.0411500 | $0.0034292 |
| fixed | 1 | 6/24 | 24 | 0 | 14862 | 1473 | 0 | 1061 | $0.0192533 | $0.0032089 | $0.0205790 | $0.0034298 |
| fixed | 2 | 6/24 | 24 | 0 | 14862 | 1473 | 0 | 1059 | $0.0192453 | $0.0032075 | $0.0205710 | $0.0034285 |
| target | both | 16/48 | 48 | 0 | 27604 | 2610 | 0 | 2222 | $0.0367530 | $0.0022971 | $0.0391020 | $0.0024439 |
| target | 1 | 8/24 | 24 | 0 | 13802 | 1305 | 0 | 1107 | $0.0183605 | $0.0022951 | $0.0195350 | $0.0024419 |
| target | 2 | 8/24 | 24 | 0 | 13802 | 1305 | 0 | 1115 | $0.0183925 | $0.0022991 | $0.0195670 | $0.0024459 |

### baseline → short

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 8/24 | 8/24 → 8/24 | 16/48 → 16/48 | 2 | 2 | $0.0050336 → $0.0022926 | 54.5% | $0.0055054 → $0.0024394 | 55.7% | lost pass |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 2/4 | 2/4 → 2/4 | 5/8 → 4/8 | 1 | 2 | $0.0027813 → $0.0015656 | 43.7% | $0.0028124 → $0.0016045 | 42.9% | lost pass |
| classification | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0022624 → $0.0008304 | 63.3% | $0.0022887 → $0.0008567 | 62.6% | ≥50% |
| writing | 2/12 → 3/12 | 3/12 → 3/12 | 5/24 → 6/24 | 1 | 0 | $0.0073756 → $0.0028645 | 61.2% | $0.0085740 → $0.0031410 | 63.4% | ≥50% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 1 | 1 | 54.0% | 55.3% |
| all | 2 | 1 | 1 | 54.9% | 56.1% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 1 | 32.7% | 31.8% |
| extraction | 2 | 1 | 1 | 54.8% | 54.2% |
| classification | 1 | 0 | 0 | 62.3% | 61.6% |
| classification | 2 | 0 | 0 | 64.2% | 63.5% |
| writing | 1 | 1 | 0 | 68.4% | 70.6% |
| writing | 2 | 0 | 0 | 54.2% | 56.1% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### baseline → fixed

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 6/24 | 8/24 → 6/24 | 16/48 → 12/48 | 1 | 5 | $0.0050336 → $0.0032082 | 36.3% | $0.0055054 → $0.0034292 | 37.7% | lost pass |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 2/4 | 2/4 → 2/4 | 5/8 → 4/8 | 1 | 2 | $0.0027813 → $0.0016776 | 39.7% | $0.0028124 → $0.0017165 | 39.0% | lost pass, below 30% |
| classification | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0022624 → $0.0009051 | 60.0% | $0.0022887 → $0.0009313 | 59.3% | ≥50% |
| writing | 2/12 → 1/12 | 3/12 → 1/12 | 5/24 → 2/24 | 0 | 3 | $0.0073756 → $0.0090417 | -22.6% | $0.0085740 → $0.0099970 | -16.6% | opposite signs, lost pass, below 30% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 0 | 2 | 35.6% | 37.1% |
| all | 2 | 1 | 3 | 36.9% | 38.3% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 1 | 27.9% | 27.1% |
| extraction | 2 | 1 | 1 | 51.5% | 51.0% |
| classification | 1 | 0 | 0 | 58.9% | 58.2% |
| classification | 2 | 0 | 0 | 61.0% | 60.3% |
| writing | 1 | 0 | 1 | 0.7% | 6.8% |
| writing | 2 | 0 | 2 | -45.4% | -40.1% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### baseline → target

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 8/24 | 8/24 → 8/24 | 16/48 → 16/48 | 2 | 2 | $0.0050336 → $0.0022971 | 54.4% | $0.0055054 → $0.0024439 | 55.6% | lost pass |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 3/4 → 2/4 | 2/4 → 2/4 | 5/8 → 4/8 | 1 | 2 | $0.0027813 → $0.0015656 | 43.7% | $0.0028124 → $0.0016045 | 42.9% | lost pass |
| classification | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0022624 → $0.0008304 | 63.3% | $0.0022887 → $0.0008567 | 62.6% | ≥50% |
| writing | 2/12 → 3/12 | 3/12 → 3/12 | 5/24 → 6/24 | 1 | 0 | $0.0073756 → $0.0028766 | 61.0% | $0.0085740 → $0.0031530 | 63.2% | ≥50% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 1 | 1 | 53.9% | 55.2% |
| all | 2 | 1 | 1 | 54.8% | 56.0% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 1 | 32.7% | 31.8% |
| extraction | 2 | 1 | 1 | 54.8% | 54.2% |
| classification | 1 | 0 | 0 | 62.3% | 61.6% |
| classification | 2 | 0 | 0 | 64.2% | 63.5% |
| writing | 1 | 1 | 0 | 68.2% | 70.5% |
| writing | 2 | 0 | 0 | 54.0% | 56.0% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### short → fixed

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 6/24 | 8/24 → 6/24 | 16/48 → 12/48 | 0 | 4 | $0.0022926 → $0.0032082 | -39.9% | $0.0024394 → $0.0034292 | -40.6% | lost pass, below 30% |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 2/4 → 2/4 | 2/4 → 2/4 | 4/8 → 4/8 | 0 | 0 | $0.0015656 → $0.0016776 | -7.2% | $0.0016045 → $0.0017165 | -7.0% | below 30% |
| classification | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0008304 → $0.0009051 | -9.0% | $0.0008567 → $0.0009313 | -8.7% | below 30% |
| writing | 3/12 → 1/12 | 3/12 → 1/12 | 6/24 → 2/24 | 0 | 4 | $0.0028645 → $0.0090417 | -215.6% | $0.0031410 → $0.0099970 | -218.3% | lost pass, below 30% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 0 | 2 | -40.1% | -40.7% |
| all | 2 | 0 | 2 | -39.8% | -40.4% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 0 | -7.2% | -7.0% |
| extraction | 2 | 0 | 0 | -7.2% | -7.0% |
| classification | 1 | 0 | 0 | -9.0% | -8.7% |
| classification | 2 | 0 | 0 | -9.0% | -8.7% |
| writing | 1 | 0 | 2 | -214.0% | -217.3% |
| writing | 2 | 0 | 2 | -217.3% | -219.2% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>

### short → target

| Workload | Passes in round 1 | Round 2 | Both | Gained | Lost | Discounted per pass | Savings | Full per pass | Savings | All comparisons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 8/24 → 8/24 | 8/24 → 8/24 | 16/48 → 16/48 | 0 | 0 | $0.0022926 → $0.0022971 | -0.2% | $0.0024394 → $0.0024439 | -0.2% | below 30% |
| code | 0/4 → 0/4 | 0/4 → 0/4 | 0/8 → 0/8 | 0 | 0 | — → — | — | — → — | — | zero passes |
| extraction | 2/4 → 2/4 | 2/4 → 2/4 | 4/8 → 4/8 | 0 | 0 | $0.0015656 → $0.0015656 | 0.0% | $0.0016045 → $0.0016045 | 0.0% | below 30% |
| classification | 3/4 → 3/4 | 3/4 → 3/4 | 6/8 → 6/8 | 0 | 0 | $0.0008304 → $0.0008304 | 0.0% | $0.0008567 → $0.0008567 | 0.0% | below 30% |
| writing | 3/12 → 3/12 | 3/12 → 3/12 | 6/24 → 6/24 | 0 | 0 | $0.0028645 → $0.0028766 | -0.4% | $0.0031410 → $0.0031530 | -0.4% | below 30% |
| bounded | 0/9 → 0/9 | 0/9 → 0/9 | 0/18 → 0/18 | 0 | 0 | — → — | — | — → — | — | zero passes |
| selected | 0/2 → 0/2 | 0/2 → 0/2 | 0/4 → 0/4 | 0 | 0 | — → — | — | — → — | — | zero passes |

<details>
<summary>Both prices, gains and losses in each round</summary>

| Workload | Round | Gained | Lost | Discounted savings | Full savings |
| --- | --- | --- | --- | --- | --- |
| all | 1 | 0 | 0 | -0.2% | -0.2% |
| all | 2 | 0 | 0 | -0.2% | -0.2% |
| code | 1 | 0 | 0 | — | — |
| code | 2 | 0 | 0 | — | — |
| extraction | 1 | 0 | 0 | 0.0% | 0.0% |
| extraction | 2 | 0 | 0 | 0.0% | 0.0% |
| classification | 1 | 0 | 0 | 0.0% | 0.0% |
| classification | 2 | 0 | 0 | 0.0% | 0.0% |
| writing | 1 | 0 | 0 | -0.4% | -0.4% |
| writing | 2 | 0 | 0 | -0.4% | -0.4% |
| bounded | 1 | 0 | 0 | — | — |
| bounded | 2 | 0 | 0 | — | — |
| selected | 1 | 0 | 0 | — | — |
| selected | 2 | 0 | 0 | — | — |

</details>
