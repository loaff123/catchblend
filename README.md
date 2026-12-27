# CatchBlend

[Open CatchBlend](https://loaff123.github.io/catchblend/) · [简体中文](#简体中文)

Four sprinkler zones share a lawn. Eight minutes per zone uses 552 litres. At exactly
the same volume, **12, 2, 14 and 5 minutes** raise the driest quarter’s average
from **2.67 to 3.33 mm** in the worst modelled case. This example uses synthetic
catch-can readings and a possible 30% drop in coverage from any one zone.

CatchBlend finds whole-minute settings for overlapping zones. A separate test for
each zone lets you change the time split. The planner works through every litre
limit up to your budget and checks each catch against a wet limit. You can also
check settings from an existing controller.

## Run offline

Node 24.22.3 was tested. No runtime dependencies. Run from the project directory.

```sh
node cli.mjs demo
node cli.mjs export examples/field.json lawn
node cli.mjs check examples/field.json 12,2,14,5
node cli.mjs audit
```

The [demo](evidence/demo.json) prints the strongest dry-quarter result under
690 litres and the cheapest way to reach 3.50 mm. The last command reproduces
a [published catch-can audit](https://pubs.nmsu.edu/_h/H510/), using the original
24 volumes from NMSU Guide H-510. It returns 1030 mL total, 139 mL in the lowest
six cans and 53.98% distribution uniformity (54% rounded). This single combined
measurement is useful for auditing. It cannot separate one zone from another.

| Illustrative objective | Minutes in zone order | Litres | Worst dry-quarter mean |
|---|---|---:|---:|
| Maximise coverage | 15, 3, 17, 6 | 689 | 4.118 mm |
| Reach 3.50 mm at minimum volume | 13, 2, 15, 5 | 586 | 3.522 mm |
| Match the equal-time water use | 12, 2, 14, 5 | 552 | 3.334 mm |

For a local browser session, stage the static files in a new folder.

```sh
python3 release.py --site preview/catchblend
python3 -m http.server 8000 --bind 127.0.0.1 --directory preview
```

Open [the local planner](http://127.0.0.1:8000/catchblend/). Choose **Equal time**
then **Optimise at 552 L**. Select a cell for the zone contributions. Change the
displayed scenario to see which cells enter the driest quarter. Use the budget
slider or **Use 586 L** to load a different plan. Tab moves through controls,
Enter activates buttons and arrow keys operate the slider. Calculations and
downloads work offline once loaded. Save your input before refreshing.

## Measure your own field

1. Pick equal-area cells. Place identical catch cans at fixed positions. Check
   operating pressure, wind and hardware first. Avoid unstable conditions.
2. Run each zone separately for the same number of minutes. Empty the cans
   between tests. For each pass record every location in row order, including
   genuine zeros. Repeat missing or suspect measurements. Depth in mm equals
   ten times the collected mL divided by opening area in cm².
3. Enter **millimetres** under **Edit field**. Use one line per row and commas
   between cells. Enter metered L/min, time limits, wet limit and a target for
   the lowest quarter. The loss setting reduces catch from one zone while the
   meter still charges the full flow. It is a stress assumption.
4. Check the individual points as well as the average. Confirm the proposed
   schedule with a new catch test. Check local water rules, soil and runoff
   before changing a controller. No controller connection is made.

### File interface

Start with [field.json](examples/field.json). Use UTF-8 JSON with unique keys up to
16 KiB. All file values are integers. **Depths in JSON use hundredths of a millimetre.**

| Key | Units and bounds |
|---|---|
| `rows`, `cols` | Each 2–8. Total cells divisible by four |
| `test` | Common test duration, 1–60 minutes |
| `loss` | One affected zone at a time, 0–100 percent |
| `budget` | 1–20000 litres |
| `ceiling`, `target` | 1–5000 hundredths of a millimetre each |
| `zones` | 1–6 objects, in controller order |
| `flow`, `max` | Per zone, 1–200 L/min and 1–60 minutes |
| `depth` | One flat row-major list per zone with 0–5000 hundredths of a millimetre per cell |

`solve FILE` emits every improvement in coverage, plus a replay of the optimum and
the first adequate plan. A null `targetPlan` means the goal is out of reach and
`shortfallMM` gives the deficit. `check FILE 15,3,20,6` accepts 0–1440 minutes per
zone to expose controller errors. Exit 3 means a hard limit was exceeded. A missed
goal alone is a valid schedule with `meets=false`. Invalid inputs exit 2. Very large
optimisations are rejected by a [work limit](REPORT.md). The verification-only
`batch` command reads at most 32 fields and 128 KiB from standard input.

`export FILE NEW_DIRECTORY` writes five files. `input.json` reloads the field.
`schedules.csv` compares controller times, including goal and hard-limit flags.
`field.csv` and `audit.json` describe the inspected schedule (the optimum by default).
`frontier.csv` lists only strict improvements. Cells and zones are one-based,
with weak zone 0 meaning normal delivery. A blank dry-quarter ratio in the UI
or null in JSON means no catch. The optimum maximises absolute depth in the lowest
quarter. The DU ratio is reported separately.

## Verify

```sh
node --test test.mjs
taskset -c 0 node --max-old-space-size=192 benchmark.mjs --scores
taskset -c 0 node --max-old-space-size=192 benchmark.mjs
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -I -B reference.py
.venv/bin/python -I -B reference.py --diagnose
.venv/bin/python -B browser.py checks
python3 release.py CatchBlend.zip
```

Use a Linux CPU available to your process in place of 0 if necessary. Chromium
must be on PATH for the browser test. Use fresh output paths. To verify the hosted
version run `.venv/bin/python -B browser.py hosted --live`. See [runtime](runtime.lock),
[gates](ACCEPTANCE.md), [experiments](evidence) and [method and limitations](REPORT.md).

## Rights

Copyright 2026 loaff123. All rights reserved for original code, text and interface.
The H-510 numerical observations are credited above. No third-party packages,
illustrations or fonts are distributed. Verification tools remain under their own licences.

## 简体中文

四区草坪每区喷灌 8 分钟，共用 552 升。改成 12、2、14、5 分钟，用水量相同。
在任一区实际落水量可能减少 30% 的假设下，最干四分之一测点的平均水深由
2.67 毫米升至 3.33 毫米。该案例使用合成读数，未在真实草坪上验证增益。

- 离线运行 `node cli.mjs demo`。用 `node cli.mjs export examples/field.json lawn`
  导出输入、配时、逐点水深、预算曲线与核查结果。按上方 Python 命令启动
  [本地网页](http://127.0.0.1:8000/catchblend/)，右上角切换简中。
- 在同一组等面积测点逐区单独测试，每轮时长相同，测试间清空容器。不要把缺测当作零。
  网页按毫米输入，JSON 文件按百分之一毫米输入。每行对应一排，逗号分隔。
  输入各区实测流量、运行上限、单点水深上限和低四分位均值目标。
- 选择“等时”再按同用水量优化，点击格子查看各区贡献。拖动预算滑块、切换减量情景，
  或输入控制器分钟数检查超限。默认案例在 690 升预算下以 689 升达到 4.118 毫米。
  若只要求 3.50 毫米，最低用水量为 586 升。
- `node cli.mjs audit` 重放 NMSU H-510 的 24 个公开读数，低四分位分布均匀度约 54%。
  这组汇总读数不能拆成各区数据。应用假设各区依次运行、水深随时间线性叠加。
  减量情景仍按完整流量计费。低四分位均值不能保证每个点达标。
- 实际采用前请复测并检查限水规定、土壤和径流。软件不连接控制器。
  复现命令见 Verify，方法和反例见[技术报告](REPORT.md)。原创部分保留所有权利。
