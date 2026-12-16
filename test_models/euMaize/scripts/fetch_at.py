"""Page through AMA INVEKOS Schläge OGC API Features with a CQL2 filter and bbox; follow 'next' links.
Usage: python fetch_at.py <collection> <name> <bbox> <out.json>"""
import json, sys, urllib.parse, requests
coll, name, bbox, out = sys.argv[1:5]
url = (f"https://gis.lfrz.gv.at/api/geodata/i009501/ogc/features/v1/collections/{coll}/items?" +
       urllib.parse.urlencode({"f": "json", "limit": 100, "filter": f"snar_bezeichnung='{name}'",
                               "filter-lang": "cql2-text", "bbox": bbox}))
feats = []
while url:
    d = requests.get(url, timeout=120).json()
    feats += d["features"]
    url = next((l["href"] for l in d.get("links", []) if l.get("rel") == "next"), None)
    if not d["features"]:
        break
print(name, d.get("numberMatched"), len(feats), len({f["properties"]["geo_id"] for f in feats}))
json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w"))
