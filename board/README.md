# Model board

One page that shows every model in the repo: a leaderboard by backtest error, side-by-side charts,
the 2026 forecasts and the satellite field models. It reads the files the models already wrote, so
nothing reruns. It needs no GPU, no language model and no network.

```bash
# from the repository root, with the project environment
uv pip install --python .venv/bin/python -r requirements.txt fastapi uvicorn   # once
PROJ_NETWORK=OFF .venv/bin/python board/app.py                                 # http://localhost:7870
```

Press **Refresh** on the page after a model finishes a run.

## Tabs

- **Map** (opens first): a US map you can drag, zoom (scroll, pinch, double-click, the slider,
  + / −, or Shift-drag a box) and click. Zoom into a county map to read county names and values.
  Pick a layer in "Show me" (a searchable list with a one-line description of each map); a box under
  the map explains it in plain words. "? How to use" replays a short guided tour.
  **Find your area**: type a town, ZIP or county (or press 📍) to drop a pin; the side panel shows milk
  cows and silage in that county and within 25 / 50 / 100 miles, the biggest dairy counties nearby,
  the season's weather, the state's 2026 forecast and the next satellite pictures of that spot
  (town and ZIP lookups use OpenStreetMap's geocoder from the browser; county names work offline).
  **Briefing mode** (header button): the five-minute USDA talk, 11 steps on the live map. Each step answers one of
  USDA's asks (two numbers, earlier, how confident, why or why not, a new signal) with number tiles, a source line and
  a map view. Every number is read from the board's data; a step shows "—" if its data is missing.
  Use the arrows, Space or Next to advance. Keys 1–9 and 0 jump to a step. Home and End go to the first and
  last slides. Press **N** on the [standalone dashboard](https://rakd23-kernel-board.hf.space/) for a
  synchronized timer, pointing cues, a short script and explanations of each equation. Inside the Hugging
  Face page, **N** opens the corresponding page of the PDF. Esc exits. The live script is in `board/story.js`
  and team names come from `board/team.json`. The **Briefing guide (PDF)** link beside Briefing mode opens
  the [four-page script](briefing-guide.pdf) and is also available in the offline snapshot.
  In the [two-speaker transcript](../DOCS/presentation_usda.md), Speaker 1 covers slides 1–6 and
  hands off to Speaker 2 for slides 7–11 at 2:28. The script allows 4:55 for the talk.
  The map moves from the national forecast to state examples, including the offsetting 2025 silage misses
  in Iowa and Wisconsin and the drought replay in Illinois. It hides saved pins and overlays while presenting
  and restores the original view on exit. The map respects the browser's reduced motion preference.
  **What if a drought hits?** (layer): replay 2012/2020/2023 or pick a yield loss; the headline silage
  model's drought term (`board/drought.py`, same gamma as B-S6) adds the acres farmers would chop.
  **Feed stress watch** (layer): milk cows in counties with a dry May-Sep (rain vs the county's normal,
  only where summer rain normally tops 150 mm).
  **Silage or grain?** (button): USDA's 44 labeled Maryland field-years with their Sentinel-2 greenness
  and the caveman call (`board/fields_md.json`, built by `board/build_fields.py`), and a live lookup for
  any spot (`/api/field`, needs pystac-client, planetary-computer, rasterio and network; 20-60 s).
  The map button opens the live picker directly. On slide 9, **From space**, compare Field 280
  (silage, 11 days) with Field 24 (grain, 26 days). Both are 2021 observations at USDA's Beltsville
  research farm in Maryland. The 44 tests cover 34 distinct fields across three seasons.
  Then choose **Any field in the US (live)**. For a reproducible example,
  enter `39.02840, -76.88785`, click **Set pin**, choose **2021**, then **Check this field**.
  The live sample covers a 45 m radius at the center of Maryland field 280. The saved example uses
  its full outline. A county name opens the county center for navigation. Choose a cornfield on the
  aerial image before running the classifier.
  **One-page brief**: button in a state's panel; opens a printable page.
  **Overlays**: Farms (dot density from the 2022 Census: gold = corn acres, white = milk cows; denser as you
  zoom in), Cities (more names as you zoom; click one to make it your area), Highways (interstate shields,
  US highways once zoomed in, hover highlights a whole route).
  **Satellites** overlay: every strip Sentinel-2A/2B/2C and Landsat 8/9 photograph over the lower 48
  on a day (yesterday / today / tomorrow), drawn at its real swath width, with a pass list and a
  timeline you can replay. Computed in the browser from `board/tle.json`; refresh that file now and then. Layers: each model's
  2026 forecast, change vs last year, where the models disagree, NASS history (with Play), dairy
  cows and silage acres by county (USDA Census 2017/2022; counties USDA withholds are estimated and marked ≈), county rain, heat and first frost by year,
  state drought / crop condition / insurance losses, when silage gets chopped (2026 pace vs usual),
  corn crop value and price, where the satellite looks, and backtest error by state. Clicking a state zooms in and
  opens its history, every model's 2026 forecast and which models have called it best. KPI tiles
  on top: US totals, model count, Tier A/B progress, best backtest so far.
- **How the models work**: the three models we use (grain, silage, satellite field check), each with how it
  works in three steps, why it was picked, and what it is strong and weak at. Below them, every other model on the
  board, sorted into plain-English groups ("Start from FSA reports", "Learn from many signals", ...). Each group shows
  the alternative with the most shared years, breaking ties by lower mean state error. Both bars identify the
  exported models and use the same pre-holdout years. The text is in `board/explain.json`
  (served at `/api/explain`). A new model with no group is listed under
  "Not yet in a group" until it is added to a group's `members`.
- **Tier A / B**: the planned candidates from the tier plan (`board/catalog.json`), grouped by tier
  and crop, under the "bars to clear" (NASS's November forecast, same as last year, our current
  silage model; read from `data/models/state_model_backtest.csv`). Each candidate shows "awaiting
  results" until it is published under its ID, then fills in: years, state and US error, the 2025
  held-out score, the selection rule against the tier's baseline (gain must exceed 2 × the standard
  error of the yearly differences), and its 2026 US total. Switch forecast date (Sep / Oct / Nov 15)
  and backtest years at the top.
- **Leaderboard**: every state-level model for silage or grain, ranked by mean state error over the
  years you pick. Filter by signal (weather, economy, satellite, NASS history), by folder or by name.
  Click a row for its inputs and per-year errors. Tick boxes to compare.
- **Compare**: state error and US error by year for up to 8 ticked models, with a hover readout.
- **2026 forecast**: each model's US total with its 80% range, and every state side by side.
- **Field models (satellite)**: field classifiers scored on labeled fields (precision, recall, F1),
  grouped by the field set they were scored on.
- **Add a model**: the two-line recipe below.

## Metrics

Same definitions as `kernelag.state_model.state_error`:

- **State error %** = 100 × sum(|predicted − actual|) / sum(actual) over the states in a year.
- **US error %** = 100 × (sum(predicted) − sum(actual)) / sum(actual). The leaderboard averages its
  size; the Compare chart shows the sign.

Folders that store raw predictions (`test_models/accuracy/state`) are scored with these formulas;
folders that store per-year errors are shown as stored. Each model's detail panel says which.

## Adding a model

At the end of your script:

```python
from board.publish import publish

publish("test_models/myModel/out",
        predictions=preds,   # columns: model, target, year, state, actual, predicted
        forecast=fc_2026,    # columns: model, target, state, predicted[, lo80, hi80]  ("US" row allowed)
        cards={"ridge_weather": {"signals": ["weather", "NASS history"],
                                 "features": ["reversion", "d_drought", "rain_anom"],
                                 "description": "Ridge on last year's change plus drought and rain."}})
```

For a Tier A/B candidate, use its ID as the model name (`model="A-S2"`, `target="silage"`) and add an
`asof` column (`sep`, `oct` or `nov`) to the predictions if you replay several forecast dates.

This writes `board_backtest.csv`, `board_forecast.csv` and `board_models.json` into that folder. Any
folder with those files is picked up automatically. One folder can hold many models (one `model` name
per row). A field classifier writes `board_field.csv` with `model, evaluated_on, n_fields,
silage_precision, silage_recall, silage_f1, accuracy`.

## Folders read today

`data/models` (kernel pipeline), `test_models/danielModel`, `test_models/accuracy/state`,
`test_models/accuracy/national` (US only), `test_models/testModel`, `test_models/codexFieldBaseline`,
`autoresearch/ledger`. Their loaders are in `board/sources.py`. If a folder changes format, its loader
reports the problem at the top of the page and the rest of the board still loads.

## Map data

State outlines: `board/us_states.json`, pre-projected Albers USA paths built from the npm package
`us-atlas@3` (`states-albers-10m.json`, US Census cartographic boundaries; ISC license, © Michael
Bostock). NASS history and season signals: `data/panel/state_year.csv` (`kernelag.state_panel`).
Everything is local, so the map works offline.

## Sharing it (no server needed)

    python board/export_static.py

writes `board/kernel_board_snapshot.html`: the whole board in one file, with the data as of that
moment. Open it in any browser or host it anywhere. Rerun after new results land.

County and harvest layers come from `board/extras.py` (Quick Stats exports, `data/weather/county_season`,
the BARC field file). County outlines: `board/us_counties.topo.json` from `us-atlas@3` (ISC).

## Overlays (top right of the map)

- **Highways**: Interstates (gold) and US highways from Natural Earth 10m roads (public domain),
  `board/roads.json`.
- **Satellites (live)**: Sentinel-2A/2B/2C and Landsat 8/9, positioned in the browser every 2 seconds
  from their published orbital elements (`board/tle.json`, fetched 2026-11-15 from n2yo.com; checksums
  verified) with `satellite.js` (MIT, bundled as `board/satellite.min.js`). The shaded band is the strip
  each one images. Elements older than a few days give an approximate position; the card says how old.
  Refresh `tle.json` for exact positions.
- **Export routes**: the navigable rivers barges use (Natural Earth 10m rivers, public domain), the main
  grain export gateways (Mississippi Gulf, Texas Gulf, Pacific Northwest, rail to Mexico, Great Lakes)
  and sourced facts on where US corn goes, in `board/trade.json` (US Grains Council, Illinois Corn,
  USDA AMS Grain Transportation Report). Update the facts there; each carries its source link.

Plain-English model and folder names: `board/names.json`.

## Hosting it live (Hugging Face Space)

`board/deploy/` holds a Docker Space: it clones this repo (data from `main`, board code from `board`),
starts the board on port 7860 and pulls both every 5 minutes (`BOARD_AUTOPULL`), rereading the models
when anything changed. Open pages pick up new data within 2 minutes. Copy `Dockerfile` and `start.sh`
into a new Docker Space and `SPACE_README.md` as its `README.md`.

**Scorecard** (`/api/scorecard`, `board/scorecard.py`): the headline models A-G9 (grain) and B-S6
(silage) graded once against NASS's 2025 final acres, next to a "same as last year" baseline (each
state's NASS final for the year before, from the same file). Errors use the leaderboard formula
(`errors_from_predictions`), so numbers match it. It also gives per-state 2025 misses, silage share
of corn acres, error by year 2012-2025 and the Sep/Oct/Nov lead-time curve. The board reads 2025 intervals from
`test_models/intervals2025/out` when available.

**Silage acres by county, 2026 (Map tab, "Our forecast").** Not a county model: each state's 2026
silage forecast from the headline model (B-S6, with its 80% range) is split by the share of that
state's corn-for-silage acres each county had in the 2022 Census of Agriculture. Built by
`test_models/countySilage/build_county_silage.py` into `test_models/countySilage/out/county_silage_2026.csv`
and served by `board/extras.py` as `county.silage_2026` (`{fips: [acres, lo80, hi80, share, estimated]}`).
Counties USDA withheld ("(D)") share the state's leftover Census acres by their 2022 corn-for-grain
acres (shown with ≈); withheld counties with no grain number stay empty ("—").

## Reproducing the model guide

Run `.venv/bin/python board/export_static.py` from the repository root, then
`.venv/bin/python -m pytest -q tests/test_board_guide.py`. The export uses local projection data
and rejects non-finite numbers. Node runs the comparison checks. Performance comes from the
tracked exports. Exact copies of the same state prediction count once.

- **Grain** uses A-G3's inclusive ratio bounds of 0.25 and 4.0. A-G9 reconciles only the states
  that passed those checks and have positive current FSA acres. See `guarded` in
  `test_models/ownModels/grain/run.py` and `national_reconciliation` in
  `test_models/variations/grain_variants/run.py` at submission commit `9541532`.
- **Silage** uses `SC_B` in `test_models/variations/silage_combos/run.py` and
  `kernelag/silage_level.py` at the same commit. The fixed threshold is 0.10. The 2026
  parameter row in `test_models/variations/silage_combos/out/params.csv` can be checked with
  `git show 9541532:test_models/variations/silage_combos/out/params.csv | grep '^SC_B,nov,2026,'`.
  The board uses the published 6,259,600-acre US total. The notebook on `main` at `b340340`
  shifts a table ending in 2025 before adding the 2026 row, losing the prior grain acreage
  for that forecast. Reindex through 2026 before shifting to reproduce the board's drought term.
- **Baseline comparisons** average annual state errors over 2013–2024. The board export starts
  in 2012, so copying the prior year first becomes possible in 2013. The separate 2025 holdout
  stays out of these averages and win counts.
- **Field calls** use `board/fieldrule.py` and `board/fields_md.json`. Each observation is one
  labeled field in one year. The Maryland sample includes repeat visits to the same fields.
