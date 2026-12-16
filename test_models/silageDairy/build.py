"""B-S8: B-S6 (smoothed level + drought chopping) plus a small correction from dairy and FSA signals.

Design fixed before looking at any result (no tuning on 2025, no feature search):
  target   r = log(NASS silage acres / B-S6 November prediction), per state and year
  features (all known by 15 November of the forecast year, none is a same-year NASS silage number)
    d_cows        log(milk cows 1 Jan y / milk cows 1 Jan y-1), NASS January Cattle report (0 where NASS
                  stopped publishing the state, 2025 on)
    cows_per_acre log(milk cows 1 Jan y / NASS final corn planted acres y-1)
    fsa_loss      FSA (failed + prevented) / (planted incl. failed + prevented) corn acres, year y,
                  latest FSA vintage released by 15 Nov (1 Nov file; 2 Sep file in 2025, no Oct/Nov file)
    fsa_silage    log(FSA corn silage acres y / same-month vintage y-1), 0 where y-1 has < 2,000 acres,
                  clipped to +-0.7 (FSA covers about half of NASS silage; ratios explode on small bases)
  model    weighted ridge, features standardised on the training years, no intercept (the correction
           averages zero over training years: it moves acres between states and years by signal, it does
           not learn B-S6's average bias), penalty lambda = number of training rows (strong shrinkage),
           weights = last year's NASS silage acres, correction clipped to +-0.25 in logs.
  evaluation  leave one year out over 2012-2024 (train on the other 2012-2024 years); headline 2013-2024.
              2025 scored once, model trained on 2012-2024. 2026 forecast trained on 2012-2025.

Usage: .venv/bin/python test_models/silageDairy/build.py
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from board.sources import errors_from_predictions  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
QS = REPO / "data" / "Quickstats Data"
BOARD = REPO / "test_models" / "boardExport" / "out"
FEATURES = ["d_cows", "cows_per_acre", "fsa_loss", "fsa_silage"]
CLIP = 0.25


def num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.astype(str).str.replace(",", "").str.strip(), errors="coerce")


def milk_cows() -> pd.DataFrame:
    t = pd.read_csv(QS / "milk_cow_inventory_state_2000_2026.csv", dtype=str, low_memory=False)
    t = t[(t["agg_level_desc"] == "STATE") & (t["short_desc"] == "CATTLE, COWS, MILK - INVENTORY")
          & (t["reference_period_desc"] == "FIRST OF JAN") & (t["state_alpha"] != "OT")]
    return pd.DataFrame({"state": t["state_alpha"], "year": t["year"].astype(int), "cows": num(t["Value"])})


def corn_planted() -> pd.DataFrame:
    t = pd.read_csv(QS / "corn_planted_acres_state_2000_2026.csv", dtype=str, low_memory=False)
    t = t[(t["agg_level_desc"] == "STATE") & (t["short_desc"] == "CORN - ACRES PLANTED")
          & (t["reference_period_desc"] == "YEAR")]
    return pd.DataFrame({"state": t["state_alpha"], "year": t["year"].astype(int), "planted": num(t["Value"])})


def fips_to_alpha() -> dict:
    t = pd.read_csv(QS / "milk_cow_inventory_state_2000_2026.csv", dtype=str, low_memory=False,
                    usecols=["state_alpha", "state_fips_code", "agg_level_desc"])
    t = t[t["agg_level_desc"] == "STATE"].drop_duplicates("state_alpha")
    return dict(zip(t["state_fips_code"].str.zfill(2), t["state_alpha"]))


def fsa_features(years: range) -> pd.DataFrame:
    f = pd.read_csv(HERE / "data" / "fsa_corn_state.csv", dtype={"state_fips": str})
    f["state"] = f["state_fips"].str.zfill(2).map(fips_to_alpha())
    f = f.dropna(subset=["state"]).set_index(["year", "vintage", "state"])
    rows = []
    for y in years:
        have = set(f.loc[y].index.get_level_values(0)) if y in f.index.get_level_values(0) else set()
        loss_v = "nov" if "nov" in have else "sep"                                # latest by 15 Nov
        prior = set(f.loc[y - 1].index.get_level_values(0)) if (y - 1) in f.index.get_level_values(0) else set()
        both = [v for v in ("nov", "sep") if v in have and v in prior]
        cur = f.loc[(y, loss_v)]
        loss = (cur["failed"] + cur["prevented"]) / (cur["planted"] + cur["prevented"])
        if both:
            a, b = f.loc[(y, both[0])]["silage"], f.loc[(y - 1, both[0])]["silage"]
            ratio = np.log((a + 1) / (b.reindex(a.index) + 1)).clip(-0.7, 0.7)
            ratio = ratio.where(b.reindex(a.index) >= 2000, 0.0)
        else:
            ratio = pd.Series(0.0, index=cur.index)
        rows.append(pd.DataFrame({"year": y, "state": cur.index, "fsa_loss": loss.values,
                                  "fsa_silage": ratio.reindex(cur.index).fillna(0.0).values,
                                  "fsa_loss_vintage": loss_v, "fsa_silage_vintage": both[0] if both else ""}))
    return pd.concat(rows, ignore_index=True)


def feature_table(base: pd.DataFrame) -> pd.DataFrame:
    cows = milk_cows().set_index(["state", "year"])["cows"]
    plant = corn_planted().set_index(["state", "year"])["planted"]
    t = base.copy()
    key = list(zip(t["state"], t["year"]))
    prev = list(zip(t["state"], t["year"] - 1))
    c_now, c_prev = cows.reindex(key).values, cows.reindex(prev).values
    t["cows_reported"] = ~np.isnan(c_now)
    # Where NASS no longer publishes a state's January herd (2025 on), carry the last known count.
    last = cows.groupby(level=0).apply(lambda s: s.droplevel(0).sort_index())
    def carried(state, year):
        s = last.get(state)
        if s is None:
            return np.nan
        s = s[s.index <= year].dropna()
        return s.iloc[-1] if len(s) else np.nan
    c_now = np.where(np.isnan(c_now), [carried(s, y) for s, y in key], c_now)
    c_prev = np.where(np.isnan(c_prev), [carried(s, y - 1) for s, y in key], c_prev)
    t["d_cows"] = np.log(c_now / c_prev)
    t["cows_per_acre"] = np.log(np.maximum(c_now, 100) / plant.reindex(prev).values)
    t = t.merge(fsa_features(range(int(t["year"].min()), int(t["year"].max()) + 1)), on=["state", "year"],
                how="left")
    t["d_cows"] = t["d_cows"].fillna(0.0)
    for c in ["cows_per_acre", "fsa_loss"]:                       # missing: the training mean (set to 0 after standardising)
        t[c] = t[c].astype(float)
    t["fsa_silage"] = t["fsa_silage"].fillna(0.0)
    return t


def fit(train: pd.DataFrame) -> dict:
    X = train[FEATURES].astype(float)
    w = train["weight"].to_numpy()
    w = w / w.sum() * len(w)
    mu = (X.fillna(X.mean()) * w[:, None]).sum() / w.sum()
    Xf = X.fillna(mu)
    sd = np.sqrt(((Xf - mu) ** 2 * w[:, None]).sum() / w.sum()).replace(0, 1.0)
    Z = ((Xf - mu) / sd).to_numpy()
    y = train["r"].to_numpy()
    lam = float(len(y))
    beta = np.linalg.solve(Z.T @ (Z * w[:, None]) + lam * np.eye(Z.shape[1]), Z.T @ (w * y))
    return {"mu": mu, "sd": sd, "beta": beta}


def correct(model: dict, rows: pd.DataFrame) -> np.ndarray:
    X = rows[FEATURES].astype(float).fillna(model["mu"])
    Z = ((X - model["mu"]) / model["sd"]).to_numpy()
    return np.clip(Z @ model["beta"], -CLIP, CLIP)


def summary(pred: pd.DataFrame, years) -> dict:
    e = errors_from_predictions(pred[pred["year"].isin(years)])
    out = {}
    for m, g in e.groupby("model"):
        out[m] = {"state_error_mean": round(g["state_error_pct"].mean(), 2),
                  "us_abs_error_mean": round(g["us_error_pct"].abs().mean(), 2),
                  "us_error_mean": round(g["us_error_pct"].mean(), 2)}
    return out, e


def main() -> None:
    OUT.mkdir(exist_ok=True)
    bt = pd.read_csv(BOARD / "board_backtest.csv")
    base = bt[(bt["model"] == "B-S6") & (bt["asof"] == "nov")][["year", "state", "actual", "predicted"]].copy()
    fc = pd.read_csv(BOARD / "board_forecast.csv")
    f26 = fc[(fc["model"] == "B-S6") & (fc["state"] != "US")][["state", "predicted", "lo80", "hi80"]]
    base = pd.concat([base, f26[["state", "predicted"]].assign(year=2026, actual=np.nan)], ignore_index=True)
    last = bt[(bt["model"] == "B-S6") & (bt["asof"] == "nov")].set_index(["state", "year"])["actual"]
    base["weight"] = last.reindex(list(zip(base["state"], base["year"] - 1))).values
    base["weight"] = base["weight"].fillna(base["predicted"]).clip(lower=1000)
    base["r"] = np.log(base["actual"] / base["predicted"])
    t = feature_table(base)
    t.round(5).to_csv(OUT / "features.csv", index=False)

    hist = t[t["year"].between(2012, 2024)]
    parts, coefs = [], []
    for y in range(2012, 2025):                                    # leave one year out
        m = fit(hist[hist["year"] != y])
        test = hist[hist["year"] == y]
        parts.append(test.assign(pred_s8=test["predicted"] * np.exp(correct(m, test))))
        coefs.append(dict(zip(FEATURES, m["beta"]), held_out=y))
    loyo = pd.concat(parts)

    m24 = fit(hist)                                                 # 2025: trained on 2012-2024, scored once
    t25 = t[t["year"] == 2025]
    t25 = t25.assign(pred_s8=t25["predicted"] * np.exp(correct(m24, t25)))
    m25 = fit(t[t["year"].between(2012, 2025)])                     # 2026 forecast: trained on 2012-2025
    t26 = t[t["year"] == 2026]
    k26 = np.exp(correct(m25, t26))
    t26 = t26.assign(pred_s8=t26["predicted"] * k26, k=k26)

    rows = pd.concat([loyo, t25])
    long = pd.concat([rows.assign(model="B-S6", target="silage")[["model", "target", "year", "state", "actual", "predicted"]],
                      rows.assign(model="B-S8", target="silage", predicted=rows["pred_s8"])[
                          ["model", "target", "year", "state", "actual", "predicted"]]])
    s_1324, e_all = summary(long, range(2013, 2025))
    s_1224, _ = summary(long, range(2012, 2025))
    s_25, _ = summary(long, [2025])
    keep = (s_1324["B-S8"]["state_error_mean"] < s_1324["B-S6"]["state_error_mean"]
            and s_1224["B-S8"]["state_error_mean"] < s_1224["B-S6"]["state_error_mean"])

    board = rows.assign(model="B-S8", target="silage", predicted=rows["pred_s8"].round(0), asof="nov")
    board[["model", "target", "year", "state", "actual", "predicted", "asof"]].to_csv(OUT / "board_backtest.csv", index=False)
    f = t26.merge(f26[["state", "lo80", "hi80"]], on="state", how="left")
    fo = pd.DataFrame({"model": "B-S8", "target": "silage", "state": f["state"], "predicted": f["pred_s8"].round(0),
                       "lo80": (f["lo80"] * f["k"]).round(0), "hi80": (f["hi80"] * f["k"]).round(0)})
    us6 = fc[(fc["model"] == "B-S6") & (fc["state"] == "US")].iloc[0]
    k_us = fo["predicted"].sum() / f["predicted"].sum()
    fo = pd.concat([fo, pd.DataFrame([{"model": "B-S8", "target": "silage", "state": "US",
                                       "predicted": round(fo["predicted"].sum()),
                                       "lo80": round(us6["lo80"] * k_us), "hi80": round(us6["hi80"] * k_us)}])])
    fo.to_csv(OUT / "board_forecast.csv", index=False)

    models = json.load(open(BOARD / "board_models.json"))
    entry = dict(models["B-S6"])
    entry.update({"signals": ["NASS history", "NASS current year", "weather", "economy", "FSA"],
                  "description": "B-S6 times a ridge correction from the change in January milk cows, milk cows per "
                                 "corn acre, FSA failed + prevented corn share and the FSA silage-acre change "
                                 "(same-month vintages). Strong shrinkage, no intercept, +-25% cap.",
                  "method": "ridge on log(actual / B-S6), leave-one-year-out"})
    json.dump({"B-S8": entry}, open(OUT / "board_models.json", "w"), indent=1)

    std = dict(zip(FEATURES, m24["beta"]))
    per_unit = {k: std[k] / m24["sd"][k] for k in FEATURES}
    res = {"keep_rule": "B-S8 state error below B-S6 on LOYO 2013-2024 and 2012-2024", "keep": bool(keep),
           "loyo_2013_2024": s_1324, "loyo_2012_2024": s_1224, "score_2025": s_25,
           "coef_std_fit_2012_2024": {k: round(v, 4) for k, v in std.items()},
           "coef_per_unit_fit_2012_2024": {k: round(v, 4) for k, v in per_unit.items()},
           "coef_std_fit_2012_2025": {k: round(v, 4) for k, v in zip(FEATURES, m25["beta"])},
           "loyo_coef_sign_counts": {k: {"pos": int(sum(c[k] > 0 for c in coefs)),
                                         "neg": int(sum(c[k] < 0 for c in coefs))} for k in FEATURES},
           "us_2026": {"B-S6_state_sum": round(f["predicted"].sum()), "B-S8": round(fo.iloc[-1]["predicted"])}}
    json.dump(res, open(OUT / "results.json", "w"), indent=1)
    e_all.to_csv(OUT / "errors_by_year.csv", index=False)
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
