# One field, several stations

The driest six cans on the 24-point example change from **4, 3, 22, 21, 6, 24**
at normal delivery to **6, 4, 24, 5, 23, 18** when zone 3 loses 30%.
Holding the original six fixed overstates the protection a schedule provides.
The map recomputes the group for every scenario.

## Use and provenance

Queensland’s [Guidelines for Irrigation and Water Conservation, Appendix 9](https://www.rdmw.qld.gov.au/__data/assets/pdf_file/0010/1463779/efficient-irrigation-guideline.pdf)
discuss grid tests and adjustment of multiple station run times for matched
precipitation. [NMSU H-510](https://pubs.nmsu.edu/_h/H510/) treats cross-zone
overspray and low-quarter uniformity. The R package
[spreval](https://rdrr.io/github/glgrabow/spreval/man/overlap.html) can superimpose
adjacent lateral patterns. CatchBlend instead starts from separate passes at
the same coordinates and finds a whole-minute schedule under volume, wet-spot
and controller limits. It assumes the extra field measurements are practical.

Only the H-510 audit uses published observations. The original 24 mL readings
in [samples.mjs](samples.mjs) reproduce the reported 54% DU. Normalising by the
overall mean removes the common volume-to-depth factor. The schedule examples
and benchmark fields are synthetic. No growing-season or site performance was measured.

## Exact decision within the discrete model

Let D be the common test minutes, k one quarter of the cell count, d[i,j]
the catch in hundredths of a millimetre at cell i for station j, and t[j] its
integer run time. The model pays sum(flow[j] × t[j]) litres even when delivery
weakens. There is a single common loss percentage p. At most one station loses
up to p percent across its whole pattern. Less catch cannot improve the
lowest-quarter sum, so checking each endpoint suffices. Nominal delivery is the
worst wet case. The wet cap requires sum(d[i,j] × t[j]) ≤ ceiling × D at every cell.

For affected zone a compute

```text
r[i,a] = 100 × sum_j(d[i,j] × t[j]) − p × d[i,a] × t[a]
score  = min_a sum of the k smallest r[i,a]
mm     = score / (10000 × D × k)
```

Maximise score, then minimise litres, then take lexicographically smallest times.
The target is tested in raw units. Equal catch ties on the map use row order.
The mean over the driest quarter can mask a completely dry location. Check the
minimum point too. The DU ratio can move differently from the absolute depth.

### Search, audit and cost

- `core.mjs` counts affordable tuples by bounded knapsack before search. The product
  of this count, cells and stations cannot exceed 350 million. At most 61⁶ tuples
  exist and intermediate products for accepted inputs fit in exact JS integers.
  Counting takes O(zones × budget) time and O(budget) memory.
- Visit minutes in ascending order. Remaining water and each wet limit bound
  the next time because marginal depths are nonnegative. Keep the accumulated
  grid in place. A Fenwick tree stores the largest score already reached at or
  below a cost. A tie cannot improve that record because earlier tuples have
  lexicographic priority and the record costs no more.
- For a given loss and **any** subset of k points the subset sum bounds the
  objective from above. Cache up to 12 linear forms from rejected candidates.
  When a bound fails to beat the record, skip the remaining arithmetic. Otherwise
  find the k smallest values by insertion per scenario. A final scan keeps only
  strict score improvements with rising cost. Every in-between budget can use
  the last affordable entry. Adverse inputs still require enumeration. Per leaf
  cost is O(zones × cells × k + log budget) with the cache size fixed.
- `audit` rebuilds the full maps using a separate sorting path. `io.mjs` compares
  controls and generates portable CSV and JSON. The application runs the solver
  in a reusable worker. The site has no external assets, telemetry or control API.

## Comparisons

Every method uses the same field and hard limits. Equal time runs every station
as long as all can run together in the schedule, sequentially. Greedy repeatedly
adds one feasible minute with highest worst-score gain per litre, then highest
aggregate nominal gain per litre, then earliest zone. It continues through plateaus.
The nominal control solves the identical problem with loss set to zero and replays
the times under the original loss.

[120 trials](evidence/scores.json) use seed 2013127. They perturb the same four
patterns by 70–130% per reading, vary flow and time bounds, and draw budgets
250–649 L. Every tenth case has zero loss. The others have 10–70% loss.
These are related synthetic fields, not 120 independent sites. No method is
cut off early by elapsed time. The **matched** comparison limits CatchBlend to
each control’s actual litres, even if that control leaves water unused.

| Method | Mean litres | Worst dry mean, mm | Nominal dry mean, mm | Goals met | Matched wins by CatchBlend | Mean matched gain, mm |
|---|---:|---:|---:|---:|---:|---:|
| CatchBlend | 421.21 | 1.9470 | 2.5077 | 12 | — | — |
| Equal time | 361.74 | 1.5405 | 1.9889 | 4 | 118 | 0.1796 |
| Greedy | 403.03 | 1.8654 | 2.3558 | 11 | 41 | 0.0262 |
| Nominal optimum | 422.37 | 1.9229 | 2.5452 | 11 | 58 | 0.0189 |

Enumeration guarantees no loss on its own criterion. The gain can be slight
or zero. Most target requests in this stress set are unreachable. At trial 0
the greedy and nominal solutions both match the optimum. At trial 67 the
nominal solution gives 2.249 mm normally versus 2.209 for the robust solution.
With one station down 54%, the respective worst results are 1.288 and 1.447 mm.
The extra protection costs normal coverage. In the default field, the best
nominal schedule uses 690 L and yields 4.079 mm under stress, compared with
4.118 mm at 689 L. This difference may be smaller than field measurement error.

## Checks and counterexamples

[Independent Python checks](reference.py) use direct tuple enumeration and separate
HiGHS mixed integer programs. For any vector r, the sum of its k smallest entries
equals the maximum over h of k × h − sum(max(0,h−r[i])). A kth order statistic
attains the maximum. The MILP uses one threshold per failure, nonnegative deficit
variables and a common lower score to maximise. It checks feasibility after
rounding the integer minutes and compares primal and dual values with the replay.

- [Reference run](evidence/reference.json) matched all 151 default breakpoints and
  1,759 breakpoints over 120 small cases (23,369 raw tuples), including tie breaks.
  MILP matched the default, the 120 calibration cases and 24 more large cases.
  Maximum observed raw score discrepancy was zero. MILP checks the optimum
  score at the full budget only.
- In the tested SciPy 1.17.0 environment, enabling presolve reported infeasibility
  on four feasible inputs. Zero minutes is always feasible. [Case records](evidence/presolve.jsonl)
  retain the inputs, expected nonzero scores and solver messages. The cause has
  not been isolated. The primary checks disable presolve. Other versions may differ.
- [13 test groups](test.mjs) include inconsistent coverage assumptions, a dead
  spot, zero depth, tiny deficits, malformed input and controller tampering.
  Changing zone 3 from 17 to 20 minutes exceeds the budget by 47 L and breaches
  the wet cap. [The failed audit](evidence/rejected.json) records both.
- [Timings](evidence/times.json) used Node 24.22.3, Linux, one AMD EPYC 9V74 core,
  192 MiB JS old space and five warm runs per variant. Field median 7.63 ms
  with cached bounds versus 15.95 ms without. The 24-cell, five-zone stress
  case has 1,419,857 raw tuples and 1,263,491 feasible schedules. Median 122.18 ms
  versus 392.23 ms, cached maximum 143.11 ms, peak RSS 42,268 KiB. Both variants
  returned identical frontiers. Timings cover the optimiser and final audit only.
- Browser checks cover keyboard navigation, accessible names, grid inspection,
  reloading, edits, error recovery and downloads in Chromium at 320, 390, 768
  and 1366 pixels. Review corrections included showing all violation categories,
  preserving custom data across examples and reporting positive sub-display
  deficits. Physical devices and assistive technologies have not been field-tested.

## 中文摘要

逐区测试后，按整分钟叠加每个测点的接水量。每次假设一个分区减量，重新确定最干的
四分之一测点，最大化这些情景中最低的组均值。计费用水维持不变。单点上限按正常供水核查。
120 个合成样本中，若把预算限制在各对照实际用水量，分别有 118、41、58 个样本优于等时、
逐分钟贪心和忽略减量的方案，其余持平。与贪心法相比平均增益仅 0.0262 毫米。正常供水下
有时会牺牲覆盖。只有公开读数审计使用实际资料，未进行现场节水试验。
