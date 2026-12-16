"""Silage acres by county, 2026: the state forecast (B-S6) split by each county's 2022 Census share.

This is NOT a county model. Our models forecast whole states. Here each state's 2026 silage forecast
(and its 80% range) is multiplied by the share of that state's corn-for-silage acres each county had in
the 2022 USDA Census of Agriculture.

Census withheld counties ("(D)", to protect individual farms): the state's Census total minus the sum
of its published counties is the acres those counties hold together. That remainder is split among the
withheld counties in proportion to their 2022 Census corn-for-grain acres harvested (a measure of how
much corn the county grows). A withheld county with no published grain number gets no share and is left
empty (shown as "—"), unless none of its state's withheld counties has one: then the remainder is split
evenly among them. Column ``method`` says which rule gave each row: published, by_grain, even, or
withheld (left empty).

Inputs (already in the repo, from NASS Quick Stats):
  data/Quickstats Data/corn_silage_harvested_acres_county_2015_2025.csv
  data/Quickstats Data/corn_silage_harvested_acres_state_2015_2025.csv
  data/Quickstats Data/corn_grain_harvested_acres_county_2015_2025.csv
  test_models/boardExport/out/board_forecast.csv  (model B-S6, target silage)
Output: test_models/countySilage/out/county_silage_2026.csv

Run: .venv/bin/python test_models/countySilage/build_county_silage.py [--force]
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

REPO = Path(__file__).resolve().parents[2]
QS = REPO / "data" / "Quickstats Data"
FORECAST = REPO / "test_models" / "boardExport" / "out" / "board_forecast.csv"
OUT = Path(__file__).resolve().parent / "out" / "county_silage_2026.csv"
YEAR, MODEL = 2022, "B-S6"


def _census(name: str, level: str, util: str) -> pd.DataFrame:
    t = pd.read_csv(QS / name, dtype=str, low_memory=False)
    t = t[(t["source_desc"] == "CENSUS") & (t["year"] == str(YEAR)) & (t["agg_level_desc"] == level)
          & (t["domain_desc"] == "TOTAL") & (t["util_practice_desc"] == util)
          & (t["prodn_practice_desc"] == "ALL PRODUCTION PRACTICES") & (t["statisticcat_desc"] == "AREA HARVESTED")
          & (t["unit_desc"] == "ACRES")].copy()
    t["v"] = pd.to_numeric(t["Value"].str.replace(",", "").str.strip(), errors="coerce")
    if level == "COUNTY":
        t = t[t["county_code"] != "998"]
        t["fips"] = t["state_fips_code"].str.zfill(2) + t["county_code"].str.zfill(3)
    return t


def build() -> pd.DataFrame:
    sil = _census("corn_silage_harvested_acres_county_2015_2025.csv", "COUNTY", "SILAGE")
    tot = _census("corn_silage_harvested_acres_state_2015_2025.csv", "STATE", "SILAGE")
    grain = _census("corn_grain_harvested_acres_county_2015_2025.csv", "COUNTY", "GRAIN").dropna(subset=["v"])
    state_total = dict(zip(tot["state_alpha"], tot["v"]))
    grain_ac = dict(zip(grain["fips"], grain["v"]))

    sil["acres_2022"] = sil["v"]
    sil["method"] = sil["v"].notna().map({True: "published", False: "withheld"})
    for st, g in sil.groupby("state_alpha"):
        wd = g[g["v"].isna()]
        if wd.empty or st not in state_total:
            continue
        left = max(state_total[st] - g["v"].sum(), 0.0)
        w = wd["fips"].map(grain_ac).dropna()
        if w.sum() > 0:
            sil.loc[w.index, "acres_2022"] = left * w / w.sum()
            sil.loc[w.index, "method"] = "by_grain"
        else:
            sil.loc[wd.index, "acres_2022"] = left / len(wd)
            sil.loc[wd.index, "method"] = "even"
    sil["share_of_state"] = sil["acres_2022"] / sil["state_alpha"].map(state_total)

    fc = pd.read_csv(FORECAST)
    fc = fc[(fc["model"] == MODEL) & (fc["target"] == "silage") & (fc["state"] != "US")].set_index("state")
    out = pd.DataFrame({"fips": sil["fips"], "state": sil["state_alpha"], "county": sil["county_name"].str.title(),
                        "share_of_state": sil["share_of_state"].round(6)})
    for col, src in [("acres_2026", "predicted"), ("lo80", "lo80"), ("hi80", "hi80")]:
        out[col] = (out["share_of_state"] * out["state"].map(fc[src])).round(0)
    out["source_year"] = YEAR
    out["method"] = sil["method"].values
    out["acres_2022_census"] = sil["acres_2022"].round(0).values
    return out.sort_values("fips").reset_index(drop=True)


if __name__ == "__main__":
    if OUT.exists() and "--force" not in sys.argv:
        print("exists, skip (use --force):", OUT)
        sys.exit(0)
    d = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    d.to_csv(OUT, index=False)
    print(d.shape, d["method"].value_counts().to_dict(), "null acres:", int(d["acres_2026"].isna().sum()))
    chk = d.groupby("state")["acres_2026"].sum()
    fc = pd.read_csv(FORECAST).query("model == @MODEL and target == 'silage' and state != 'US'").set_index("state")["predicted"]
    print("max |county sum - state forecast|:", float((chk - fc.reindex(chk.index)).abs().max()))
    print(d.head(5).to_string())
