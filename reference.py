"""Independent CatchBlend oracles. Run from source with
python -I -B reference.py

The small oracle enumerates every tuple without pruning. The larger oracle uses
SciPy's HiGHS MILP solver without presolve, zero relative MIP gap and a 30 s limit
per case. Require optimal termination, independently rescore integer minutes,
and check both primal and dual values within 0.1 raw unit. Only enumeration
checks the complete frontier and both tie breaks. Also compare the MILP with
enumeration on all small cases. With SciPy 1.17.0, presolve incorrectly reported
infeasibility on four such cases with zero loss (21, 46, 51 and 71, zero-based).
All-zero minutes always give a feasible solution.
"""

import itertools
import json
import math
import random
import subprocess
import sys
from pathlib import Path

import numpy as np
import scipy
from scipy.optimize import Bounds, LinearConstraint, milp

SEED = 18332026
BATCH = 15


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def evaluate(case, minutes):
    """Return (litres, raw score) or None for an infeasible schedule."""
    zones = case["zones"]
    if len(minutes) != len(zones) or any(
        type(t) is not int or not 0 <= t <= z["max"]
        for z, t in zip(zones, minutes)
    ):
        return None
    litres = sum(t * z["flow"] for z, t in zip(zones, minutes))
    if litres > case["budget"]:
        return None
    delivered = [[t * d for d in z["depth"]] for z, t in zip(zones, minutes)]
    totals = list(map(sum, zip(*delivered)))
    if max(totals) > case["ceiling"] * case["test"]:
        return None
    k = len(totals) // 4
    scores = []
    for station in delivered:
        raw = [100 * s - case["loss"] * a for s, a in zip(totals, station)]
        scores.append(sum(sorted(raw)[:k]))
    return litres, min(scores)


def enumerate_frontier(case):
    best = {}
    for minutes in itertools.product(*(range(z["max"] + 1) for z in case["zones"])):
        result = evaluate(case, minutes)
        if result is None:
            continue
        litres, score = result
        candidate = (-score, minutes)
        if litres not in best or candidate < best[litres]:
            best[litres] = candidate
    frontier = []
    for litres, (negative, minutes) in sorted(best.items()):
        if not frontier or -negative > frontier[-1]["score"]:
            frontier.append(dict(litres=litres, score=-negative, minutes=list(minutes)))
    return frontier


def milp_score(case, presolve=False):
    """For raw cell values r, the sum of their k smallest entries equals
    max_h (k*h - sum_i max(0,h-r_i)). A kth-smallest entry attains the
    maximum, including ties. Give each failure its own h and deficits u_i.
    Bound a common score by every scenario's expression and maximise it.
    """
    zones = case["zones"]
    n = len(zones)
    depth = np.array([z["depth"] for z in zones], dtype=float).T
    cells = depth.shape[0]
    k = cells // 4
    cap = case["test"] * case["ceiling"]

    # Variables in order: minutes, thresholds, deficits by scenario, score.
    size = 2 * n + n * cells + 1
    upper = np.full(size, 100.0 * cap)
    upper[:n] = [z["max"] for z in zones]
    upper[-1] *= k
    cost = np.zeros(size)
    cost[-1] = -1
    integer = np.zeros(size, dtype=int)
    integer[:n] = 1

    # All inequalities are A x <= b.
    a = np.zeros((1 + cells + n * (cells + 1), size))
    b = np.zeros(len(a))
    a[0, :n] = [z["flow"] for z in zones]
    b[0] = case["budget"]
    a[1:1 + cells, :n] = depth
    b[1:1 + cells] = cap
    for j in range(n):
        row = 1 + cells + j * (cells + 1)
        h = n + j
        start = 2 * n + j * cells
        deficits = slice(start, start + cells)
        # score + sum(u_i) - k*h <= 0
        a[row, -1] = 1
        a[row, deficits] = 1
        a[row, h] = -k
        # h - u_i - r_i <= 0
        block = a[row + 1:row + 1 + cells]
        block[:, h] = 1
        block[:, deficits] = -np.eye(cells)
        block[:, :n] = -100 * depth
        block[:, j] += case["loss"] * depth[:, j]

    result = milp(cost, integrality=integer, bounds=Bounds(0, upper),
                  constraints=LinearConstraint(a, -np.inf, b),
                  options={"presolve": presolve, "mip_rel_gap": 0.0, "time_limit": 30.0})
    check(result.status == 0, result.message)
    minutes = list(map(round, result.x[:n]))
    check(max(abs(result.x[:n] - minutes)) < 1e-5, "non-integral solver result")
    value = evaluate(case, minutes)
    check(value is not None, f"infeasible solver result {minutes}")
    score = value[1]
    for v in (result.fun, result.mip_dual_bound):
        check(abs(score + v) < 0.1, f"score {score} disagrees with MILP value {-v}")
    return score


