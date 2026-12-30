# Which tests are still failing?

[Interactive comparison](https://dattadhebe.github.io/ape/state/) · [Method](README.md) · [Attempt data](attempts.csv)

Each percentage compares estimated cost per success. Every row uses local Qwen3 4B Instruct. Compare each client with itself. Counts include failed replies, with one attempt per task and no retries.

| Client | First passes | Total tokens | Cost per pass at 10% reads | Change at 10% | Change at full price |
|---|---:|---:|---:|---:|---:|
| Codex | 0/16 → 2/16 | ≥ 94,544 → 88,880 | Undefined → $0.0112450 | Inconclusive | Inconclusive |
| Claude Code | 0/16 → 6/16 | 52,866 → 28,561 | Undefined → $0.0048820 | Inconclusive | Inconclusive |
| Pi | 0/16 → 16/16 | 38,979 → 12,536 | Undefined → $0.0008199 | Undefined | Undefined |
| Qwen Code | 0/16 → 13/16 | 80,509 → 54,703 | Undefined → $0.0042562 | Undefined | Undefined |
| OpenCode | 0/16 → 5/16 | 130,070 → 102,492 | Undefined → $0.0207240 | Undefined | Undefined |

The overview compares the original project to APE with state selection. Below, the middle setup isolates the guide. Original, installed and compact are three independent calls. The last two columns show savings or increases from the original. A zero-pass result has no unit price. A missing charge makes spending unknown. An unmatched comparison is inconclusive.

## Decisions

- **Codex** Conditions did not match, or usage was missing. Against original, 2 gained and 0 lost. Against installed, 2 gained and 0 lost.
- **Claude Code** Conditions did not match, or usage was missing. Against original, 6 gained and 0 lost. Against installed, 6 gained and 0 lost.
- **Pi** At least one round had no passes. Relative savings are inconclusive. The comparison uses the original setup. Against original, 16 gained and 0 lost. Against installed, 16 gained and 0 lost.
- **Qwen Code** At least one round had no passes. Relative savings are inconclusive. The comparison uses the original setup. Against original, 13 gained and 0 lost. Against installed, 13 gained and 0 lost.
- **OpenCode** At least one round had no passes. Relative savings are inconclusive. The comparison uses the original setup. Against original, 5 gained and 0 lost. Against installed, 5 gained and 0 lost.

## Codex

Two rounds of eight requests. Each language has two histories in each round.

| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | original | 0/16 | 50,130 / 41,868 / 0 / 2,546 | ≥ 94,544 | Unknown | Undefined | Undefined | — | — |
| All | installed | 0/16 | 38,235 / 69,554 / 0 / 4,669 | ≥ 112,458 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| All | compact | 2/16 | 13,640 / 74,900 / 0 / 340 | 88,880 | $0.0224900 | $0.0112450 | $0.0449500 | Inconclusive | Inconclusive |
| All · R1 | original | 0/8 | 26,897 / 15,704 / 0 / 786 | ≥ 43,387 | Unknown | Undefined | Undefined | — | — |
| All · R1 | installed | 0/8 | 20,035 / 37,450 / 0 / 3,271 | 60,756 | $0.0368640 | Undefined | Undefined | Inconclusive | Inconclusive |
| All · R1 | compact | 1/8 | 6,820 / 37,450 / 0 / 174 | 44,444 | $0.0112610 | $0.0112610 | $0.0449660 | Inconclusive | Inconclusive |
| All · R2 | original | 0/8 | 23,233 / 26,164 / 0 / 1,760 | ≥ 51,157 | Unknown | Undefined | Undefined | — | — |
| All · R2 | installed | 0/8 | 18,200 / 32,104 / 0 / 1,398 | ≥ 51,702 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| All · R2 | compact | 1/8 | 6,820 / 37,450 / 0 / 166 | 44,436 | $0.0112290 | $0.0112290 | $0.0449340 | Inconclusive | Inconclusive |
| en | original | 0/4 | 22,852 / 5,240 / 0 / 619 | 28,711 | $0.0258520 | Undefined | Undefined | — | — |
| en | installed | 0/4 | 12,514 / 16,050 / 0 / 721 | 29,285 | $0.0170030 | Undefined | Undefined | Undefined | Undefined |
| en | compact | 0/4 | 6,008 / 16,050 / 0 / 90 | 22,148 | $0.0079730 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | original | 0/2 | 14,042 / 4 / 0 / 300 | 14,346 | $0.0152424 | Undefined | Undefined | — | — |
| en · R1 | installed | 0/2 | 8,932 / 5,350 / 0 / 284 | 14,566 | $0.0106030 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | compact | 0/2 | 5,679 / 5,350 / 0 / 45 | 11,074 | $0.0063940 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | original | 0/2 | 8,810 / 5,236 / 0 / 319 | 14,365 | $0.0106096 | Undefined | Undefined | — | — |
| en · R2 | installed | 0/2 | 3,582 / 10,700 / 0 / 437 | 14,719 | $0.0064000 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | compact | 0/2 | 329 / 10,700 / 0 / 45 | 11,074 | $0.0015790 | Undefined | Undefined | Undefined | Undefined |
| es | original | 0/4 | 3,652 / 10,464 / 0 / 201 | ≥ 14,317 | Unknown | Undefined | Undefined | — | — |
| es | installed | 0/4 | 7,476 / 21,400 / 0 / 1,340 | 30,216 | $0.0149760 | Undefined | Undefined | Inconclusive | Inconclusive |
| es | compact | 2/4 | 726 / 21,400 / 0 / 54 | 22,180 | $0.0030820 | $0.0015410 | $0.0111710 | Inconclusive | Inconclusive |
| es · R1 | original | 0/2 | 1,826 / 5,232 / 0 / 96 | ≥ 7,154 | Unknown | Undefined | Undefined | — | — |
| es · R1 | installed | 0/2 | 3,738 / 10,700 / 0 / 1,155 | 15,593 | $0.0094280 | Undefined | Undefined | Inconclusive | Inconclusive |
| es · R1 | compact | 1/2 | 363 / 10,700 / 0 / 27 | 11,090 | $0.0015410 | $0.0015410 | $0.0111710 | Inconclusive | Inconclusive |
| es · R2 | original | 0/2 | 1,826 / 5,232 / 0 / 105 | ≥ 7,163 | Unknown | Undefined | Undefined | — | — |
| es · R2 | installed | 0/2 | 3,738 / 10,700 / 0 / 185 | 14,623 | $0.0055480 | Undefined | Undefined | Inconclusive | Inconclusive |
| es · R2 | compact | 1/2 | 363 / 10,700 / 0 / 27 | 11,090 | $0.0015410 | $0.0015410 | $0.0111710 | Inconclusive | Inconclusive |
| fr | original | 0/4 | 13,168 / 15,700 / 0 / 425 | 29,293 | $0.0164380 | Undefined | Undefined | — | — |
| fr | installed | 0/4 | 13,286 / 16,054 / 0 / 1,005 | 30,345 | $0.0189114 | Undefined | Undefined | Undefined | Undefined |
| fr | compact | 0/4 | 790 / 21,400 / 0 / 122 | 22,312 | $0.0034180 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | original | 0/2 | 9,198 / 5,236 / 0 / 144 | 14,578 | $0.0102976 | Undefined | Undefined | — | — |
| fr · R1 | installed | 0/2 | 3,970 / 10,700 / 0 / 692 | 15,362 | $0.0078080 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | compact | 0/2 | 395 / 10,700 / 0 / 68 | 11,163 | $0.0017370 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | original | 0/2 | 3,970 / 10,464 / 0 / 281 | 14,715 | $0.0061404 | Undefined | Undefined | — | — |
| fr · R2 | installed | 0/2 | 9,316 / 5,354 / 0 / 313 | 14,983 | $0.0111034 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | compact | 0/2 | 395 / 10,700 / 0 / 54 | 11,149 | $0.0016810 | Undefined | Undefined | Undefined | Undefined |
| ja | original | 0/4 | 10,458 / 10,464 / 0 / 1,301 | ≥ 22,223 | Unknown | Undefined | Undefined | — | — |
| ja | installed | 0/4 | 4,959 / 16,050 / 0 / 1,603 | ≥ 22,612 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| ja | compact | 0/4 | 6,116 / 16,050 / 0 / 74 | 22,240 | $0.0080170 | Undefined | Undefined | Inconclusive | Inconclusive |
| ja · R1 | original | 0/2 | 1,831 / 5,232 / 0 / 246 | ≥ 7,309 | Unknown | Undefined | Undefined | — | — |
| ja · R1 | installed | 0/2 | 3,395 / 10,700 / 0 / 1,140 | 15,235 | $0.0090250 | Undefined | Undefined | Inconclusive | Inconclusive |
| ja · R1 | compact | 0/2 | 383 / 10,700 / 0 / 34 | 11,117 | $0.0015890 | Undefined | Undefined | Inconclusive | Inconclusive |
| ja · R2 | original | 0/2 | 8,627 / 5,232 / 0 / 1,055 | 14,914 | $0.0133702 | Undefined | Undefined | — | — |
| ja · R2 | installed | 0/2 | 1,564 / 5,350 / 0 / 463 | ≥ 7,377 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| ja · R2 | compact | 0/2 | 5,733 / 5,350 / 0 / 40 | 11,123 | $0.0064280 | Undefined | Undefined | Inconclusive | Inconclusive |

## Claude Code

Two rounds of eight requests. Each language has two histories in each round.

| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | original | 0/16 | 51,288 / 298 / 0 / 1,280 | 52,866 | $0.0564378 | Undefined | Undefined | — | — |
| All | installed | 0/16 | 47,515 / 238 / 0 / 1,125 | ≥ 48,878 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| All | compact | 6/16 | 27,930 / 298 / 0 / 333 | 28,561 | $0.0292918 | $0.0048820 | $0.0049267 | Inconclusive | Inconclusive |
| All · R1 | original | 0/8 | 25,644 / 149 / 0 / 601 | 26,394 | $0.0280629 | Undefined | Undefined | — | — |
| All · R1 | installed | 0/8 | 23,789 / 128 / 0 / 557 | ≥ 24,474 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| All · R1 | compact | 3/8 | 13,965 / 149 / 0 / 167 | 14,281 | $0.0146479 | $0.0048826 | $0.0049273 | Inconclusive | Inconclusive |
| All · R2 | original | 0/8 | 25,644 / 149 / 0 / 679 | 26,472 | $0.0283749 | Undefined | Undefined | — | — |
| All · R2 | installed | 0/8 | 23,726 / 110 / 0 / 568 | ≥ 24,404 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| All · R2 | compact | 3/8 | 13,965 / 149 / 0 / 166 | 14,280 | $0.0146439 | $0.0048813 | $0.0049260 | Inconclusive | Inconclusive |
| en | original | 0/4 | 12,653 / 65 / 0 / 344 | 13,062 | $0.0140355 | Undefined | Undefined | — | — |
| en | installed | 0/4 | 13,439 / 47 / 0 / 314 | 13,800 | $0.0146997 | Undefined | Undefined | Undefined | Undefined |
| en | compact | 2/4 | 6,915 / 65 / 0 / 68 | 7,048 | $0.0071935 | $0.0035968 | $0.0036260 | Undefined | Undefined |
| en · R1 | original | 0/2 | 6,337 / 22 / 0 / 172 | 6,531 | $0.0070272 | Undefined | Undefined | — | — |
| en · R1 | installed | 0/2 | 6,721 / 22 / 0 / 150 | 6,893 | $0.0073232 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | compact | 1/2 | 3,468 / 22 / 0 / 34 | 3,524 | $0.0036062 | $0.0036062 | $0.0036260 | Undefined | Undefined |
| en · R2 | original | 0/2 | 6,316 / 43 / 0 / 172 | 6,531 | $0.0070083 | Undefined | Undefined | — | — |
| en · R2 | installed | 0/2 | 6,718 / 25 / 0 / 164 | 6,907 | $0.0073765 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | compact | 1/2 | 3,447 / 43 / 0 / 34 | 3,524 | $0.0035873 | $0.0035873 | $0.0036260 | Undefined | Undefined |
| es | original | 0/4 | 12,947 / 85 / 0 / 336 | 13,368 | $0.0142995 | Undefined | Undefined | — | — |
| es | installed | 0/4 | 10,243 / 64 / 0 / 261 | ≥ 10,568 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| es | compact | 2/4 | 6,965 / 85 / 0 / 54 | 7,104 | $0.0071895 | $0.0035947 | $0.0036330 | Inconclusive | Inconclusive |
| es · R1 | original | 0/2 | 6,473 / 43 / 0 / 168 | 6,684 | $0.0071493 | Undefined | Undefined | — | — |
| es · R1 | installed | 0/2 | 6,857 / 43 / 0 / 174 | 7,074 | $0.0075573 | Undefined | Undefined | Undefined | Undefined |
| es · R1 | compact | 1/2 | 3,482 / 43 / 0 / 27 | 3,552 | $0.0035943 | $0.0035943 | $0.0036330 | Undefined | Undefined |
| es · R2 | original | 0/2 | 6,474 / 42 / 0 / 168 | 6,684 | $0.0071502 | Undefined | Undefined | — | — |
| es · R2 | installed | 0/2 | 3,386 / 21 / 0 / 87 | ≥ 3,494 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| es · R2 | compact | 1/2 | 3,483 / 42 / 0 / 27 | 3,552 | $0.0035952 | $0.0035952 | $0.0036330 | Inconclusive | Inconclusive |
| fr | original | 0/4 | 13,406 / 84 / 0 / 291 | 13,781 | $0.0145784 | Undefined | Undefined | — | — |
| fr | installed | 0/4 | 14,174 / 84 / 0 / 326 | 14,584 | $0.0154864 | Undefined | Undefined | Undefined | Undefined |
| fr | compact | 0/4 | 7,024 / 84 / 0 / 164 | 7,272 | $0.0076884 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | original | 0/2 | 6,703 / 42 / 0 / 134 | 6,879 | $0.0072432 | Undefined | Undefined | — | — |
| fr · R1 | installed | 0/2 | 7,087 / 42 / 0 / 173 | 7,302 | $0.0077832 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | compact | 0/2 | 3,512 / 42 / 0 / 82 | 3,636 | $0.0038442 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | original | 0/2 | 6,703 / 42 / 0 / 157 | 6,902 | $0.0073352 | Undefined | Undefined | — | — |
| fr · R2 | installed | 0/2 | 7,087 / 42 / 0 / 153 | 7,282 | $0.0077032 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | compact | 0/2 | 3,512 / 42 / 0 / 82 | 3,636 | $0.0038442 | Undefined | Undefined | Undefined | Undefined |
| ja | original | 0/4 | 12,282 / 64 / 0 / 309 | 12,655 | $0.0135244 | Undefined | Undefined | — | — |
| ja | installed | 0/4 | 9,659 / 43 / 0 / 224 | ≥ 9,926 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| ja | compact | 2/4 | 7,026 / 64 / 0 / 47 | 7,137 | $0.0072204 | $0.0036102 | $0.0036390 | Inconclusive | Inconclusive |
| ja · R1 | original | 0/2 | 6,131 / 42 / 0 / 127 | 6,300 | $0.0066432 | Undefined | Undefined | — | — |
| ja · R1 | installed | 0/2 | 3,124 / 21 / 0 / 60 | ≥ 3,205 | Unknown | Undefined | Undefined | Inconclusive | Inconclusive |
| ja · R1 | compact | 1/2 | 3,503 / 42 / 0 / 24 | 3,569 | $0.0036032 | $0.0036032 | $0.0036410 | Inconclusive | Inconclusive |
| ja · R2 | original | 0/2 | 6,151 / 22 / 0 / 182 | 6,355 | $0.0068812 | Undefined | Undefined | — | — |
| ja · R2 | installed | 0/2 | 6,535 / 22 / 0 / 164 | 6,721 | $0.0071932 | Undefined | Undefined | Undefined | Undefined |
| ja · R2 | compact | 1/2 | 3,523 / 22 / 0 / 23 | 3,568 | $0.0036172 | $0.0036172 | $0.0036370 | Undefined | Undefined |

## Pi

Two rounds of eight requests. Each language has two histories in each round.

| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | original | 0/16 | 37,432 / 0 / 0 / 1,547 | 38,979 | $0.0436200 | Undefined | Undefined | — | — |
| All | installed | 0/16 | 38,768 / 0 / 0 / 1,036 | 39,804 | $0.0429120 | Undefined | Undefined | Undefined | Undefined |
| All | compact | 16/16 | 12,342 / 0 / 0 / 194 | 12,536 | $0.0131180 | $0.0008199 | $0.0008199 | Undefined | Undefined |
| All · R1 | original | 0/8 | 18,711 / 0 / 0 / 770 | 19,481 | $0.0217910 | Undefined | Undefined | — | — |
| All · R1 | installed | 0/8 | 19,385 / 0 / 0 / 518 | 19,903 | $0.0214570 | Undefined | Undefined | Undefined | Undefined |
| All · R1 | compact | 8/8 | 6,166 / 0 / 0 / 97 | 6,263 | $0.0065540 | $0.0008192 | $0.0008192 | Undefined | Undefined |
| All · R2 | original | 0/8 | 18,721 / 0 / 0 / 777 | 19,498 | $0.0218290 | Undefined | Undefined | — | — |
| All · R2 | installed | 0/8 | 19,383 / 0 / 0 / 518 | 19,901 | $0.0214550 | Undefined | Undefined | Undefined | Undefined |
| All · R2 | compact | 8/8 | 6,176 / 0 / 0 / 97 | 6,273 | $0.0065640 | $0.0008205 | $0.0008205 | Undefined | Undefined |
| en | original | 0/4 | 9,176 / 0 / 0 / 246 | 9,422 | $0.0101600 | Undefined | Undefined | — | — |
| en | installed | 0/4 | 9,512 / 0 / 0 / 276 | 9,788 | $0.0106160 | Undefined | Undefined | Undefined | Undefined |
| en | compact | 4/4 | 3,010 / 0 / 0 / 50 | 3,060 | $0.0032100 | $0.0008025 | $0.0008025 | Undefined | Undefined |
| en · R1 | original | 0/2 | 4,586 / 0 / 0 / 123 | 4,709 | $0.0050780 | Undefined | Undefined | — | — |
| en · R1 | installed | 0/2 | 4,756 / 0 / 0 / 138 | 4,894 | $0.0053080 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | compact | 2/2 | 1,503 / 0 / 0 / 25 | 1,528 | $0.0016030 | $0.0008015 | $0.0008015 | Undefined | Undefined |
| en · R2 | original | 0/2 | 4,590 / 0 / 0 / 123 | 4,713 | $0.0050820 | Undefined | Undefined | — | — |
| en · R2 | installed | 0/2 | 4,756 / 0 / 0 / 138 | 4,894 | $0.0053080 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | compact | 2/2 | 1,507 / 0 / 0 / 25 | 1,532 | $0.0016070 | $0.0008035 | $0.0008035 | Undefined | Undefined |
| es | original | 0/4 | 9,494 / 0 / 0 / 524 | 10,018 | $0.0115900 | Undefined | Undefined | — | — |
| es | installed | 0/4 | 9,834 / 0 / 0 / 298 | 10,132 | $0.0110260 | Undefined | Undefined | Undefined | Undefined |
| es | compact | 4/4 | 3,080 / 0 / 0 / 50 | 3,130 | $0.0032800 | $0.0008200 | $0.0008200 | Undefined | Undefined |
| es · R1 | original | 0/2 | 4,746 / 0 / 0 / 262 | 5,008 | $0.0057940 | Undefined | Undefined | — | — |
| es · R1 | installed | 0/2 | 4,916 / 0 / 0 / 149 | 5,065 | $0.0055120 | Undefined | Undefined | Undefined | Undefined |
| es · R1 | compact | 2/2 | 1,539 / 0 / 0 / 25 | 1,564 | $0.0016390 | $0.0008195 | $0.0008195 | Undefined | Undefined |
| es · R2 | original | 0/2 | 4,748 / 0 / 0 / 262 | 5,010 | $0.0057960 | Undefined | Undefined | — | — |
| es · R2 | installed | 0/2 | 4,918 / 0 / 0 / 149 | 5,067 | $0.0055140 | Undefined | Undefined | Undefined | Undefined |
| es · R2 | compact | 2/2 | 1,541 / 0 / 0 / 25 | 1,566 | $0.0016410 | $0.0008205 | $0.0008205 | Undefined | Undefined |
| fr | original | 0/4 | 9,952 / 0 / 0 / 287 | 10,239 | $0.0111000 | Undefined | Undefined | — | — |
| fr | installed | 0/4 | 10,286 / 0 / 0 / 238 | 10,524 | $0.0112380 | Undefined | Undefined | Undefined | Undefined |
| fr | compact | 4/4 | 3,138 / 0 / 0 / 48 | 3,186 | $0.0033300 | $0.0008325 | $0.0008325 | Undefined | Undefined |
| fr · R1 | original | 0/2 | 4,976 / 0 / 0 / 140 | 5,116 | $0.0055360 | Undefined | Undefined | — | — |
| fr · R1 | installed | 0/2 | 5,144 / 0 / 0 / 119 | 5,263 | $0.0056200 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | compact | 2/2 | 1,569 / 0 / 0 / 24 | 1,593 | $0.0016650 | $0.0008325 | $0.0008325 | Undefined | Undefined |
| fr · R2 | original | 0/2 | 4,976 / 0 / 0 / 147 | 5,123 | $0.0055640 | Undefined | Undefined | — | — |
| fr · R2 | installed | 0/2 | 5,142 / 0 / 0 / 119 | 5,261 | $0.0056180 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | compact | 2/2 | 1,569 / 0 / 0 / 24 | 1,593 | $0.0016650 | $0.0008325 | $0.0008325 | Undefined | Undefined |
| ja | original | 0/4 | 8,810 / 0 / 0 / 490 | 9,300 | $0.0107700 | Undefined | Undefined | — | — |
| ja | installed | 0/4 | 9,136 / 0 / 0 / 224 | 9,360 | $0.0100320 | Undefined | Undefined | Undefined | Undefined |
| ja | compact | 4/4 | 3,114 / 0 / 0 / 46 | 3,160 | $0.0032980 | $0.0008245 | $0.0008245 | Undefined | Undefined |
| ja · R1 | original | 0/2 | 4,403 / 0 / 0 / 245 | 4,648 | $0.0053830 | Undefined | Undefined | — | — |
| ja · R1 | installed | 0/2 | 4,569 / 0 / 0 / 112 | 4,681 | $0.0050170 | Undefined | Undefined | Undefined | Undefined |
| ja · R1 | compact | 2/2 | 1,555 / 0 / 0 / 23 | 1,578 | $0.0016470 | $0.0008235 | $0.0008235 | Undefined | Undefined |
| ja · R2 | original | 0/2 | 4,407 / 0 / 0 / 245 | 4,652 | $0.0053870 | Undefined | Undefined | — | — |
| ja · R2 | installed | 0/2 | 4,567 / 0 / 0 / 112 | 4,679 | $0.0050150 | Undefined | Undefined | Undefined | Undefined |
| ja · R2 | compact | 2/2 | 1,559 / 0 / 0 / 23 | 1,582 | $0.0016510 | $0.0008255 | $0.0008255 | Undefined | Undefined |

## Qwen Code

Two rounds of eight requests. Each language has two histories in each round.

| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | original | 0/16 | 79,402 / 0 / 0 / 1,107 | 80,509 | $0.0838300 | Undefined | Undefined | — | — |
| All | installed | 0/16 | 80,928 / 0 / 0 / 1,288 | 82,216 | $0.0860800 | Undefined | Undefined | Undefined | Undefined |
| All | compact | 13/16 | 54,494 / 0 / 0 / 209 | 54,703 | $0.0553300 | $0.0042562 | $0.0042562 | Undefined | Undefined |
| All · R1 | original | 0/8 | 39,699 / 0 / 0 / 558 | 40,257 | $0.0419310 | Undefined | Undefined | — | — |
| All · R1 | installed | 0/8 | 40,469 / 0 / 0 / 730 | 41,199 | $0.0433890 | Undefined | Undefined | Undefined | Undefined |
| All · R1 | compact | 7/8 | 27,244 / 0 / 0 / 104 | 27,348 | $0.0276600 | $0.0039514 | $0.0039514 | Undefined | Undefined |
| All · R2 | original | 0/8 | 39,703 / 0 / 0 / 549 | 40,252 | $0.0418990 | Undefined | Undefined | — | — |
| All · R2 | installed | 0/8 | 40,459 / 0 / 0 / 558 | 41,017 | $0.0426910 | Undefined | Undefined | Undefined | Undefined |
| All · R2 | compact | 6/8 | 27,250 / 0 / 0 / 105 | 27,355 | $0.0276700 | $0.0046117 | $0.0046117 | Undefined | Undefined |
| en | original | 0/4 | 19,676 / 0 / 0 / 355 | 20,031 | $0.0210960 | Undefined | Undefined | — | — |
| en | installed | 0/4 | 20,052 / 0 / 0 / 364 | 20,416 | $0.0215080 | Undefined | Undefined | Undefined | Undefined |
| en | compact | 2/4 | 13,548 / 0 / 0 / 64 | 13,612 | $0.0138040 | $0.0069020 | $0.0069020 | Undefined | Undefined |
| en · R1 | original | 0/2 | 9,838 / 0 / 0 / 182 | 10,020 | $0.0105660 | Undefined | Undefined | — | — |
| en · R1 | installed | 0/2 | 10,026 / 0 / 0 / 182 | 10,208 | $0.0107540 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | compact | 1/2 | 6,773 / 0 / 0 / 32 | 6,805 | $0.0069010 | $0.0069010 | $0.0069010 | Undefined | Undefined |
| en · R2 | original | 0/2 | 9,838 / 0 / 0 / 173 | 10,011 | $0.0105300 | Undefined | Undefined | — | — |
| en · R2 | installed | 0/2 | 10,026 / 0 / 0 / 182 | 10,208 | $0.0107540 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | compact | 1/2 | 6,775 / 0 / 0 / 32 | 6,807 | $0.0069030 | $0.0069030 | $0.0069030 | Undefined | Undefined |
| es | original | 0/4 | 19,986 / 0 / 0 / 280 | 20,266 | $0.0211060 | Undefined | Undefined | — | — |
| es | installed | 0/4 | 20,368 / 0 / 0 / 296 | 20,664 | $0.0215520 | Undefined | Undefined | Undefined | Undefined |
| es | compact | 4/4 | 13,610 / 0 / 0 / 50 | 13,660 | $0.0138100 | $0.0034525 | $0.0034525 | Undefined | Undefined |
| es · R1 | original | 0/2 | 9,992 / 0 / 0 / 140 | 10,132 | $0.0105520 | Undefined | Undefined | — | — |
| es · R1 | installed | 0/2 | 10,186 / 0 / 0 / 156 | 10,342 | $0.0108100 | Undefined | Undefined | Undefined | Undefined |
| es · R1 | compact | 2/2 | 6,803 / 0 / 0 / 25 | 6,828 | $0.0069030 | $0.0034515 | $0.0034515 | Undefined | Undefined |
| es · R2 | original | 0/2 | 9,994 / 0 / 0 / 140 | 10,134 | $0.0105540 | Undefined | Undefined | — | — |
| es · R2 | installed | 0/2 | 10,182 / 0 / 0 / 140 | 10,322 | $0.0107420 | Undefined | Undefined | Undefined | Undefined |
| es · R2 | compact | 2/2 | 6,807 / 0 / 0 / 25 | 6,832 | $0.0069070 | $0.0034535 | $0.0034535 | Undefined | Undefined |
| fr | original | 0/4 | 20,448 / 0 / 0 / 248 | 20,696 | $0.0214400 | Undefined | Undefined | — | — |
| fr | installed | 0/4 | 20,828 / 0 / 0 / 271 | 21,099 | $0.0219120 | Undefined | Undefined | Undefined | Undefined |
| fr | compact | 3/4 | 13,680 / 0 / 0 / 49 | 13,729 | $0.0138760 | $0.0046253 | $0.0046253 | Undefined | Undefined |
| fr · R1 | original | 0/2 | 10,226 / 0 / 0 / 124 | 10,350 | $0.0107220 | Undefined | Undefined | — | — |
| fr · R1 | installed | 0/2 | 10,416 / 0 / 0 / 147 | 10,563 | $0.0110040 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | compact | 2/2 | 6,841 / 0 / 0 / 24 | 6,865 | $0.0069370 | $0.0034685 | $0.0034685 | Undefined | Undefined |
| fr · R2 | original | 0/2 | 10,222 / 0 / 0 / 124 | 10,346 | $0.0107180 | Undefined | Undefined | — | — |
| fr · R2 | installed | 0/2 | 10,412 / 0 / 0 / 124 | 10,536 | $0.0109080 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | compact | 1/2 | 6,839 / 0 / 0 / 25 | 6,864 | $0.0069390 | $0.0069390 | $0.0069390 | Undefined | Undefined |
| ja | original | 0/4 | 19,292 / 0 / 0 / 224 | 19,516 | $0.0201880 | Undefined | Undefined | — | — |
| ja | installed | 0/4 | 19,680 / 0 / 0 / 357 | 20,037 | $0.0211080 | Undefined | Undefined | Undefined | Undefined |
| ja | compact | 4/4 | 13,656 / 0 / 0 / 46 | 13,702 | $0.0138400 | $0.0034600 | $0.0034600 | Undefined | Undefined |
| ja · R1 | original | 0/2 | 9,643 / 0 / 0 / 112 | 9,755 | $0.0100910 | Undefined | Undefined | — | — |
| ja · R1 | installed | 0/2 | 9,841 / 0 / 0 / 245 | 10,086 | $0.0108210 | Undefined | Undefined | Undefined | Undefined |
| ja · R1 | compact | 2/2 | 6,827 / 0 / 0 / 23 | 6,850 | $0.0069190 | $0.0034595 | $0.0034595 | Undefined | Undefined |
| ja · R2 | original | 0/2 | 9,649 / 0 / 0 / 112 | 9,761 | $0.0100970 | Undefined | Undefined | — | — |
| ja · R2 | installed | 0/2 | 9,839 / 0 / 0 / 112 | 9,951 | $0.0102870 | Undefined | Undefined | Undefined | Undefined |
| ja · R2 | compact | 2/2 | 6,829 / 0 / 0 / 23 | 6,852 | $0.0069210 | $0.0034605 | $0.0034605 | Undefined | Undefined |

## OpenCode

Two rounds of eight requests. Each language has two histories in each round.

| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | original | 0/16 | 127,206 / 0 / 0 / 2,864 | 130,070 | $0.1386620 | Undefined | Undefined | — | — |
| All | installed | 0/16 | 128,550 / 0 / 0 / 2,508 | 131,058 | $0.1385820 | Undefined | Undefined | Undefined | Undefined |
| All | compact | 5/16 | 102,116 / 0 / 0 / 376 | 102,492 | $0.1036200 | $0.0207240 | $0.0207240 | Undefined | Undefined |
| All · R1 | original | 0/8 | 63,593 / 0 / 0 / 1,441 | 65,034 | $0.0693570 | Undefined | Undefined | — | — |
| All · R1 | installed | 0/8 | 64,285 / 0 / 0 / 1,299 | 65,584 | $0.0694810 | Undefined | Undefined | Undefined | Undefined |
| All · R1 | compact | 2/8 | 51,054 / 0 / 0 / 192 | 51,246 | $0.0518220 | $0.0259110 | $0.0259110 | Undefined | Undefined |
| All · R2 | original | 0/8 | 63,613 / 0 / 0 / 1,423 | 65,036 | $0.0693050 | Undefined | Undefined | — | — |
| All · R2 | installed | 0/8 | 64,265 / 0 / 0 / 1,209 | 65,474 | $0.0691010 | Undefined | Undefined | Undefined | Undefined |
| All · R2 | compact | 3/8 | 51,062 / 0 / 0 / 184 | 51,246 | $0.0517980 | $0.0172660 | $0.0172660 | Undefined | Undefined |
| en | original | 0/4 | 31,616 / 0 / 0 / 768 | 32,384 | $0.0346880 | Undefined | Undefined | — | — |
| en | installed | 0/4 | 31,976 / 0 / 0 / 768 | 32,744 | $0.0350480 | Undefined | Undefined | Undefined | Undefined |
| en | compact | 0/4 | 25,442 / 0 / 0 / 82 | 25,524 | $0.0257700 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | original | 0/2 | 15,808 / 0 / 0 / 384 | 16,192 | $0.0173440 | Undefined | Undefined | — | — |
| en · R1 | installed | 0/2 | 15,988 / 0 / 0 / 384 | 16,372 | $0.0175240 | Undefined | Undefined | Undefined | Undefined |
| en · R1 | compact | 0/2 | 12,719 / 0 / 0 / 41 | 12,760 | $0.0128830 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | original | 0/2 | 15,808 / 0 / 0 / 384 | 16,192 | $0.0173440 | Undefined | Undefined | — | — |
| en · R2 | installed | 0/2 | 15,988 / 0 / 0 / 384 | 16,372 | $0.0175240 | Undefined | Undefined | Undefined | Undefined |
| en · R2 | compact | 0/2 | 12,723 / 0 / 0 / 41 | 12,764 | $0.0128870 | Undefined | Undefined | Undefined | Undefined |
| es | original | 0/4 | 31,936 / 0 / 0 / 768 | 32,704 | $0.0350080 | Undefined | Undefined | — | — |
| es | installed | 0/4 | 32,268 / 0 / 0 / 650 | 32,918 | $0.0348680 | Undefined | Undefined | Undefined | Undefined |
| es | compact | 4/4 | 25,522 / 0 / 0 / 50 | 25,572 | $0.0257220 | $0.0064305 | $0.0064305 | Undefined | Undefined |
| es · R1 | original | 0/2 | 15,968 / 0 / 0 / 384 | 16,352 | $0.0175040 | Undefined | Undefined | — | — |
| es · R1 | installed | 0/2 | 16,140 / 0 / 0 / 370 | 16,510 | $0.0176200 | Undefined | Undefined | Undefined | Undefined |
| es · R1 | compact | 2/2 | 12,765 / 0 / 0 / 25 | 12,790 | $0.0128650 | $0.0064325 | $0.0064325 | Undefined | Undefined |
| es · R2 | original | 0/2 | 15,968 / 0 / 0 / 384 | 16,352 | $0.0175040 | Undefined | Undefined | — | — |
| es · R2 | installed | 0/2 | 16,128 / 0 / 0 / 280 | 16,408 | $0.0172480 | Undefined | Undefined | Undefined | Undefined |
| es · R2 | compact | 2/2 | 12,757 / 0 / 0 / 25 | 12,782 | $0.0128570 | $0.0064285 | $0.0064285 | Undefined | Undefined |
| fr | original | 0/4 | 32,404 / 0 / 0 / 560 | 32,964 | $0.0346440 | Undefined | Undefined | — | — |
| fr | installed | 0/4 | 32,720 / 0 / 0 / 578 | 33,298 | $0.0350320 | Undefined | Undefined | Undefined | Undefined |
| fr | compact | 0/4 | 25,586 / 0 / 0 / 183 | 25,769 | $0.0263180 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | original | 0/2 | 16,192 / 0 / 0 / 289 | 16,481 | $0.0173480 | Undefined | Undefined | — | — |
| fr · R1 | installed | 0/2 | 16,360 / 0 / 0 / 289 | 16,649 | $0.0175160 | Undefined | Undefined | Undefined | Undefined |
| fr · R1 | compact | 0/2 | 12,789 / 0 / 0 / 93 | 12,882 | $0.0131610 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | original | 0/2 | 16,212 / 0 / 0 / 271 | 16,483 | $0.0172960 | Undefined | Undefined | — | — |
| fr · R2 | installed | 0/2 | 16,360 / 0 / 0 / 289 | 16,649 | $0.0175160 | Undefined | Undefined | Undefined | Undefined |
| fr · R2 | compact | 0/2 | 12,797 / 0 / 0 / 90 | 12,887 | $0.0131570 | Undefined | Undefined | Undefined | Undefined |
| ja | original | 0/4 | 31,250 / 0 / 0 / 768 | 32,018 | $0.0343220 | Undefined | Undefined | — | — |
| ja | installed | 0/4 | 31,586 / 0 / 0 / 512 | 32,098 | $0.0336340 | Undefined | Undefined | Undefined | Undefined |
| ja | compact | 1/4 | 25,566 / 0 / 0 / 61 | 25,627 | $0.0258100 | $0.0258100 | $0.0258100 | Undefined | Undefined |
| ja · R1 | original | 0/2 | 15,625 / 0 / 0 / 384 | 16,009 | $0.0171610 | Undefined | Undefined | — | — |
| ja · R1 | installed | 0/2 | 15,797 / 0 / 0 / 256 | 16,053 | $0.0168210 | Undefined | Undefined | Undefined | Undefined |
| ja · R1 | compact | 0/2 | 12,781 / 0 / 0 / 33 | 12,814 | $0.0129130 | Undefined | Undefined | Undefined | Undefined |
| ja · R2 | original | 0/2 | 15,625 / 0 / 0 / 384 | 16,009 | $0.0171610 | Undefined | Undefined | — | — |
| ja · R2 | installed | 0/2 | 15,789 / 0 / 0 / 256 | 16,045 | $0.0168130 | Undefined | Undefined | Undefined | Undefined |
| ja · R2 | compact | 1/2 | 12,785 / 0 / 0 / 28 | 12,813 | $0.0128970 | $0.0128970 | $0.0128970 | Undefined | Undefined |
