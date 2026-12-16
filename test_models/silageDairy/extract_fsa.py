"""Reduce FSA Crop Acreage Data workbooks to one small table: corn acres by state, year and vintage.

Usage: python -I extract_fsa.py <folder with one sub-folder per vintage, e.g. y2023_nov/xxx.xlsx> <out.csv>

The raw workbooks (15-24 MB zipped each) stay outside git; README.md lists their URLs and sha256.
Columns out: year, vintage (nov/sep), data_date, state_fips, planted (planted + failed), failed, prevented,
silage (planted + failed with intended use Silage, called Forage before 2019, code SI/FG in 2011).
"""
import glob
import os
import sys

import openpyxl
import pandas as pd

SILAGE_USES = {"SILAGE", "FORAGE", "SI", "FG"}


def num(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def read_one(path: str) -> pd.DataFrame:
    wb = openpyxl.load_workbook(path, read_only=True)
    ws = wb["county_data"] if "county_data" in wb.sheetnames else wb[wb.sheetnames[0]]
    header, rows = None, []
    for r in ws.iter_rows(values_only=True):
        if header is None:
            if r and "State Code" in [str(c).strip() if c is not None else "" for c in r]:
                header = [str(c).replace("\n", " ").strip() if c is not None else "" for c in r]
                ix = {name: i for i, name in enumerate(header)}
            continue
        if r[ix["State Code"]] is None:
            continue
        crop = str(r[ix["Crop Code"]]).strip().zfill(4)
        if crop != "0041":                        # corn
            continue
        use = str(r[ix["Intended Use"]] or "").strip().upper()
        if "Planted Acres" in ix and "Failed Acres" in ix:   # 2012 on: one row per irrigation practice
            planted, failed, prevented = (num(r[ix["Planted Acres"]]), num(r[ix["Failed Acres"]]),
                                          num(r[ix["Prevented Acres"]]))
        else:                                                 # 2011: irrigated and non-irrigated columns
            planted = num(r[ix["Planted Acres Irrigated"]]) + num(r[ix["Planted Acres Non Irrigated"]])
            failed = num(r[ix["Failed Acres Irrigated"]]) + num(r[ix["Failed Acres Non Irrigated"]])
            prevented = num(r[ix["Prevented Acres Irrigated"]]) + num(r[ix["Prevented Acres Non Irrigated"]])
        rows.append({"state_fips": str(r[ix["State Code"]]).strip().zfill(2), "use": use,
                     "planted": planted + failed, "failed": failed, "prevented": prevented})
    t = pd.DataFrame(rows)
    t["silage"] = t["planted"].where(t["use"].isin(SILAGE_USES), 0.0)
    return t.groupby("state_fips")[["planted", "failed", "prevented", "silage"]].sum().reset_index()


def main(folder: str, out: str) -> None:
    parts = []
    for sub in sorted(glob.glob(os.path.join(folder, "y*_*"))):
        name = os.path.basename(sub)                         # y2023_nov
        year, vintage = int(name[1:5]), name.split("_")[1]
        path = glob.glob(os.path.join(sub, "*.xlsx"))[0]
        t = read_one(path).assign(year=year, vintage=vintage, file=os.path.basename(path))
        print(name, len(t), "states, corn planted", round(t["planted"].sum()), "silage", round(t["silage"].sum()))
        parts.append(t)
    pd.concat(parts)[["year", "vintage", "file", "state_fips", "planted", "failed", "prevented", "silage"]] \
        .round(1).to_csv(out, index=False)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
