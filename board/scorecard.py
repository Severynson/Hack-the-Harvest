"""Scorecard: the headline models graded against NASS's 2025 final numbers.

Every number comes from the board export (test_models/boardExport/out/). Errors use the board's own
formula (board.sources.errors_from_predictions), so they match the leaderboard. The baseline is
"same as last year": a state's prediction is its NASS final for the year before, read from the
actual column of the same file. Anything that cannot be computed is None (the page shows "—").
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from board.sources import errors_from_predictions

OUT = ROOT / "test_models/boardExport/out"
BACKTEST = OUT / "board_backtest.csv"
CATALOG = ROOT / "board/catalog.json"
INTERVALS = ROOT / "test_models/intervals2025/out/intervals_2025.csv"
CALIBRATION = ROOT / "test_models/intervals2025/out/calibration.json"

HOLDOUT = 2025
MODELS = {"grain": "A-G9", "silage": "B-S6"}
INTERVAL_NOTE = ("No 80% ranges stored for the 2025 replay of this model; "
                 "the 2026 forecast has them (board_forecast.csv).")


def _num(value, digits: int = 2):
    """Float rounded, or None when missing or not finite."""
    if value is None:
        return None
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return round(value, digits) if math.isfinite(value) else None


def _asof_labels() -> dict:
    try:
        return {a["key"]: a["label"] for a in json.loads(CATALOG.read_text())["asof"]}
    except (OSError, KeyError, ValueError):
        return {}


def _intervals() -> tuple[pd.DataFrame | None, dict]:
    """2025 80% ranges (target, state -> lo80, hi80) and LOYO calibration, or (None, {}) if absent."""
    if not INTERVALS.exists():
        return None, {}
    iv = pd.read_csv(INTERVALS).set_index(["target", "state"])[["lo80", "hi80"]]
    try:
        calib = json.loads(CALIBRATION.read_text()).get("crops", {})
    except (OSError, ValueError):
        calib = {}
    return iv, calib


def _with_baseline(rows: pd.DataFrame, actuals: pd.DataFrame) -> pd.DataFrame:
    """Add baseline_predicted = the state's NASS final for year-1, same target."""
    last = actuals.assign(year=actuals["year"] + 1).rename(columns={"actual": "baseline_predicted"})
    return rows.merge(last, on=["target", "year", "state"], how="left")


