"""Check the guide against the same local exports used by the live and offline boards."""

import base64
import json
import shutil
import subprocess
from pathlib import Path

import pandas as pd
import pytest

from board import app, fieldrule, scorecard

BOARD = Path(app.__file__).parent


@pytest.fixture(scope="module")
def snapshot():
    page = (BOARD / "kernel_board_snapshot.html").read_text()
    assert (BOARD / "story.js").read_text() in page
    payload = page.split("window.__SNAP=", 1)[1].split(";window.__SNAP_TAKEN=", 1)[0]
    data = json.loads(payload)
    json.dumps(data, allow_nan=False)
    return data


def test_briefing_pdf_matches_offline_copy():
    guide = app.briefing_guide()
    assert guide.media_type == "application/pdf"
    assert guide.body.startswith(b"%PDF-")
    assert 'href="/briefing-guide.pdf"' in (BOARD / "page.html").read_text()
    page = (BOARD / "kernel_board_snapshot.html").read_text()
    encoded = page.split('href="data:application/pdf;base64,', 1)[1].split('"', 1)[0]
    assert base64.b64decode(encoded, validate=True) == guide.body


def test_guide_matches_exported_models(snapshot):
    live = app.build_board()
    assert not live["problems"]
    for key in ("catalog", "forecast", "backtest"):
        assert snapshot["/api/board"][key] == live[key]
    guide = snapshot["/api/explain"]
    assert guide == json.loads(app.explain().body)
    models = {m["model_id"]: m["target"] for m in live["models"]}
    members = [(mid, f["crop"]) for f in guide["families"] for mid in f["members"]]
    # The Space reads the submission data branch, which also exports this model.
    hosted = ("kernel/silage/smoothed_chopping", "silage")
    assert len(members) == len(set(members))
    assert set(members) == set(models.items()) | {hosted}
    picks = {h["crop"]: h["model"] for h in guide["headline"] if h["crop"] != "field"}
    assert picks == scorecard.MODELS
    for crop, model in picks.items():
        mid = f"boardExport/{crop}/{model}"
        assert any(r["model_id"] == mid for r in live["forecast"])
        assert any(f.get("ours") and mid in f["members"] for f in guide["families"])


def test_parameters_and_field_calls(snapshot):
    grain, silage, field = snapshot["/api/explain"]["headline"]
    assert "0.25 ≤ r_s ≤ 4.0" in str(grain["math"])
    assert "Σ_{s∈E} p_s" in str(grain["math"])
    assert "θ = {threshold} is fixed" in silage["where"]
    drought = snapshot["/api/drought"]
    assert drought["threshold"] == 0.10
    assert drought == json.loads(json.dumps(app.drought_data()))
    fields = snapshot["/api/fields_md"]
    assert "{cutoff}" in str(field["math"])
    assert fields["cutoff"] == fieldrule.CUTOFF
    calls = [fieldrule.decide(row["features"], True)[0] for row in fields["fields"]]
    assert calls == [row["call"] for row in fields["fields"]]
    assert fields["n"] == len(calls)
    assert fields["correct"] == sum(
        row["truth"] == row["call"] for row in fields["fields"]
    )


def test_exported_state_errors(snapshot):
    # A few exports contain three identical copies of each state observation.
    raw = pd.read_csv(scorecard.BACKTEST).drop_duplicates()
    raw = raw[raw["state"] != "US"]
    keys = ["target", "model", "asof", "year"]
    assert not raw.duplicated(keys + ["state"]).any()
    raw["miss"] = (raw.predicted - raw.actual).abs()
    totals = raw.groupby(keys).agg({"miss": "sum", "actual": "sum", "state": "size"})
    scores = pd.DataFrame(snapshot["/api/board"]["backtest"])
    saved = scores[scores.source == "boardExport"].set_index(keys).sort_index()
    assert saved.n_states.equals(totals.state)
    assert saved.state_error_pct.to_numpy() == pytest.approx(
        100 * totals.miss / totals.actual, abs=0.00501
    )
    states = pd.DataFrame(snapshot["/api/map"]["state_predictions"])
    assert not states.duplicated().any()


def test_comparison_years(snapshot):
    """Exercise the actual JS with missing years, zeros, the holdout, and the exported scorecard."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("Node is needed to exercise the dashboard JavaScript")
    script = """
const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const ctx = {mean: a => a.length ? a.reduce((s,v) => s+v, 0)/a.length : null};
vm.runInNewContext(fs.readFileSync("story.js", "utf8"), ctx);
const gap = ctx.compareYears({2011:0,2012:null,2013:7,2014:3}, {2011:4,2012:1,2014:1});
assert.equal(gap.period, "2011, 2014");
assert.equal(gap.a, 1.5);
assert.equal(gap.b, 2.5);
assert.equal(gap.wins, 1);
assert.equal(ctx.barPercent(1.6849999999999998), "1.69%");
assert.equal(ctx.compareYears({2011:1}, {2012:1}).a, null);
const sc = JSON.parse(fs.readFileSync(0, "utf8"));
console.log(JSON.stringify(sc.summary.map(s => ctx.baselinePair(sc, s.crop))));
"""
    card = snapshot["/api/scorecard"]
    result = subprocess.run(
        [node, "-e", script],
        input=json.dumps(card),
        cwd=BOARD,
        check=True,
        capture_output=True,
        text=True,
    )
    for summary, pair in zip(card["summary"], json.loads(result.stdout), strict=True):
        rows = [
            r
            for r in card["by_year"]
            if r["crop"] == summary["crop"]
            and r["year"] < card["holdout_year"]
            and r["baseline_state_error_pct"] is not None
        ]
        assert pair["years"] == [r["year"] for r in rows]
        assert pair["wins"] == sum(
            r["state_error_pct"] < r["baseline_state_error_pct"] for r in rows
        )
        assert pair["a"] == pytest.approx(
            sum(r["state_error_pct"] for r in rows) / len(rows)
        )
        assert pair["b"] == pytest.approx(
            sum(r["baseline_state_error_pct"] for r in rows) / len(rows)
        )


def test_live_field_location(snapshot):
    """The briefing must accept both the demo field coordinates and county navigation."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("Node is needed to exercise the field picker")
    script = """
const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const ctx = {addEventListener() {}};
vm.runInNewContext(fs.readFileSync("map.js", "utf8"), ctx);
vm.runInNewContext(fs.readFileSync("story.js", "utf8"), ctx);
const data = JSON.parse(fs.readFileSync(0, "utf8"));
ctx.data = data;
vm.runInNewContext("FIELDS = data.fields; EXT = {county: {names: data.names}}", ctx);
const f = ctx.demoField();
assert.equal(f.field, 280);
assert.equal(f.year, 2021);
const point = ctx.parseCoordinates("39.02840, -76.88785");
assert.equal(point.lat, f.lat);
assert.equal(point.lon, f.lon);
assert.equal(ctx.parseCoordinates("Tulare County, CA"), null);
assert.equal(ctx.matchCounty("Tulare County, CA"), "06107");
"""
    data = {
        "fields": snapshot["/api/fields_md"],
        "names": snapshot["/api/extras"]["county"]["names"],
    }
    subprocess.run(
        [node, "-e", script], cwd=BOARD, input=json.dumps(data), text=True, check=True
    )
