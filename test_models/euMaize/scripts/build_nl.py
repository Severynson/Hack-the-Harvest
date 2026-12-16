"""Build NL 2025 grain/silage maize parcel set from BRP gewaspercelen (PDOK WFS).
Usage: python build_nl.py <raw_dir> <out_parquet> <n_cells>
Grain = gewascode 316 'Mais, korrel-'; silage = 259 'Mais, snij-'. Parcels >= 2 ha.
Cells: 10 km RD-New squares densest in grain parcels; silage fetched by bbox in those cells, sampled to <= 1.5x grain."""
import sys, glob, json, os, subprocess, geopandas as gpd, pandas as pd
raw, out, ncells = sys.argv[1], sys.argv[2], int(sys.argv[3])
WFS = "https://service.pdok.nl/rvo/brpgewaspercelen/wfs/v1_0"

def cells_of(u):
    c = u.geometry.representative_point()
    return (c.x // 10000).astype(int).astype(str) + "_" + (c.y // 10000).astype(int).astype(str)

g = pd.concat([gpd.read_file(f) for f in sorted(glob.glob(raw + "/korrel_*.json"))]).to_crs(28992)
g["key"] = g.geometry.centroid.round(1).astype(str); g = g.drop_duplicates("key")
g = g[g.area >= 2e4].copy(); g["cell"] = cells_of(g)
top = g.groupby("cell").size().sort_values(ascending=False).head(ncells).index.tolist()
grain = g[g.cell.isin(top)].assign(label="grain")
parts = [grain]
for cell in top:
    x, y = (int(v) * 10000 for v in cell.split("_"))
    f = f"{raw}/snij_{cell}.json"
    if not os.path.exists(f):
        flt = ("<Filter><And><PropertyIsEqualTo><PropertyName>gewascode</PropertyName><Literal>259</Literal></PropertyIsEqualTo>"
               f"<BBOX><PropertyName>geom</PropertyName><gml:Envelope xmlns:gml='http://www.opengis.net/gml/3.2' srsName='EPSG:28992'>"
               f"<gml:lowerCorner>{x} {y}</gml:lowerCorner><gml:upperCorner>{x+10000} {y+10000}</gml:upperCorner></gml:Envelope></BBOX></And></Filter>")
        subprocess.run(["curl", "-s", "-m", "120", "-o", f, "-G", WFS, "--data-urlencode", "service=WFS", "--data-urlencode", "version=2.0.0",
                        "--data-urlencode", "request=GetFeature", "--data-urlencode", "typeNames=brpgewaspercelen:BrpGewas",
                        "--data-urlencode", "outputFormat=application/json", "--data-urlencode", "count=2000",
                        "--data-urlencode", "FILTER=" + flt], check=True)
    s = gpd.read_file(f).to_crs(28992)
    s = s[s.area >= 2e4].copy(); s["cell"] = cells_of(s); s = s[s.cell == cell]
    n = min(len(s), int(1.5 * (grain.cell == cell).sum()) + 5)
    parts.append(s.sample(n, random_state=0).assign(label="silage"))
    print(cell, (grain.cell == cell).sum(), len(s), n, flush=True)
fields = pd.concat(parts, ignore_index=True)[["label", "cell", "gewascode", "geometry"]]
fields = gpd.GeoDataFrame(fields, geometry="geometry", crs=28992).to_crs(4326)
fields["field_id"] = ["nl" + str(i) for i in range(len(fields))]; fields["year"] = 2025
fields.to_parquet(out); print(fields.label.value_counts().to_dict())
