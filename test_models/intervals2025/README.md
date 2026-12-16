# intervals2025: 80% ranges for the 2025 held-out replay

Run: `.venv/bin/python test_models/intervals2025/intervals.py`

Input: `test_models/boardExport/out/board_backtest.csv` (November replay, `asof == nov`), headline
models A-G9 (grain) and B-S6 (silage).

The method was fixed before looking at 2025. Nothing in it was tuned against 2025.
- Miss per state and year: `log(NASS final / predicted)`, 2012-2024 only.
- Raw 2025 state range: `predicted * exp(q10, q90)` of the state's own misses if it has 8 or more years.
  Otherwise the range uses the misses pooled across all states of that crop. Every state has 13 years.
- Raw US range: the predicted US total times `exp(q10, q90)` of the yearly US-total misses, 2012-2024.
- Leave-one-year-out (LOYO) over 2013-2024. Each year's quantiles come from the other pre-2025 years.
- Calibration: the raw ranges cover less than 80% in LOYO. Per crop, one global factor `k >= 1`
  widens every state's log-range around its centre: `c +/- k * h`, with `c = (q10 + q90) / 2` and
  `h = (q90 - q10) / 2`. `k` is the smallest value on the grid 1.00, 1.05, ..., 3.00 whose LOYO
  coverage over all 2013-2024 state-years is at least 80%. This is a single parameter fitted on the
  backtest, in the style of split-conformal calibration. The US-total range gets its own `k`,
  fitted the same way on its 12 LOYO years.
- 2025 was scored once, after both `k` values were fixed.

Outputs:
- `out/intervals_2025.csv`: calibrated ranges. Columns model, target, state, predicted, lo80, hi80.
  It includes a `US` row for each crop.
- `out/intervals_2025_raw.csv`: the same rows without calibration (`k = 1`).
- `out/calibration.json`: `k` per crop, LOYO and 2025 coverage before (`*_raw`) and after
  calibration, the method text, and what the state `k` would do to the 2026 ranges.

Result (from `out/calibration.json`):

| crop | k states / US | LOYO states inside, raw / calibrated | 2025 states inside, raw / calibrated | US inside LOYO, raw / calibrated | US inside 2025 |
|---|---|---|---|---|---|
| grain (A-G9) | 1.45 / 1.65 | 342 / 492 = 69.5% ; 399 / 492 = 81.1% | 31 / 41 = 75.6% ; 36 / 41 = 87.8% | 9 / 12 ; 10 / 12 | yes ; yes |
| silage (B-S6) | 1.45 / 1.30 | 392 / 576 = 68.1% ; 470 / 576 = 81.6% | 32 / 48 = 66.7% ; 40 / 48 = 83.3% | 9 / 12 ; 10 / 12 | yes ; yes |

Why the raw ranges are too narrow: a 10-90% quantile from only 12-13 misses per state is narrower
than the true range. The widening factor corrects this on the past. With 12 years, the US `k` rests
on very few points: one more or one fewer year inside moves coverage by 8 points.

2026: the forecast ranges in `test_models/boardExport/out/board_forecast.csv` are not changed.
`calibration.json` (`implied_2026_board_forecast`) reports what the state `k` would do to them: the
median grain range would go from 10.2% to 14.8% of the prediction, and silage from 45.9% to 67.2%.
Those 2026 ranges come from the export pipeline, not from this method, so the same `k` may not fit them.

`board/scorecard.py` reads these files when they exist and fills lo80, hi80, inside80,
inside80_rate, inside80_backtest_rate (calibrated LOYO coverage) and the interval note.
