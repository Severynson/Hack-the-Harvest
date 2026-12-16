"""Build AT 2024 grain/silage maize parcel set (INVEKOS Schläge 2024-2, Innviertel bbox). >= 2 ha, <= N per class.
Usage: python build_at.py <raw_dir> <out_parquet> <n_per_class>"""
import sys, geopandas as gpd, pandas as pd
raw, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
parts = []
for f, lab in [("KÖRN.json", "grain"), ("SILO.json", "silage")]:
    g = gpd.read_file(f"{raw}/{f}")
    if g.crs is None: g = g.set_crs(4326)
    u = g.to_crs(31287); g = g[(u.area >= 2e4).to_numpy()]
    print(lab, len(u), len(g), g.crs)
    parts.append(g.sample(min(n, len(g)), random_state=0).assign(label=lab))
f = pd.concat(parts, ignore_index=True)[["label", "snar_code", "geometry"]]
f = gpd.GeoDataFrame(f, geometry="geometry", crs=parts[0].crs).to_crs(4326)
f["field_id"] = ["at" + str(i) for i in range(len(f))]; f["year"] = 2024
f.to_parquet(out); print(f.label.value_counts().to_dict(), f.total_bounds)
