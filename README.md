# ChaseFold

[Open ChaseFold](https://loaff123.github.io/chasefold/) · [简体中文](#简体中文)

At 132 chasing 167, a club side has 19 balls left. Finishing on exactly 167 cannot lift it above its opponent on net run rate. Finishing on 171 or 172 can. ChaseFold shows the last ball for each score, counts the shot sequences that work and lets you play them forward.

This is a conditional calculator for scorers, commentators and cricket clubs. Assume a win puts the chasing team level with one rival on every criterion before net run rate (NRR). The aim is to win **and** finish strictly ahead on NRR. The rival can be the team bowling now or a team that has already finished.

## Try the two cases

Run `node cli.mjs demo` with Node 24. No packages or network are needed. For the interactive version run `python3 -m http.server 3000 --bind 127.0.0.1` here and open [the local viewer](http://127.0.0.1:3000/).

- **Club chase** is synthetic. Select 171 and inspect the exact NRR gaps at 18.0 and 18.1 overs. Try a dot, undo it, then play 6 6 6 4 4 4 4. With one run needed, compare a single and a six. Both win the match. Only the six clears the rate.
- **World Cup 2023** uses the real starting position for Pakistan's chase of England's 337 against New Zealand's NRR. With future extras excluded, even six runs per ball cannot reach 338 by ball 40. All six possible final scores fail. See the [reconstruction and source discrepancy](REPORT.md#world-cup-reconstruction).
- **Edit scores** starts a fresh position. After a completed innings it opens on the position before the final ball. Save Input JSON to resume later. Load it in the editor and press Calculate. Reset returns to the starting position. Refresh restores the default. All calculations and file reads happen locally.

A dot scores zero. The model allows 0, 1, 2, 3, 4 or 6 per valid ball. Running stops on victory. Boundaries earn the full four or six. Remaining play excludes extras, five-run outcomes, wickets that end the innings, revised targets and super overs. It does not estimate probabilities or announce qualification. Different playing conditions can change the answer.

## Input and output

```json
{"us":[410,360,430,360],"rival":[439,360,420,360],"playing":true,"quota":120,"first":166,"balls":101,"runs":132}
```

Each ledger is **[runs for, balls faced, runs against, balls bowled]** before this match. Enter credited totals using the competition's adjustments, including the full quota for an all-out innings. Both ledgers require positive ball totals. Each entry is at most 1,000,000. Use zero or more runs. Set playing to true if the rival batted first in this match.

Quota is 1–300 valid balls per innings. First is the first innings score (0–1800), balls is the number used so far (below quota), runs is the current chase score (0 through first). These are trusted starting figures. The model restricts only future play. Supply plain UTF-8 JSON up to 1 MiB with the exact keys shown, unique and unescaped, and nonnegative decimal integers without exponents. **18.1 overs means 109 balls.**

```sh
node cli.mjs plan examples/club.json > ../report.json
node cli.mjs verify examples/club.json ../report.json
node cli.mjs csv examples/club.json > ../finishes.csv
```

The full report contains per-score windows, rational gaps, witnesses and next-ball counts. A null deadline means no ball clears the rate. A null latest means no allowed finish works. Counts are decimal strings, including zero. Earliest and latest are absolute ball numbers. The fewest sixes and latest finish can occur on different paths. The overall witness minimises sixes first. Verification requires identical bytes, key order and final LF. CSV omits the paths and uses blank cells for missing values. Import the overs and count columns as text to preserve notation and large integers.

```text
club target 167 paths 362 minimum sixes 4
Score / rate cutoff / latest reachable / paths
167 17.3 — 0
168 17.4 — 0
169 17.4 — 0
170 17.5 — 0
171 18.0 18.0 6
172 18.1 18.1 356
One finish 6 6 6 4 4 4 4 6
```

## Reproduce

Use a new output directory or filenames. See [the technical report](REPORT.md) for assumptions, measured comparisons, counterexamples and licences. The original code is [MIT licensed](LICENSE).

```sh
node --test test.mjs
python3 -I -B reference.py
node benchmark.mjs > ../benchmark.json
python3 -I -B release.py ../source.zip
python3 -I -B release.py --site ../site.zip
```

Browser tests use Chromium on PATH, Python 3.12 and npm. Only the QA setup below needs packages.

```sh
python3 -m venv ../env
../env/bin/python -m pip install -r requirements.txt
npm ci --prefix qa --ignore-scripts
../env/bin/python -I -B browser.py ../shots
../env/bin/python -I -B a11y.py
```

## 简体中文

俱乐部示例中，追分方已得 132 分，目标 167 分，还剩 19 球。恰好拿到 167 分能赢比赛，却无法反超对手的净得分率。若终场得到 171 或 172 分，则有 362 条达标路径，最少需要四个六分球。

用 Node 24 执行 `node cli.mjs demo` 可离线复算。运行 `python3 -m http.server 3000 --bind 127.0.0.1` 后打开[本地页面](http://127.0.0.1:3000/)，切换简体中文。逐球打出 6、6、6、4、4、4、4，再分别尝试一分和六分。两种结果都获胜，只有六分能同时反超。选择终分查看理论截止、可达窗口及精确分差。最晚达标与最少六分球可能来自不同路径。

上方 JSON 的两组赛前累计数依次为得分、面对球数、失分和投出球数。提前全员出局按全额球数计算。playing 为 true 时对手是本场先攻方，双方净得分率同时变化。其余四项为每局有效球限额、先攻得分、追分方已打球数及得分。输入用球数，显示的 18.1 轮表示 109 球。刷新会重置，在编辑窗口导入此前下载的输入 JSON 即可恢复局面。

假设积分及更优先的条件已打平，净得分率相同不达标。未来每个有效球限 0、1、2、3、4、6 分。跑分达到目标即结束，边界球计完整四分或六分。不含额外分、五分球、因出局结束、雨天调整或超级轮。路径计数不能解释为概率。世界杯案例使用真实赛前统计，后续为条件推演。详见[技术报告](REPORT.md)中的数据分歧、适用范围与对照实验。运行、验证和打包命令见上文。
