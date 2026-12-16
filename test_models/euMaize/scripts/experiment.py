"""EU maize declarations as extra field training data; scored on the 44 Maryland field-years.
Run from repo root: .venv/bin/python test_models/euMaize/scripts/experiment.py
Reuses kernelag.field_model (features, model, scoring) unchanged. No tuning on Maryland."""
from pathlib import Path
import geopandas as gpd, numpy as np, pandas as pd
from kernelag import field_model as fm

REPO = Path(__file__).resolve().parents[3]
DATA, EU = REPO / "data", REPO / "test_models/euMaize/data"
PHYS6 = ["ndmi_before_cut", "green_at_cut", "max_drop_rate", "drydown_days", "peak_to_cut", "ndti_post"]
FEATURESETS = {"kernel6 (field_model.MODEL_FEATURES)": fm.MODEL_FEATURES, "phys6 (other team's list)": PHYS6}


def add_cols(t):
    t = t.copy()
    for c in ["cut_doy", "peak_doy", "drydown_days"]:
        if c not in t: t[c] = np.nan
    t["peak_to_cut"] = t["cut_doy"] - t["peak_doy"]
    return t


def eu_table(labels_file, series_name, source):
    labels = gpd.read_parquet(EU / labels_file)
    series_dir = EU / "kdata/s2_series" / series_name
    if not series_dir.is_dir() or not any(series_dir.glob("*.csv")):
        return None, None
    t = fm.evidence_table(labels, fm.load_series(series_dir)).assign(source=source)
    return add_cols(t), fm.spatial_blocks(labels)


def fit_predict(train, test, feats):
    fit = train[train["assessable"]]
    model = fm.make_model().fit(fit[feats], fit["is_silage"])
    p = np.full(len(test), np.nan); ok = test["assessable"].to_numpy()
    p[ok] = model.predict_proba(test.loc[ok, feats])[:, 1]
    return (np.nan_to_num(p, nan=0.0) >= fm.DECISION_THRESHOLD).astype(int), model


def full_scores(truth, call):
    s = fm.scores(truth, call)
    pr, rc = s["silage_precision"], s["silage_recall"]
    s["silage_f1"] = round(2 * pr * rc / (pr + rc), 3) if pr + rc else float("nan")
    s["balanced_accuracy"] = round((s["silage_recall"] + s["grain_recall"]) / 2, 3)
    return s


def block_cv(train, blocks, feats, folds=5):
    from sklearn.model_selection import GroupKFold
    groups = blocks.reindex(train["field_id"]).to_numpy()
    call = np.zeros(len(train), int)
    for a, b in GroupKFold(n_splits=folds).split(train, groups=groups):
        call[b] = fit_predict(train.iloc[a], train.iloc[b], feats)[0]
    return full_scores(train["is_silage"].to_numpy(), call)


def main():
    qc, qc_blocks = fm.load_training(DATA)
    qc = add_cols(qc.assign(source="quebec_2023"))
    md = add_cols(fm.evidence_table(gpd.read_parquet(DATA / "labels/barc_2021_2023.parquet"),
                                    fm.load_series(DATA / "s2_series/barc_2021_2023")))
    eu, eu_blocks = [], []
    for lf, sn, src in [("nl_fields_2025.parquet", "nl_fields_2025", "netherlands_2025"),
                        ("at_fields_2024.parquet", "at_fields_2024", "austria_2024")]:
        t, b = eu_table(lf, sn, src)
        if t is not None:
            eu.append(t); eu_blocks.append(b.rename(lambda i: i))
    eu_all = pd.concat(eu, ignore_index=True)
    for t in [qc] + eu:
        print(t["source"].iloc[0], len(t), "silage", int(t.is_silage.sum()), "assessable", int(t.assessable.sum()))
    print("maryland", len(md), "silage", int(md.is_silage.sum()), "assessable", int(md.assessable.sum()))

    sets = {"(a) Quebec only": qc, "(b) EU only": eu_all, "(c) Quebec + EU": pd.concat([qc, eu_all], ignore_index=True)}
    for t in eu:
        sets[f"(b') {t['source'].iloc[0]} only"] = t
    rows, cv_rows, coefs = [], [], []
    truth = md["is_silage"].to_numpy()
    for fs_name, feats in FEATURESETS.items():
        for name, train in sets.items():
            call, model = fit_predict(train, md, feats)
            n = train.groupby("source").size().to_dict()
            rows.append({"features": fs_name, "training": name, "n_train": len(train),
                         "n_by_source": "; ".join(f"{k}={v}" for k, v in n.items()),
                         "silage_share_train": round(train.is_silage.mean(), 3), **full_scores(truth, call)})
            coefs.append({"features": fs_name, "training": name,
                          **dict(zip(feats, model.named_steps["logisticregression"].coef_[0].round(2)))})
        for t, b in zip(eu, eu_blocks):
            cv_rows.append({"features": fs_name, "source": t["source"].iloc[0], "check": "held-out 2 km blocks",
                            **block_cv(t, b, feats)})
        cv_rows.append({"features": fs_name, "source": "quebec_2023", "check": "held-out 2 km blocks", **block_cv(qc, qc_blocks, feats)})
    out = REPO / "test_models/euMaize/out"; out.mkdir(exist_ok=True)
    pd.DataFrame(rows).to_csv(out / "maryland_scores.csv", index=False)
    pd.DataFrame(cv_rows).to_csv(out / "in_source_cv.csv", index=False)
    pd.DataFrame(coefs).to_csv(out / "coefficients.csv", index=False)
    feat_means = pd.concat([qc, eu_all, md.assign(source="maryland")]).groupby(["source", "label"])[
        sorted(set(fm.MODEL_FEATURES + PHYS6))].median().round(3)
    feat_means.to_csv(out / "feature_medians.csv")
    pd.set_option("display.width", 250); pd.set_option("display.max_columns", 30)
    cols = ["features", "training", "n_train", "accuracy", "silage_precision", "silage_recall", "silage_f1", "balanced_accuracy", "TP", "FP", "FN", "TN"]
    print(pd.DataFrame(rows)[cols].to_string(index=False))
    print(pd.DataFrame(cv_rows)[["features", "source", "accuracy", "silage_precision", "silage_recall", "balanced_accuracy"]].to_string(index=False))
    print(feat_means.to_string())


if __name__ == "__main__":
    main()
