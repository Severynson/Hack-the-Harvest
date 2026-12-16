"""B-S7: B-S6's silage state shares scaled to one national total (silage twin of grain's A-G9).

Three national-total definitions, fixed before looking at any result:
  a_last_year : last year's NASS final US silage acres (sum of the 48 published states)
  b_mean3     : mean of the last three NASS final US totals
  c_geo_blend : sqrt(B-S6's own US total for the year x last year's US total), fixed 50/50, no fitting

Each uses only data known at forecast time: NASS finals for earlier years and B-S6's prediction
for the same year. Never the same year's actuals.

Selection (decided up front): on 2012-2024, asof nov only, rank the variants by mean state error and
by mean |US error|; lowest rank sum wins, ties broken by mean state error. 2025 is then scored once
for the chosen variant only and reported whatever it shows.

Outputs (board plugin format, see test_models/boardExport/export.py):
  out/board_backtest.csv, out/board_forecast.csv, out/board_models.json, out/variants.csv
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from board.sources import errors_from_predictions

SRC = REPO / "test_models" / "boardExport" / "out"
NASS = REPO / "data" / "Quickstats Data" / "corn_silage_harvested_acres_state_2000_2026.csv"
OUT = Path(__file__).resolve().parent / "out"
BASE, NEW = "B-S6", "B-S7"
VARIANTS = ["a_last_year", "b_mean3", "c_geo_blend"]


def nass_us_totals(states: list[str]) -> pd.Series:
    """NASS final US silage acres per year, summed over the same states the backtest uses."""
    d = pd.read_csv(NASS, dtype=str)
    d = d[d["short_desc"].str.strip() == "CORN, SILAGE - ACRES HARVESTED"]
    d = d[d["state_alpha"].isin(states)]
    v = pd.to_numeric(d["Value"].str.replace(",", ""), errors="coerce")
    return v.groupby(d["year"].astype(int)).sum()


def national_total(variant: str, year: int, base_us: float, us: pd.Series) -> float:
    prior = us[us.index < year]  # strictly earlier years only
    if variant == "a_last_year":
        return float(prior.loc[year - 1])
    if variant == "b_mean3":
        return float(prior.loc[year - 3 : year - 1].mean())
    if variant == "c_geo_blend":
        return float(np.sqrt(base_us * prior.loc[year - 1]))
    raise ValueError(variant)


def reconcile(base: pd.DataFrame, us: pd.Series, variant: str) -> pd.DataFrame:
    parts = []
    for year, g in base.groupby("year"):
        base_us = g["predicted"].sum()
        factor = national_total(variant, int(year), base_us, us) / base_us
        parts.append(g.assign(predicted=(g["predicted"] * factor).round(1)))
    return pd.concat(parts)


def summary(frame: pd.DataFrame) -> pd.Series:
    e = errors_from_predictions(frame)
    return pd.Series({"mean_state_error_pct": round(e["state_error_pct"].mean(), 2),
                      "mean_abs_us_error_pct": round(e["us_error_pct"].abs().mean(), 2), "years": len(e)})


def main() -> None:
    OUT.mkdir(exist_ok=True)
    bt = pd.read_csv(SRC / "board_backtest.csv")
    base = bt[(bt["model"] == BASE) & (bt["asof"] == "nov")].copy()
    us = nass_us_totals(sorted(base["state"].unique()))
    # the NASS file and the backtest actuals must agree on every scored year
    check = base.groupby("year")["actual"].sum()
    assert np.allclose(check.values, us.loc[check.index].values), "NASS totals differ from backtest actuals"

    dev = base[base["year"].between(2012, 2024)]
    rows = {"B-S6 (no reconciliation)": summary(dev)}
    for v in VARIANTS:
        rows[v] = summary(reconcile(dev, us, v))
    table = pd.DataFrame(rows).T
    ranks = table[["mean_state_error_pct", "mean_abs_us_error_pct"]].loc[VARIANTS].rank()
    order = sorted(VARIANTS, key=lambda v: (ranks.loc[v].sum(), table.loc[v, "mean_state_error_pct"]))
    chosen = order[0]
    table["rank_sum"] = ranks.sum(axis=1)
    table["chosen"] = [i == chosen for i in table.index]
    table.to_csv(OUT / "variants.csv")
    print(table.to_string())
    print("chosen:", chosen)

    # scored once: all years, chosen variant only
    final = reconcile(base, us, chosen).assign(model=NEW)
    final = final[["model", "target", "year", "state", "actual", "predicted", "asof"]]
    final.to_csv(OUT / "board_backtest.csv", index=False)
    e = errors_from_predictions(final)
    print(e[e["year"] == 2025].to_string(index=False))

    # 2026: scale B-S6's state forecasts and bands by one factor
    fc = pd.read_csv(SRC / "board_forecast.csv")
    fc = fc[fc["model"] == BASE].copy()
    states = fc[fc["state"] != "US"]
    base_us = states["predicted"].sum()
    total = national_total(chosen, 2026, base_us, us)
    factor = total / base_us
    out = fc.assign(model=NEW)
    for c in ["predicted", "lo80", "hi80"]:
        out[c] = (out[c] * factor).round(0)
    out.loc[out["state"] == "US", "predicted"] = round(total)
    out.to_csv(OUT / "board_forecast.csv", index=False)
    print(f"2026: B-S6 US {base_us:,.0f} -> {total:,.0f} (factor {factor:.4f})")

    labels = {"a_last_year": "last year's NASS US total", "b_mean3": "mean of the last 3 NASS US totals",
              "c_geo_blend": "geometric mean of B-S6's US total and last year's NASS US total"}
    cards = {NEW: {"signals": ["NASS history", "NASS current year", "weather"],
                   "description": (f"B-S6's state split scaled to one national total: {labels[chosen]}. "
                                   "Silage twin of A-G9. Variant picked on 2012-2024 out of 3 fixed up front; "
                                   "2026 bands are B-S6's scaled by the same factor."),
                   "method": "rule (no fitting)", "tier": "B"}}
    (OUT / "board_models.json").write_text(json.dumps(cards, indent=1))


if __name__ == "__main__":
    main()
