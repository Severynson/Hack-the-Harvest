"""80% prediction ranges for the 2025 held-out replay of the headline models.

Method (fixed before looking at 2025; nothing is tuned against it):
- For each model, take the per-state relative misses r = log(actual / predicted) for 2012-2024
  from the November replay (asof == "nov") in test_models/boardExport/out/board_backtest.csv.
- A state's raw 2025 range is predicted * exp(q10, q90) of its own misses when it has >= 8 years,
  otherwise of the misses pooled across all states of that crop.
- US total raw range: predicted US total * exp(q10, q90) of the yearly US-total misses 2012-2024.
- Leave-one-year-out (LOYO) over 2013-2024: the range for year y is built from the other
  pre-2025 years, same rules, and we count how many NASS finals fell inside.
- Calibration: the raw ranges cover less than 80% in LOYO. Per crop we fit one global scale
  factor k >= 1 that widens each log-range around its centre:
      centre c = (q10 + q90) / 2, half-width h = (q90 - q10) / 2, range = c +/- k * h.
  k is the smallest value on the grid 1.00, 1.05, ..., 3.00 whose LOYO coverage over all
  2013-2024 state-years is >= 80%. This is a single parameter fitted on the backtest, in the
  style of split-conformal calibration. A separate k is fitted the same way for the US-total
  range (12 LOYO years). 2025 is scored once, after k is fixed.

Run: .venv/bin/python test_models/intervals2025/intervals.py
Writes out/intervals_2025.csv (calibrated), out/intervals_2025_raw.csv (uncalibrated) and
out/calibration.json.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
BACKTEST = ROOT / "test_models/boardExport/out/board_backtest.csv"
FORECAST = ROOT / "test_models/boardExport/out/board_forecast.csv"
OUT = Path(__file__).resolve().parent / "out"

MODELS = {"grain": "A-G9", "silage": "B-S6"}
HOLDOUT = 2025
PAST = range(2012, 2025)  # 2012-2024
LOYO_YEARS = range(2013, 2025)  # 2013-2024
MIN_YEARS = 8
Q_LO, Q_HI = 0.10, 0.90
TARGET = 0.80
K_GRID = np.round(np.arange(1.00, 3.0001, 0.05), 2)

METHOD = (
    "Per-state misses log(NASS final / model) from the November replay, 2012-2024 only. "
    "A state's raw range is predicted * exp(10th, 90th percentile) of its own misses when it has "
    f">= {MIN_YEARS} years, else of the misses pooled across the crop's states. US total raw range "
    "uses the yearly US-total misses 2012-2024. Leave-one-year-out coverage (2013-2024) builds "
    "each year's range from the other pre-2025 years. Calibration: one global factor k per crop "
    "(and a separate one for the US total) widens each log-range around its centre, "
    "c +/- k * half-width; k is the smallest value on 1.00..3.00 step 0.05 whose LOYO coverage "
    "over 2013-2024 is >= 80% (single parameter fitted on the backtest, split-conformal style). "
    "k was fixed before 2025 was scored; 2025 is scored once."
)


def _q(values: np.ndarray) -> tuple[float, float]:
    return float(np.quantile(values, Q_LO)), float(np.quantile(values, Q_HI))


def widen(lo: np.ndarray, hi: np.ndarray, k: float) -> tuple[np.ndarray, np.ndarray]:
    """Scale a log-range (lo, hi) by k around its centre."""
    c, h = (lo + hi) / 2, (hi - lo) / 2
    return c - k * h, c + k * h


def state_quantiles(train: pd.DataFrame, target: pd.DataFrame) -> pd.DataFrame:
    """Add log-range qlo/qhi to target rows from the log misses in train (same model)."""
    pooled = _q(train["r"].to_numpy())
    own = {s: _q(g["r"].to_numpy()) for s, g in train.groupby("state") if len(g) >= MIN_YEARS}
    q = target["state"].map(lambda s: own.get(s, pooled))
    out = target.copy()
    out["qlo"] = [a for a, _ in q]
    out["qhi"] = [b for _, b in q]
    out["own_history"] = target["state"].isin(own.keys())
    return out


def coverage(rows: pd.DataFrame, k: float) -> np.ndarray:
    """Boolean array: actual inside predicted * exp(widened log-range)."""
    lo, hi = widen(rows["qlo"].to_numpy(), rows["qhi"].to_numpy(), k)
    return (rows["r"].to_numpy() >= lo) & (rows["r"].to_numpy() <= hi)


def smallest_k(rows: pd.DataFrame) -> float | None:
    for k in K_GRID:
        if coverage(rows, k).mean() >= TARGET:
            return float(k)
    return None


def us_totals(rows: pd.DataFrame) -> pd.DataFrame:
    t = rows.groupby("year")[["actual", "predicted"]].sum()
    t["r"] = np.log(t["actual"] / t["predicted"])
    return t


def _ranges(rows: pd.DataFrame, k: float) -> tuple[np.ndarray, np.ndarray]:
    lo, hi = widen(rows["qlo"].to_numpy(), rows["qhi"].to_numpy(), k)
    p = rows["predicted"].to_numpy()
    return p * np.exp(lo), p * np.exp(hi)


def _implied_2026(model: str, k: float) -> dict | None:
    """Report only: what k would do to the 2026 board_forecast.csv state ranges (not written)."""
    if not FORECAST.exists():
        return None
    f = pd.read_csv(FORECAST)
    f = f[(f["model"] == model) & (f["state"] != "US")].dropna(subset=["predicted", "lo80", "hi80"])
    f = f[(f["predicted"] > 0) & (f["lo80"] > 0)]
    if f.empty:
        return None
    lo, hi = np.log(f["lo80"] / f["predicted"]), np.log(f["hi80"] / f["predicted"])
    wlo, whi = widen(lo.to_numpy(), hi.to_numpy(), k)
    p = f["predicted"]
    return {
        "states": len(f),
        "median_width_pct_of_predicted_now": round(float(100 * ((f["hi80"] - f["lo80"]) / p).median()), 2),
        "median_width_pct_of_predicted_if_widened": round(float(100 * np.median(np.exp(whi) - np.exp(wlo))), 2),
        "sum_state_width_now": round(float((f["hi80"] - f["lo80"]).sum()), 0),
        "sum_state_width_if_widened": round(float((p * (np.exp(whi) - np.exp(wlo))).sum()), 0),
        "note": "Not applied: 2026 ranges in board_forecast.csv come from the export pipeline.",
    }


def main() -> None:
    bt = pd.read_csv(BACKTEST)
    bt = bt[(bt["asof"] == "nov") & (bt["state"] != "US")]
    OUT.mkdir(parents=True, exist_ok=True)

    rows_cal, rows_raw = [], []
    calib = {"method": METHOD, "quantiles": [Q_LO, Q_HI], "target_coverage": TARGET,
             "k_grid": [float(K_GRID[0]), float(K_GRID[-1]), 0.05], "crops": {}}
    for crop, model in MODELS.items():
        d = bt[(bt["model"] == model) & (bt["target"] == crop)].dropna(subset=["actual", "predicted"])
        d = d[(d["actual"] > 0) & (d["predicted"] > 0)].copy()
        d["r"] = np.log(d["actual"] / d["predicted"])
        past = d[d["year"].isin(PAST)]

        # Leave-one-year-out on the past: quantiles for year y from the other pre-2025 years.
        loyo, us_loyo = [], []
        us = us_totals(past)
        for y in LOYO_YEARS:
            train, test = past[past["year"] != y], past[past["year"] == y]
            if test.empty:
                continue
            loyo.append(state_quantiles(train, test))
            lo, hi = _q(us.drop(index=y)["r"].to_numpy())
            us_loyo.append({"year": y, "r": us.loc[y, "r"], "qlo": lo, "qhi": hi})
        loyo = pd.concat(loyo)
        us_loyo = pd.DataFrame(us_loyo)

        # One global k per crop for states, one for the US total, fitted on LOYO only.
        k_state = smallest_k(loyo)
        k_us = smallest_k(us_loyo)
        in_raw, in_cal = coverage(loyo, 1.0), coverage(loyo, k_state or 1.0)
        us_raw, us_cal = coverage(us_loyo, 1.0), coverage(us_loyo, k_us or 1.0)

        # 2025 ranges from all of 2012-2024, raw and widened by the fixed k.
        h = state_quantiles(past, d[d["year"] == HOLDOUT]).sort_values("state")
        h_raw, h_cal = coverage(h, 1.0), coverage(h, k_state or 1.0)
        lo_raw, hi_raw = _ranges(h, 1.0)
        lo_cal, hi_cal = _ranges(h, k_state or 1.0)
        uq = pd.DataFrame([{**dict(zip(("qlo", "qhi"), _q(us["r"].to_numpy()))),
                            "predicted": float(h["predicted"].sum()),
                            "r": float(np.log(h["actual"].sum() / h["predicted"].sum()))}])
        ulo_raw, uhi_raw = _ranges(uq, 1.0)
        ulo_cal, uhi_cal = _ranges(uq, k_us or 1.0)

        for i, r in enumerate(h.itertuples()):
            base = {"model": model, "target": crop, "state": r.state, "predicted": round(r.predicted, 1)}
            rows_raw.append({**base, "lo80": round(lo_raw[i], 1), "hi80": round(hi_raw[i], 1)})
            rows_cal.append({**base, "lo80": round(lo_cal[i], 1), "hi80": round(hi_cal[i], 1)})
        us_base = {"model": model, "target": crop, "state": "US", "predicted": round(uq["predicted"][0], 1)}
        rows_raw.append({**us_base, "lo80": round(ulo_raw[0], 1), "hi80": round(uhi_raw[0], 1)})
        rows_cal.append({**us_base, "lo80": round(ulo_cal[0], 1), "hi80": round(uhi_cal[0], 1)})

        calib["crops"][crop] = {
            "model": model,
            "loyo_years": [min(LOYO_YEARS), max(LOYO_YEARS)],
            "k_state": k_state, "k_us": k_us,
            "loyo_state_rows": len(loyo),
            "loyo_state_inside_raw": int(in_raw.sum()),
            "loyo_state_coverage_raw": round(float(in_raw.mean()), 4),
            "loyo_state_inside": int(in_cal.sum()),
            "loyo_state_coverage": round(float(in_cal.mean()), 4),
            "loyo_us_years": len(us_loyo),
            "loyo_us_inside_raw": int(us_raw.sum()),
            "loyo_us_inside": int(us_cal.sum()),
            "holdout_states": len(h),
            "holdout_states_inside_raw": int(h_raw.sum()),
            "holdout_state_coverage_raw": round(float(h_raw.mean()), 4),
            "holdout_states_inside": int(h_cal.sum()),
            "holdout_state_coverage": round(float(h_cal.mean()), 4),
            "holdout_states_own_history": int(h["own_history"].sum()),
            "holdout_us_inside_raw": bool(coverage(uq, 1.0)[0]),
            "holdout_us_inside": bool(coverage(uq, k_us or 1.0)[0]),
            "implied_2026_board_forecast": _implied_2026(model, k_state or 1.0),
        }

    pd.DataFrame(rows_raw).to_csv(OUT / "intervals_2025_raw.csv", index=False)
    pd.DataFrame(rows_cal).to_csv(OUT / "intervals_2025.csv", index=False)
    (OUT / "calibration.json").write_text(json.dumps(calib, indent=1) + "\n")
    for crop, c in calib["crops"].items():
        n, u = c["loyo_state_rows"], c["loyo_us_years"]
        print(f"{crop} {c['model']} k_state={c['k_state']} k_us={c['k_us']} | LOYO states "
              f"{c['loyo_state_inside_raw']}/{n} -> {c['loyo_state_inside']}/{n} | LOYO US "
              f"{c['loyo_us_inside_raw']}/{u} -> {c['loyo_us_inside']}/{u} | 2025 states "
              f"{c['holdout_states_inside_raw']}/{c['holdout_states']} -> "
              f"{c['holdout_states_inside']}/{c['holdout_states']} | 2025 US "
              f"{c['holdout_us_inside_raw']} -> {c['holdout_us_inside']}")


if __name__ == "__main__":
    main()