def build_scorecard() -> dict:
    bt = pd.read_csv(BACKTEST)
    bt = bt[bt["state"] != "US"]
    actuals = (bt.dropna(subset=["actual"])
                 .groupby(["target", "year", "state"], as_index=False)["actual"].first())
    labels = _asof_labels()
    iv, calib = _intervals()

    summary, states, by_year, leadtime = [], [], [], []
    holdout_rows = {}
    for crop, model in MODELS.items():
        rows = bt[(bt["model"] == model) & (bt["target"] == crop)]
        nov = _with_baseline(rows[rows["asof"] == "nov"], actuals)
        base = nov.drop(columns="predicted").rename(columns={"baseline_predicted": "predicted"})
        base = base.assign(model="baseline")

        # Same states for model and baseline in every year, so the two errors compare like with like.
        both = nov.dropna(subset=["actual", "predicted", "baseline_predicted"])
        err = errors_from_predictions(nov.drop(columns="baseline_predicted")).set_index("year")
        base_err = errors_from_predictions(base.loc[both.index]).set_index("year")

        for year in sorted(err.index):
            by_year.append({"year": int(year), "crop": crop,
                            "state_error_pct": _num(err.loc[year, "state_error_pct"]),
                            "baseline_state_error_pct": _num(base_err["state_error_pct"].get(year)),
                            "us_error_pct": _num(err.loc[year, "us_error_pct"])})

        if HOLDOUT not in err.index:
            continue
        h = nov[nov["year"] == HOLDOUT].dropna(subset=["actual", "predicted"]).sort_values("state")
        holdout_rows[crop] = h
        past = err[err.index < HOLDOUT]
        past_base = base_err[base_err.index < HOLDOUT]
        crop_rows = []
        for r in h.itertuples():
            lo = hi = inside = None
            if iv is not None and (crop, r.state) in iv.index:
                lo, hi = iv.loc[(crop, r.state), "lo80"], iv.loc[(crop, r.state), "hi80"]
                inside = bool(lo <= r.actual <= hi)
            crop_rows.append({"state": r.state, "crop": crop, "predicted": _num(r.predicted, 0),
                              "actual": _num(r.actual, 0), "error_pct": _num(100 * (r.predicted / r.actual - 1)),
                              "baseline_predicted": _num(r.baseline_predicted, 0),
                              "baseline_error_pct": _num(100 * (r.baseline_predicted / r.actual - 1)),
                              "lo80": _num(lo, 0), "hi80": _num(hi, 0), "inside80": inside})
        graded = [x["inside80"] for x in crop_rows if x["inside80"] is not None]
        inside_rate = _num(100 * sum(graded) / len(graded)) if graded else None
        k = calib.get(crop, {}).get("k_state")
        widened = (f", widened x{k:.2f} to cover 80% in 2013-2024" if k and k > 1 else "")
        note = (f"80% ranges from each state's 2012-2024 misses{widened}; NASS 2025 fell inside in "
                f"{sum(graded)} of {len(graded)} states" if graded else INTERVAL_NOTE)
        loyo = calib.get(crop, {}).get("loyo_state_coverage") if graded else None
        years = sorted(int(y) for y in err.index)
        summary.append({
            "crop": crop, "model": model, "n_states": int(err.loc[HOLDOUT, "n_states"]),
            "state_error_pct": _num(err.loc[HOLDOUT, "state_error_pct"]),
            "us_error_pct": _num(err.loc[HOLDOUT, "us_error_pct"]),
            "baseline_state_error_pct": _num(base_err["state_error_pct"].get(HOLDOUT)),
            "baseline_us_error_pct": _num(base_err["us_error_pct"].get(HOLDOUT)),
            "us_predicted": _num(h["predicted"].sum(), 0), "us_actual": _num(h["actual"].sum(), 0),
            "backtest_years": [years[0], max(y for y in years if y < HOLDOUT)] if len(past) else None,
            "backtest_mean_state_error_pct": _num(past["state_error_pct"].mean()) if len(past) else None,
            "baseline_backtest_mean_state_error_pct": (_num(past_base["state_error_pct"].mean())
                                                       if len(past_base) else None),
            "inside80_rate": inside_rate, "interval_note": note,
            "inside80_backtest_rate": _num(100 * loyo) if loyo is not None else None,
        })
        states.extend(crop_rows)

        # Lead time: years every as-of date covers, so the dates compare on the same years.
        lead = errors_from_predictions(rows)
        common = set.intersection(*(set(g["year"]) for _, g in lead.groupby("asof")))
        lead = lead[lead["year"].isin(common)]
        for asof in ["sep", "oct", "nov"]:
            g = lead[lead["asof"] == asof]
            if g.empty:
                continue
            leadtime.append({"asof": asof, "label": labels.get(asof, asof), "crop": crop,
                             "state_error_pct": _num(g["state_error_pct"].mean()),
                             "us_error_pct": _num(g["us_error_pct"].mean()), "n_years": len(g)})

    share = []
    if {"grain", "silage"} <= holdout_rows.keys():
        g = holdout_rows["grain"].set_index("state")
        s = holdout_rows["silage"].set_index("state")
        for st in sorted(set(g.index) & set(s.index)):
            def pct(sil, gr):
                return _num(100 * sil / (sil + gr)) if (sil + gr) > 0 else None
            share.append({"state": st,
                          "model_silage_share_pct": pct(s.loc[st, "predicted"], g.loc[st, "predicted"]),
                          "nass_silage_share_pct": pct(s.loc[st, "actual"], g.loc[st, "actual"])})

    paths = [BACKTEST, CATALOG] + ([INTERVALS, CALIBRATION] if iv is not None else [])
    return {"holdout_year": HOLDOUT, "models": dict(MODELS), "summary": summary, "states": states,
            "share": share, "by_year": by_year, "leadtime": leadtime,
            "sources": [str(p.relative_to(ROOT)) for p in paths]}


if __name__ == "__main__":
    print(json.dumps(build_scorecard()["summary"], indent=1))
