"""Publish the kernel6 Maryland scores as field models on the model board.

Reads out/maryland_scores.csv (written by experiment.py) and writes out/board_field.csv in the
board's field-model format (see board/sources.py field_models()). Only the three main runs that use
our current feature list (kernel6) are published: Quebec only, EU only, Quebec + EU.

Run: .venv/bin/python test_models/euMaize/scripts/board_export.py
"""

from __future__ import annotations

from math import sqrt
from pathlib import Path

import pandas as pd

OUT = Path(__file__).resolve().parent.parent / "out"

RUNS = {  # training label in maryland_scores.csv -> board name
    "(a) Quebec only": "Field: Quebec only training",
    "(b) EU only": "Field: EU only training",
    "(c) Quebec + EU": "Field: Quebec + EU training",
}


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson score interval for k correct out of n."""
    p = k / n
    centre = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return centre - half, centre + half


def main() -> None:
    scores = pd.read_csv(OUT / "maryland_scores.csv")
    scores = scores[scores["features"].str.startswith("kernel6") & scores["training"].isin(RUNS)]
    rows = []
    for _, r in scores.iterrows():
        n = int(r["n_grain"] + r["n_silage"])
        correct = int(r["TP"] + r["TN"])
        lo, hi = wilson(correct, n)
        note = (f"{correct}/{n} correct, 95% interval [{lo:.2f}, {hi:.2f}]; "
                f"balanced accuracy {r['balanced_accuracy']}, false-positive rate {r['false_positive_rate']}. "
                f"Trained on {r['n_train']} declared parcels ({r['n_by_source']}). "
                f"Caveat: Maryland already inspected while building the model; only {n} field-years; "
                f"the three runs' intervals overlap.")
        rows.append({"model": RUNS[r["training"]],
                     "evaluated_on": f"Maryland BARC, {n} field-years (proxy labels)",
                     "n_fields": n, "silage_precision": r["silage_precision"],
                     "silage_recall": r["silage_recall"], "silage_f1": r["silage_f1"],
                     "accuracy": r["accuracy"], "status": "EU training test", "note": note})
    out = pd.DataFrame(rows).set_index("model").loc[list(RUNS.values())].reset_index()
    out.to_csv(OUT / "board_field.csv", index=False)
    print(f"wrote {len(out)} rows to {OUT / 'board_field.csv'}")


if __name__ == "__main__":
    main()
