# CatchBlend · pre-implementation gates

Use paired equal-area catch locations measured separately under each station.
A plan sets nonnegative whole minutes per station. For every integer water budget
up to the specified limit maximise the mean of the driest quarter of cells under
the worst single station loss. Resolve ties by fewer litres then lexicographically
smallest minutes. No cell may exceed its ceiling under nominal delivery. Report
the first budget meeting a target or the best achievable shortfall.

- Check all frontier changes including minutes and ties on ≥100 independently
  enumerated small inputs. Cross-check ≥20 full-budget optima with independent
  mixed integer programming to within one integer objective unit or better.
- Compare equal-time and incremental gain-per-litre schedules on the same quotas,
  limits and synthetic inputs (≥100). Include a nominal-only optimisation ablation.
  Preserve at least one reversal where a nominal recommendation loses resilience
  and one case in which robustness has no benefit.
- Replay the 24 H-510 readings as an audit. Reject a malformed grid and detect
  tampered controller minutes. Check dry membership changes and a dead cell.
- Ordinary CPU, JS old space 192 MiB, one pinned Linux core. Five-zone 24-cell
  profile with ≥1 million raw tuples under 5 s warm and 250 MiB peak RSS.
- Browser and CLI must agree on downloads. Check real subpath, refresh, keyboard,
  labels, both languages, error recovery, 320/390/768/1366 px and console.
- Require independent product and code review, rights and file checks, clean
  archive rebuild and offline replay. Deployment requires separate live checks.
  Core failures block acceptance. No claim about observed water savings.
