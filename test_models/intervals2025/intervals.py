"""80% prediction ranges for the 2025 held-out replay of the headline models.

Method (fixed before looking at 2025; nothing is tuned against it):
- For each model, take the per-state relative misses r = log(actual / predicted) for 2012-2024
  from the November replay (asof == "nov") in test_models/boardExport/out/board_backtest.csv.
- A state's 2025 range is predicted * exp(q10, q90) of its own misses when it has >= 8 years,
  otherwise of the misses pooled across all states of that crop.
- US total range: predicted US total * exp(q10, q90) of the yearly US-total misses 2012-2024.
- Calibration on the past only: leave-one-year-out over 2013-2024 (the range for year y is built
  from the other pre-2025 years, same rules) and the share of NASS finals that fell inside.

Run: .venv/bin/python test_models/intervals2025/intervals.py
Writes out/intervals_2025.csv and out/calibration.json.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
BACKTEST = ROOT / "test_models/boardExport/out/board_backtest.csv"
OUT = Path(__file__).resolve().parent / "out"

MODELS = {"grain": "A-G9", "silage": "B-S6"}
HOLDOUT = 2025
PAST = range(2012, 2025)  # 2012-2024
LOYO_YEARS = range(2013, 2025)  # 2013-2024
MIN_YEARS = 8
Q_LO, Q_HI = 0.10, 0.90

METHOD = (
    "Per-state misses log(NASS final / model) from the November replay, 2012-2024 only. "
    "A state's range is predicted * exp(10th, 90th percentile) of its own misses when it has "
    f">= {MIN_YEARS} years, else of the misses pooled across the crop's states. US total range "
    "uses the yearly US-total misses 2012-2024. Leave-one-year-out coverage (2013-2024) builds "
    "each year's range from the other pre-2025 years. Nothing was tuned against 2025."
)


def _q(values: np.ndarray) -> tuple[float, float]:
    return float(np.quantile(values, Q_LO)), float(np.quantile(values, Q_HI))


def state_ranges(train: pd.DataFrame, target: pd.DataFrame) -> pd.DataFrame:
    """Add lo80/hi80 to target rows from the log misses in train (same model)."""
    pooled = _q(train["r"].to_numpy())
    own = {s: _q(g["r"].to_numpy()) for s, g in train.groupby("state") if len(g) >= MIN_YEARS}
    q = target["state"].map(lambda s: own.get(s, pooled))
    out = target.copy()
    out["lo80"] = out["predicted"] * np.exp([a for a, _ in q])
    out["hi80"] = out["predicted"] * np.exp([b for _, b in q])
    out["own_history"] = target["state"].isin(own.keys())
    return out


def us_totals(rows: pd.DataFrame) -> pd.DataFrame:
    t = rows.groupby("year")[["actual", "predicted"]].sum()
    t["r"] = np.log(t["actual"] / t["predicted"])
    return t


def main() -> None:
    bt = pd.read_csv(BACKTEST)
    bt = bt[(bt["asof"] == "nov") & (bt["state"] != "US")]
    OUT.mkdir(parents=True, exist_ok=True)

    rows_out, calib = [], {"method": METHOD, "quantiles": [Q_LO, Q_HI], "crops": {}}
    for crop, model in MODELS.items():
        d = bt[(bt["model"] == model) & (bt["target"] == crop)].dropna(subset=["actual", "predicted"])
        d = d[(d["actual"] > 0) & (d["predicted"] > 0)].copy()
        d["r"] = np.log(d["actual"] / d["predicted"])
        past = d[d["year"].isin(PAST)]

        # Leave-one-year-out on the past.
        loyo = []
        us = us_totals(past)
        us_hits = []
        for y in LOYO_YEARS:
            train, test = past[past["year"] != y], past[past["year"] == y]
            if test.empty:
                continue
            loyo.append(state_ranges(train, test))
            lo, hi = _q(us.drop(index=y)["r"].to_numpy())
            p, a = us.loc[y, "predicted"], us.loc[y, "actual"]
            us_hits.append(bool(p * np.exp(lo) <= a <= p * np.exp(hi)))
        loyo = pd.concat(loyo)
        inside = (loyo["actual"] >= loyo["lo80"]) & (loyo["actual"] <= loyo["hi80"])

        # 2025 ranges from all of 2012-2024.
        h = state_ranges(past, d[d["year"] == HOLDOUT])
        h_inside = (h["actual"] >= h["lo80"]) & (h["actual"] <= h["hi80"])
        lo, hi = _q(us["r"].to_numpy())
        us_p = float(h["predicted"].sum())
        us_a = float(h["actual"].sum())
        us_lo, us_hi = us_p * np.exp(lo), us_p * np.exp(hi)

        for r in h.sort_values("state").itertuples():
            rows_out.append({"model": model, "target": crop, "state": r.state,
                             "predicted": round(r.predicted, 1), "lo80": round(r.lo80, 1),
                             "hi80": round(r.hi80, 1)})
        rows_out.append({"model": model, "target": crop, "state": "US", "predicted": round(us_p, 1),
                         "lo80": round(us_lo, 1), "hi80": round(us_hi, 1)})

        calib["crops"][crop] = {
            "model": model,
            "loyo_years": [min(LOYO_YEARS), max(LOYO_YEARS)],
            "loyo_state_rows": len(loyo),
            "loyo_state_inside": inside.sum().item(),
            "loyo_state_coverage": round(float(inside.mean()), 4),
            "loyo_us_inside": int(sum(us_hits)), "loyo_us_years": len(us_hits),
            "holdout_states": len(h),
            "holdout_states_inside": h_inside.sum().item(),
            "holdout_state_coverage": round(float(h_inside.mean()), 4),
            "holdout_states_own_history": int(h["own_history"].sum()),
            "holdout_us_inside": bool(us_lo <= us_a <= us_hi),
        }

    pd.DataFrame(rows_out).to_csv(OUT / "intervals_2025.csv", index=False)
    (OUT / "calibration.json").write_text(json.dumps(calib, indent=1) + "\n")
    for crop, c in calib["crops"].items():
        print(crop, c["model"], "LOYO", c["loyo_state_inside"], "/", c["loyo_state_rows"],
              f"= {c['loyo_state_coverage']:.3f}", "| 2025", c["holdout_states_inside"], "/",
              c["holdout_states"], f"= {c['holdout_state_coverage']:.3f}",
              "| US LOYO", c["loyo_us_inside"], "/", c["loyo_us_years"], "| US 2025 inside",
              c["holdout_us_inside"])


if __name__ == "__main__":
    main()