def cases(large):
    rng = random.Random(SEED + int(large))
    for i in range(24 if large else 120):
        if large:
            rows, cols = rng.choice([(3, 4), (4, 4), (5, 4), (4, 6)])
            count = 4 + i % 3
            limit = rng.randint(7, 11) if count < 6 else rng.randint(6, 8)
        else:
            rows, cols = rng.choice([(2, 2), (2, 4), (3, 4), (4, 5), (8, 8)])
            count = 1 + i % 6
            limit = (60, 10, 6, 4, 3, 2)[count - 1]
        test = rng.randint(1, 60)
        loss = rng.choice([0, 1, 25, 65, 99, 100, rng.randint(1, 99)])
        zones = []
        for j in range(count):
            depth = [rng.randint(0, 400) for _ in range(rows * cols)]
            if not large and i % 11 == 0:
                depth[0] = 0
            flow = rng.randint(1, 200 if not large else 45)
            maximum = rng.randint(max(1, limit // 2), limit)
            zones.append(dict(flow=flow, max=maximum, depth=depth))
        if not large and i % 5 == 1:
            # With zero loss, duplicate stations force lexicographic ties.
            zones[-1] = zones[0].copy()
            loss = 0
        if not large and i == 0:
            zones[0].update(max=60, flow=200, depth=[5000] * (rows * cols))
            test, loss = 60, 0
        full = sum(z["flow"] * z["max"] for z in zones)
        peak = max(sum(d * z["max"] for d, z in zip(cell, zones))
                   for cell in zip(*(z["depth"] for z in zones)))
        budget = max(1, min(20000, full * rng.randint(20, 115) // 100))
        ceiling = max(1, min(5000, peak * rng.randint(25, 120) // (100 * test)))
        if not large and i == 0:
            ceiling, budget = 5000, 20000
        elif not large and i % 19 == 0:
            budget = 1
        yield dict(rows=rows, cols=cols, test=test, loss=loss, budget=budget,
                   ceiling=ceiling, target=rng.randint(1, 5000), zones=zones)


def cli_results(inputs):
    for start in range(0, len(inputs), BATCH):
        batch = inputs[start:start + BATCH]
        run = subprocess.run(
            ["node", "--max-old-space-size=192", "cli.mjs", "batch"],
            input=json.dumps(batch), cwd=Path(__file__).resolve().parent,
            text=True, stdout=subprocess.PIPE, check=True, timeout=90,
        )
        outputs = json.loads(run.stdout)
        check(isinstance(outputs, list) and len(outputs) == len(batch),
              f"invalid response to batch at offset {start}")
        yield from outputs


def main():
    small = list(cases(False))
    large = list(cases(True))
    if '--diagnose' in sys.argv:
        for i in (21, 46, 51, 71):
            case = small[i]
            expected = enumerate_frontier(case)[-1]
            try:
                active = milp_score(case, True)
            except AssertionError as error:
                active = str(error)
            print(json.dumps(dict(index=i, case=case, expected=expected,
                                  presolveOn=active, presolveOff=milp_score(case))))
        return
    # Reconstruct the complete demonstration curve without incremental bounds.
    field = json.loads((Path(__file__).parent / "examples/field.json").read_text())
    expected_demo = enumerate_frontier(field)
    demo = next(cli_results([field]))["frontier"]
    check(expected_demo == demo, "default curve mismatch")
    check(milp_score(field) == demo[-1]["score"], "default MILP mismatch")
    points = 0
    tuples = 0
    errors = []
    for group, inputs in [("small", small), ("large", large)]:
        for i, (case, output) in enumerate(zip(inputs, cli_results(inputs), strict=True)):
            label = f"{group} case {i}, seed {SEED + int(group == 'large')}"
            actual = [{key: p[key] for key in ("litres", "score", "minutes")}
                      for p in output["frontier"]]
            check(actual, f"{label} missing frontier")
            if group == "small":
                expected = enumerate_frontier(case)
                check(actual == expected, f"{label} expected {expected}, got {actual}")
                check(milp_score(case) == expected[-1]["score"],
                      f"{label} MILP and enumeration disagree")
                points += len(expected)
                tuples += math.prod(z["max"] + 1 for z in case["zones"])
            else:
                final = actual[-1]
                check(evaluate(case, final["minutes"]) == (final["litres"], final["score"]),
                      f"{label} invalid final schedule {final}")
                optimum = milp_score(case)
                errors.append(abs(optimum - final["score"]))
                check(errors[-1] == 0, f"{label} MILP optimum {optimum}, got {final}")
    print(json.dumps(dict(seed=SEED, demoPoints=len(demo), exhaustiveCases=len(small), tuples=tuples,
                          frontierPoints=points, milpCalibrationCases=len(small),
                          milpSeed=SEED + 1, milpCases=len(large),
                          maxRawError=max(errors), scipy=scipy.__version__), sort_keys=True))


if __name__ == "__main__":
    main()
