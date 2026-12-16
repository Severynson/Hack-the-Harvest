import sys, glob, geopandas as gpd, pandas as pd
raw = sys.argv[1]
g = pd.concat([gpd.read_file(f) for f in sorted(glob.glob(raw + "/korrel_*.json"))])
g = g.drop_duplicates("id") if "id" in g else g
print(len(g), g.crs)
u = g.to_crs(28992); u["ha"] = u.area / 1e4
u = u[u.ha >= 2]
c = u.geometry.representative_point()
u["cell"] = (c.x // 10000).astype(int).astype(str) + "_" + (c.y // 10000).astype(int).astype(str)
print(len(u)); print(u.groupby("cell").size().sort_values(ascending=False).head(15))
