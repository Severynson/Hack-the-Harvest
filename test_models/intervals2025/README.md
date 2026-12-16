# intervals2025: 80% ranges for the 2025 held-out replay

Run: `.venv/bin/python test_models/intervals2025/intervals.py`

Input: `test_models/boardExport/out/board_backtest.csv` (November replay, `asof == nov`), headline
models A-G9 (grain) and B-S6 (silage).

The method was fixed before looking at 2025. Nothing in it was tuned against 2025.
- Miss per state and year: `log(NASS final / predicted)`, 2012-2024 only.
- 2025 state range: `predicted * exp(q10, q90)` of the state's own misses if it has 8 or more years.
  Otherwise the range uses the misses pooled across all states of that crop. Every state has 13 years.
- US range: the predicted US total times `exp(q10, q90)` of the yearly US-total misses, 2012-2024.
- Past calibration: leave-one-year-out over 2013-2024. Each year's range is built from the other
  pre-2025 years.

Outputs:
- `out/intervals_2025.csv`: model, target, state, predicted, lo80, hi80. It includes a `US` row for each crop.
- `out/calibration.json`: LOYO and 2025 coverage for each crop, plus the method text.

Result (from `out/calibration.json`):

| crop | LOYO 2013-2024 states inside | 2025 states inside | US inside (LOYO / 2025) |
|---|---|---|---|
| grain (A-G9) | 342 / 492 = 69.5% | 31 / 41 = 75.6% | 9 / 12 / yes |
| silage (B-S6) | 392 / 576 = 68.1% | 32 / 48 = 66.7% | 9 / 12 / yes |

The ranges cover less than their nominal 80%, both in the past and in 2025. One reason: a 10-90%
quantile taken from only 12-13 misses per state is narrower than the true range. Read the ranges as
somewhat too narrow. Widening them would mean tuning, and this method avoids that.

`board/scorecard.py` reads these files when they exist and fills lo80, hi80, inside80,
inside80_rate and inside80_backtest_rate.
