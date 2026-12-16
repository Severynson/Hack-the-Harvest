# Sources (euMaize exploration)

All downloads live under `test_models/euMaize/data/` in their own subfolders and are treated as untrusted data.

## Netherlands: BRP gewaspercelen 2025 (used)
- Publisher: RVO (Rijksdienst voor Ondernemend Nederland), served by PDOK.
- Service: WFS `https://service.pdok.nl/rvo/brpgewaspercelen/wfs/v1_0`, layer `brpgewaspercelen:BrpGewas`. It holds only the latest year (2025, status "Definitief").
- Classes: `gewascode 316` "Mais, korrel-" = grain; `gewascode 259` "Mais, snij-" = silage. Code 317 (corn cob mix, 1,525 parcels) was left out.
- Counts nationally: 3,992 grain parcels and 95,192 silage parcels.
- Query: all 316 parcels (4 pages of 1,000, EPSG:4326). Then 259 parcels by BBOX filter inside the 8 densest 10 km RD-New cells for grain parcels of at least 2 ha.
- Raw files: `data/nl_brp_2025_raw/`. Sample: `data/nl_fields_2025.parquet`, with 287 grain and 464 silage parcels.
- License: CC0 1.0 (PDOK / RVO open data, https://www.pdok.nl/introductie/-/article/basisregistratie-gewaspercelen-brp-).

## Austria: INVEKOS Schläge 2024-2 (used)
- Publisher: AMA (Agrarmarkt Austria), served by LFRZ.
- Service: OGC API Features `https://gis.lfrz.gv.at/api/geodata/i009501/ogc/features/v1/collections/i009501:invekos_schlaege_2024_2_polygon/items`.
- Query: CQL2 `filter=snar_bezeichnung='KÖRNERMAIS'` (snar_code 105, grain) or `'SILOMAIS'` (snar_code 109, silage). Bbox `13.35,48.12,13.65,48.32` (Innviertel, Upper Austria). Pages of 100 follow the `next` links.
- The plain `snar_bezeichnung=` query parameter is ignored by the server. Only the CQL2 `filter` works.
- In the bbox: 1,310 grain and 1,508 silage Schläge; 691 and 667 of them are at least 2 ha. A random sample of 400 per class was kept.
- Raw files: `data/at_invekos_2024_raw/`. Sample: `data/at_fields_2024.parquet`.
- License: CC BY 4.0 (data.gv.at, "INVEKOS Schläge Österreich").

## France: RPG (tried, not usable)
- Service: IGN Géoplateforme WFS `https://data.geopf.fr/wfs/ows`, layers `RPG.2023/2024/LATEST:parcelles_graphiques`.
- `code_cultu='MIS'` returns 710k to 769k parcels. `code_cultu='MIE'` (maïs ensilage) returns 0 parcels in 2023, 2024 and LATEST.
- The public RPG therefore does not separate silage maize from grain maize, so France was dropped.

## Sentinel-2
- Microsoft Planetary Computer STAC `sentinel-2-l2a` (anonymous signed URLs). Pulled with `kernelag.s2_series` unchanged.
- Output: `KERNEL_DATA_DIR=test_models/euMaize/data/kdata`, file `kdata/s2_series/<name>/<cell>_<year>.csv`.
- License: Copernicus Sentinel data terms (free, full and open).
