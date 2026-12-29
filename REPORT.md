# When the rate cutoff is unreachable

At 166 in the club example, a single wins the match but leaves the chasing side below the rival on NRR. A six changes both teams' rates. Checking only the target, or treating a team's current rate as fixed while it bowls, loses this distinction.

## World Cup reconstruction

The [ICC preview](https://www.icc-cricket.com/tournaments/cricketworldcup/news/pakistan-eye-all-time-great-triumph-with-semi-final-spot-on-the-line) describes the need to pass New Zealand on NRR. The [2023 playing conditions, 16.10.5](https://images.icc-cricket.com/image/upload/prd/k936mhklwra6fykotsp5.pdf#page=32) specify aggregate rates and the full quota when all out. [MCC Law 16.6](https://www.lords.org/getattachment/8c96a135-beff-4a46-b5c6-2a02a7245386/Laws-of-Cricket-2017-Code-4th-Edition-%282026#page=47) explains when a chase ends and when a boundary earns its full allowance. Only this scoring subset is implemented.

The [tournament review pack, p. 8](https://images.icc-cricket.com/image/upload/prd/qwvclbu3fdykkryklhou.pdf#page=8) gives the cumulative figures. Convert overs as six times the whole part plus the ball digit. [Match 44](https://www.icc-cricket.com/tournaments/cricketworldcup?references=CRICKET_MATCH%3A102766) ended with England 337/9 in 50 overs and Pakistan all out for 244 in 43.3 overs. Remove 244 off **300** credited balls and 337 off 300 from Pakistan's final totals. This preserves the earlier tournament adjustments without trying to recompute rain results.

| Ledger | Runs for / balls | Against / balls | Calculated NRR |
|---|---:|---:|---:|
| Pakistan after 9 | 2328 / 2438 | 2385 / 2414 | −0.199 |
| Pakistan after 8 | 2084 / 2138 | 2048 / 2114 | +0.036 |
| New Zealand after 9 | 2315 / 2268 | 2279 / 2541 | +0.743 |

The indexed review table pairs Pakistan's final aggregates with +0.036. That number fits the [pre-match standings](https://www.bssnews.net/icc-cricket-world-cup-2023/157605). The recomputed final figure agrees with the [ICC group table](https://images.icc-cricket.com/image/upload/prd/ce2jtvxse0bzlj9trdic.pdf#page=29) and [Pakistan Cricket Board](https://www.pcb.com.pk/icc-world-cup-2023/points-table/1336.html). This is a source inconsistency. No rounded league-table value is used as input.

Run `node cli.mjs plan examples/cup.json`. Score 338 has an arithmetic cutoff at ball 40. Even 343 has only 44 balls, enough for at most 264 runs under the model. This conditional impossibility excludes wides and no-balls. As a separate cross-check, replacing 337 with 150 gives a cutoff of 22 balls (3.4 overs) at 151, matching the [AFP scenario](https://www.thedailystar.net/sports/sports-special/icc-cricket-world-cup-2023/news/pakistan-need-least-287-run-win-over-england-semi-spot-3465901). That arithmetic cutoff also fails the six-per-ball test.

## Model and construction

Let a ledger be (F,B,A,C). Define R = 6(FC−AB)/(BC). For first innings score P, quota Q and winning finish S at absolute ball t, add (S,t,P,Q) to the chasing ledger. Add (P,Q,S,t) to a playing rival and nothing to a fixed one. The rate gap strictly decreases with t since S is positive, the chasing rate falls and the rival rate cannot fall. Binary search with integer cross-products finds each last positive ball. Keep the reduced fractions at that ball and the next, when present. Equality fails. A deadline can already be in the past.

Let H be the target and r the current runs. S ranges from H to H+5. Reserve a winning stroke L, requiring 0 ≤ S−r−L < H−r. For S above target, only 4 and 6 can finish. Every ordering of the nonnegative prefix scoring S−r−L then stays below target. These disjoint cases cover every allowed path once. Dot balls inserted before victory make every ball from the earliest feasible finish through the cutoff attainable for that score.

For n prefix balls, count score p by coefficient p of (1+x+x²+x³+x⁴+x⁶)ⁿ. The implementation rolls one coefficient array truncated below H−r. Conditioning on the first stroke gives counts and costs for each next choice. The one-ball finish needs no prefix. For k sixes the remaining balls can make every integer from zero to 4(n−k). On reachable p the smallest k is max(0, ceil((p−4n)/2)). Construct the prefix with those sixes, then fours, a remainder and dots. The last stroke is appended separately. A zero count is essential because the bound alone does not guarantee 6k ≤ p.

Each row presents a minimum-six path at its latest ball. The global path chooses fewest sixes, latest among those, then lowest score. The overall latest can be later. For example, in the club fixture change previous runs for to 418 and chase runs to 133. Zero sixes work until ball 110, while the absolute latest is 112.

core.mjs exports solve, comparison, cutoff and advance. The CLI and browser share formats.mjs. Rate comparisons and counts use BigInt, small indexes use bounded integers. The solve needs O(Q min(H−r,6Q) + log Q) arithmetic operations including the six binary searches, and linear working storage. BigInt costs grow with the digit count. Inputs are trusted historical ledgers, with no attempt to infer missing prior innings. A path is an ordered string of credited future scores. Real deliveries do not have equal chances. No field trial or predictive model is claimed.

## Validation

The 23 tests include the two reconstructed rate checkpoints, a tied rate, overshoot, impossible prefixes, corrupted output, CLI failures and 400 seeded next-ball consistency cases. The deliberately altered [report](evidence/damaged.json) changes 356 to 355. Run `node cli.mjs verify examples/club.json evidence/damaged.json` and expect exit 1. Verification regenerates bytes. For independent checks, reference.py scans every cutoff with Python Fraction, runs a reverse dynamic program from the winning states and replays each witness. [608 cases](evidence/reference.txt) with seed 481923 include 386 also checked by full enumeration, 208 infeasible and 20 requiring overshoot. All 18 injected corruptions were caught.

The [paired experiment](evidence/benchmark.json) uses xorshift32 seed 1397247828. Six groups of 120 cover comfortable, mixed, last-over, high scoring, deliberately missing prefixes and engineered near ties. Each group has equal numbers of fixed and playing rivals. The five methods run in all 120 orders per group on one JS thread with 30 warmups, no timeout and identical inputs. An independent forward bitset checks every earliest and latest finish outside the timing. 435 of 720 cases have a solution.

| Method | False yes | False no | Too early | Exact latest or both infeasible | p50 / p95 ms |
|---|---:|---:|---:|---:|---:|
| Rate at target only | 74 | 97 | 75 | 474 | 0.0011 / 0.0029 |
| Target with six-per-ball cap | 0 | 157 | 15 | 548 | 0.0011 / 0.0035 |
| Six scores with cap | 120 | 0 | 0 | 600 | 0.0043 / 0.0135 |
| Reachability with rates rounded to three places | 0 | 68 | 1 | 651 | 0.0049 / 0.0975 |
| Full solver vs exact bitset | 0 | 0 | 0 | 720 | 0.0537 / 0.4474 |

No method reported a later deadline when both said yes. Only the full solver returns counts, witnesses, next-shot breakdowns and rational comparisons. It costs more time. The six-score cap matched all 600 cases outside the engineered prefix group. All 68 false negatives from rounding came from the near-tie group. All methods agreed on the comfortable group. These are stress-test frequencies.

Two examples in the JSON explain the errors. At 171 chasing 177 with two balls left, reaching 182 requires a five before a six. Starting with a six ends the match too soon. In roundedTie the two rates both display −0.359, yet a six to 192 wins the comparison by 95441/462764624.

On Linux x86-64, AMD EPYC 9V74, Node 24.22.3, a 300-ball chase of 1800 had one path and took 71.019 ms. A target of 720 had a 231-digit count and took 31.450 ms. Whole benchmark peak RSS was 56,116 KiB. The script fails at 3 s per stress solve or 384 MiB peak. Times vary by machine and run.

[Chromium testing](evidence/browser.txt) covers the project subpath, byte comparison, four viewport sizes, two languages, keyboard, terminal states, undo, invalid edits, import, independent download checks, reload and large counts. Review found that a grid rule could expose stale controls after a win. Terminal states now discard the old report and hide its controls, with a regression test. [Twelve axe scans](evidence/axe.txt) found no violations under WCAG 2/2.1 A and AA tags. Computed contrast checks on unresolved nodes reached a minimum of 6.21. These tests exclude physical devices, other engines and screen readers.

## Rights

Original code, illustration and synthetic examples use MIT. The sports case uses a few published numerical facts with the sources above. No third-party artwork, report text or sports logos are included. No endorsement is implied. No runtime packages. QA uses Playwright (Apache-2.0), greenlet (MIT and PSF terms), pyee (MIT), typing_extensions (PSF) and axe-core (MPL-2.0). Versions are in runtime.lock, requirements.txt and qa/package-lock.json.
