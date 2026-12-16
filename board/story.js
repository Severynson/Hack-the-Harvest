// Board extras for the briefing: feed stress, drought what-if, "silage or grain?" field checker,
// one-page state briefs and a full-screen briefing mode. Uses the globals of page.html and map.js.
"use strict";
let DR = null, FIELDS = null, TEAM = null;

// ---------------------------------------------------------------- feed stress watch
const FEED_MIN_RAIN_MM = 150;      // rain is only a signal where summer rain normally matters (not the irrigated West)
function feedLevel(f, w) {
  if (!w || w[0] == null || (EXT.county.rain_normal?.[f] ?? 0) < FEED_MIN_RAIN_MM) return 0;
  const r = w[0], h = w[1] ?? 0;
  if (r <= -0.30 || (r <= -0.20 && h >= 0.05)) return 2;
  if (r <= -0.20 || (r <= -0.10 && h >= 0.05)) return 1;
  return 0;
}
function feedYears() { return Object.keys(EXT.county.weather).map(Number).sort((a, b) => a - b); }
function feedCensus(year) { const ys = EXT.county.census_years; return ys.filter(y => y <= year).at(-1) || ys[0]; }
function feedStats(year) {
  const w = EXT.county.weather[year] || {}, cy = feedCensus(year), cows = EXT.county.milk_cows[cy] || {};
  const lvl = {}; let watch = 0, severe = 0, total = 0;
  for (const f in cows) total += cows[f];
  for (const f in w) { const l = feedLevel(f, w[f]); if (l) { lvl[f] = l; watch += cows[f] || 0; if (l == 2) severe += cows[f] || 0; } }
  return {lvl, watch, severe, total, cy};
}
const feedWord = l => l == 2 ? "Severe: very dry" : l == 1 ? "Watch: dry" : "Normal";

// ---------------------------------------------------------------- drought what-if (the drought term of B-S6)
function bs6Id() { return Object.values(MODELS).find(m => m.model == "B-S6" && m.target == "silage" && m.has_forecast)?.model_id || M.fcModel.silage; }
function ag9Id() { return Object.values(MODELS).find(m => m.model == "A-G9" && m.target == "grain" && m.has_forecast)?.model_id || M.fcModel.grain; }
function whatIf() {
  if (!DR) return null;
  const g = DR.gamma, base = bs6Id(), out = {states: {}, us0: 0, us1: 0, moved: 0, gamma: g};
  const past = M.wi.mode != "custom" ? DR.by_year[M.wi.mode] || {} : null;
  D.forecast.filter(r => r.model_id == base && r.state != "US").forEach(r => {
    const s = DR.states[r.state]; out.us0 += r.predicted;
    if (!s) { out.us1 += r.predicted; return; }
    const inScope = M.wi.where == "ALL" || M.wi.where == r.state;
    const sf = !inScope ? s.shortfall : Math.max(s.shortfall, past ? (past[r.state] ?? s.shortfall) : M.wi.pct / 100);   // a drought only adds: keep this year's if it is worse
    const extra = g * (Math.max(0, sf - DR.threshold) - Math.max(0, s.shortfall - DR.threshold)) * s.grain_last;
    out.states[r.state] = {base: r.predicted, extra, pct: 100 * extra / r.predicted, sf};
    out.us1 += r.predicted + extra; out.moved += extra;
  });
  return out;
}
function whatIfControls(parts) {
  const scen = el("select", {"aria-label": "Scenario"}, [["custom", "Pick how bad"], ...[2012, 2020, 2023, 2011, 2006].filter(y => DR?.by_year[y]).map(y => [y, `Repeat the ${y} season`])].map(([v, l]) => el("option", {value: v, textContent: l, selected: String(M.wi.mode) == String(v)})));
  scen.onchange = e => { M.wi.mode = e.target.value == "custom" ? "custom" : +e.target.value; draw(); };
  parts.push(ctlField("Drought", scen, "Replay a real bad year, or pick a yield loss yourself."));
  if (M.wi.mode == "custom") { const r = el("input", {type: "range", min: 0, max: 60, step: 5, value: M.wi.pct, "aria-label": "Yield below trend"});
    r.oninput = e => { M.wi.pct = +e.target.value; draw(); };
    parts.push(ctlField("Corn yield below normal", el("span", {className: "yr"}, r, el("b", {className: "mono", textContent: M.wi.pct + "%"})), "How far below its trend the corn yield falls. Farmers start chopping failed grain for silage past about 10%.")); }
  const where = el("select", {"aria-label": "Where"}, [["ALL", "Every state"], ...Object.keys(DR?.states || {}).sort().map(s => [s, NAMES[s] || s])].map(([v, l]) => el("option", {value: v, textContent: l, selected: M.wi.where == v})));
  where.onchange = e => { M.wi.where = e.target.value; draw(); };
  parts.push(ctlField("Where", where));
}
function whatIfBlock() {
  const w = whatIf(); if (!w) return [el("p", {className: "note", textContent: "The what-if needs the drought data (board/drought.py)."})];
  const top = Object.entries(w.states).filter(([, v]) => v.extra > 0.5).sort((a, b) => b[1].extra - a[1].extra).slice(0, 8);
  const desc = M.wi.mode == "custom" ? `corn yield ${M.wi.pct}% below normal in ${M.wi.where == "ALL" ? "every state" : NAMES[M.wi.where]}` : `the ${M.wi.mode} season again${M.wi.where == "ALL" ? "" : " in " + NAMES[M.wi.where]}`;
  const kids = [el("div", {className: "eyebrow", textContent: "What if a drought hits?"}),
    el("div", {className: "hero", textContent: (w.moved >= 0 ? "+" : "") + kfmt(w.moved)}),
    el("div", {className: "note", textContent: `extra acres chopped for silage with ${desc} · US silage ${kfmt(w.us0)} → ${kfmt(w.us1)} (${w.us0 ? (100 * (w.us1 / w.us0 - 1) >= 0 ? "+" : "") + (100 * (w.us1 / w.us0 - 1)).toFixed(1) : 0}%)`}),
    el("p", {className: "callout", textContent: `Those acres come out of the grain harvest: about ${kfmt(Math.max(0, w.moved))} fewer acres of corn for grain.`})];
  if (top.length) { kids.push(el("h3", {textContent: "Most extra silage"}));
    const t = el("table", {className: "mini"}); top.forEach(([s, v]) => { const tr = el("tr", {}, el("td", {textContent: NAMES[s] || s}), el("td", {className: "n muted", textContent: `yield ${Math.round(100 * v.sf)}% below`}), el("td", {className: "n", textContent: "+" + kfmt(v.extra)}));
      tr.onclick = () => select(s); t.append(tr); }); kids.push(t); }
  else kids.push(el("p", {className: "note", textContent: "This scenario adds no chopping above the forecast."}));
  kids.push(el("p", {className: "note", textContent: `B-S6 estimates drought chopping as ${w.gamma} × max(0, yield shortfall − ${100 * DR.threshold}%) × last year's grain acres. The threshold is fixed. The map shows the increase over the ${DR.year} forecast, after subtracting chopping already included.`}));
  return [el("div", {className: "wibox"}, ...kids)];
}

// ---------------------------------------------------------------- inverse of the map projection (map units -> lon, lat)
const UNALB = (() => { const r = Math.PI / 180, y0 = 29.5 * r, y1 = 45.5 * r, n = (Math.sin(y0) + Math.sin(y1)) / 2, c = 1 + Math.sin(y0) * (2 * n - Math.sin(y0)), r0 = Math.sqrt(c) / n;
  const raw = (x, y) => { const rr = Math.sqrt(c - 2 * n * Math.sin(y)) / n; x *= n; return [rr * Math.sin(x), r0 - rr * Math.cos(x)]; };
  const k = 1300, cen = raw(-0.6 * r, 38.7 * r), dx = 487.5 - k * cen[0], dy = 305 + k * cen[1];
  return (X, Y) => { const x = (X - dx) / k, y = (dy - Y) / k, rr = Math.hypot(x, r0 - y), lam = Math.atan2(x, r0 - y) / n, phi = Math.asin((c - rr * rr * n * n) / (2 * n));
    return [lam / r - 96, phi / r]; }; })();

// ---------------------------------------------------------------- "silage or grain?" field checker
const FC = {open: false, tab: "test", pick: null, query: "", sel: null, live: null, busy: false, year: new Date().getFullYear(), picking: false};
async function loadFields() { if (!FIELDS) FIELDS = await fetch("/api/fields_md").then(r => r.json()); return FIELDS; }
function fieldButton() {
  if ($("#fieldbtn")) return;
  const b = el("button", {id: "fieldbtn", className: "act", type: "button", title: "Pick a cornfield and see whether it was chopped for silage or harvested for grain", textContent: "\u{1F33D} Silage or grain?"});
  b.onclick = async () => {
    endGuide(false);
    await openFieldCard("live");
    $("#fieldcard")?.scrollIntoView({block: "nearest"});
  };
  $(".tb-right")?.prepend(b);
}
function demoField() { return FIELDS?.fields.find(f => f.id == "barc_280" && f.year == 2021) || FIELDS?.fields[0]; }
async function openFieldCard(tab, sel) {
  FC.open = true; if (tab) FC.tab = tab; if (!FIELDS) await loadFields();
  if (!FC.open) return;
  if (sel) FC.sel = sel; else if (!FC.sel) FC.sel = demoField();
  renderFieldCard();
}
function closeFieldCard() { FC.open = false; FC.picking = false; $("#fieldcard")?.remove(); $(".stage")?.classList.remove("field-view"); $("#usmap")?.classList.remove("picking"); }
function renderFieldCard() {
  let card = $("#fieldcard"); if (!card) { card = el("div", {id: "fieldcard", role: "dialog", "aria-label": "Silage or grain?"}); $(".stage").append(card); }
  const x = el("button", {className: "ghost tiny", type: "button", textContent: "✕ Close"});
  x.onclick = () => {
    closeFieldCard();
    if (M.briefView?.picking) briefingView(BSTEPS[BSTEP].view);
  };
  const tabs = el("span", {className: "seg"}, [["test", `USDA test fields (${FIELDS.correct}/${FIELDS.n} right)`], ["live", "Any field in the US (live)"]].map(([k, l]) => {
    const b = el("button", {type: "button", textContent: l}); b.setAttribute("aria-pressed", FC.tab == k); b.onclick = () => { FC.tab = k; FC.picking = false; $("#usmap").classList.remove("picking"); renderFieldCard(); }; return b; }));
  const testing = FC.tab == "test";
  $(".stage").classList.toggle("field-view", !FC.picking);
  card.classList.toggle("tucked", FC.picking);
  const head = el("div", {className: "fchead"}, el("div", {}, el("b", {textContent: testing ? "One USDA research farm · Beltsville, Maryland" : "Check a cornfield with Sentinel-2"}),
    el("div", {className: "note", textContent: testing ? fieldSummary() : "The live check samples a 45 m radius. Choose a point inside a single cornfield."})), x);
  card.replaceChildren(head, el("div", {className: "satrow"}, tabs), FC.tab == "test" ? testFieldBody() : liveFieldBody());
}
function fieldSummary() {
  const fields = FIELDS.fields, years = fields.map(q => q.year);
  return `${new Set(fields.map(q => q.id)).size} cornfields, ${Math.min(...years)}–${Math.max(...years)}. Some fields appear in multiple years. Each of the ${fields.length} tests covers one field in one season.`;
}
function grainExample() {
  return FIELDS?.fields.find(q => q.field == 24 && q.year == 2021 && q.truth == "grain");
}
function testFieldBody() {
  const f = FC.sel, fields = FIELDS.fields;
  const choose = q => { FC.sel = q; renderFieldCard(); };
  const choices = el("div", {className: "fcchoices"});
  for (const q of [demoField(), grainExample()].filter(Boolean)) {
    const b = el("button", {type: "button", className: "ghost", textContent: `Field ${q.field} · ${q.features.drop_days} days`});
    b.setAttribute("aria-pressed", String(q === f));
    b.onclick = () => choose(q); choices.append(b);
  }
  const picker = el("select", {"aria-label": "Choose a USDA field and season"});
  for (const q of [...fields].sort((a,b) => a.year - b.year || a.field - b.field)) {
    picker.append(el("option", {value: fields.indexOf(q), selected: q === f,
      textContent: `${q.year} · Field ${q.field} · USDA ${q.truth}${q.truth == q.call ? "" : " (miss)"}`}));
  }
  picker.onchange = () => choose(fields[+picker.value]);
  choices.append(ctlField(`All ${fields.length} tests`, picker));
  const title = el("b", {textContent: `Field ${f.field} · ${f.year} · ${f.acres} acres`});
  const read = el("div", {className: "fcread"}, el("b", {textContent: "Why time the drop? "}),
    "Farmers chop silage while it’s green, so greenness falls quickly. Grain corn usually dries in the field first. Compare the two fields from 2021.");
  const photo = el("div", {className: "fcphoto"}, aerial(f.lon, f.lat, f.outline),
    el("div", {className: "note", textContent: `The gold outline marks Field ${f.field}. The photo shows its location. The chart uses Sentinel-2 observations from ${f.year}.`}));
  const graph = el("div", {className: "fcgraph"}, ndviChart(f),
    el("div", {className: "note", textContent: "Dots are satellite observations. Follow the white curve after its summer peak. The shaded band measures the time between the dashed lines."}));
  return el("div", {className: "fctest"}, choices, title, verdictBox(f, f.truth),
    el("div", {className: "fcevidence"}, photo, graph), read);
}
function setFieldPin(lon, lat, countyOnly = false) {
  if (FC.busy) return;
  FC.pick = {lon, lat, fips: countyAt(...ALB(lon, lat))?.id || null, countyOnly};
  FC.live = null; FC.picking = false; FC.query = ""; FC.tab = "live";
  $("#usmap").classList.remove("picking"); $("#fieldcard")?.classList.remove("tucked");
  renderFieldCard();
}
function fieldLocationForm(check) {
  const input = el("input", {type: "search", "aria-label": "County or coordinates", value: FC.query || "",
    placeholder: "County, ST or latitude, longitude", required: true, disabled: FC.busy});
  const submit = el("button", {type: "submit", className: "ghost", textContent: "Set pin", disabled: FC.busy});
  const note = el("span", {role: "status", className: "note"});
  const form = el("form", {className: "satrow fieldloc"}, input, submit, note);
  input.oninput = () => {
    FC.query = input.value; note.textContent = "";
    check.disabled = !!FC.query.trim() || !FC.pick || FC.pick.countyOnly;
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const q = input.value.trim(), coords = parseCoordinates(q);
    try {
      await loadCounties();
      if (!form.isConnected || input.value.trim() != q) return;
      const county = !coords && CTYBY[matchCounty(q)];
      if (!coords && !county) {
        note.textContent = "Enter a county and state, like Tulare County, CA, or latitude, longitude.";
        return;
      }
      const [lon, lat] = coords ? [coords.lon, coords.lat] : UNALB(...county.c);
      if (!(lat > 24 && lat < 50 && lon > -125 && lon < -66)) {
        note.textContent = "Use latitude, longitude in the lower 48 states.";
        return;
      }
      setFieldPin(lon, lat, !!county);
    } catch { note.textContent = "Couldn’t load the county map. Try again."; }
  };
  return form;
}
function liveFieldBody() {
  const p = FC.pick, years = []; for (let y = new Date().getFullYear(); y >= 2019; y--) years.push(y);
  const ys = el("select", {"aria-label": "Season"}, years.map(y => el("option", {value: y, textContent: y, selected: y == FC.year}))); ys.onchange = e => { FC.year = +e.target.value; FC.live = null; renderFieldCard(); };
  const pickBtn = el("button", {className: FC.picking ? "act" : "ghost", type: "button", textContent: FC.picking ? "Click the map…" : "\u{1F5FA}️ Pick a spot on the map"});
  pickBtn.onclick = () => {
    FC.picking = !FC.picking;
    $("#usmap").classList.toggle("picking", FC.picking);
    if (M.briefView && FC.picking) briefingView({layer: "forecast", crop: "silage", field: true, picking: true,
      title: "Pick a US cornfield", caption: "Choose a spot on the map, then refine it on the aerial photo."});
    renderFieldCard();
  };
  const go = el("button", {className: "act", type: "button", textContent: FC.busy ? "Reading pictures…" : "Check this field", disabled: !p || FC.busy}); go.onclick = runLive;
  ys.disabled = pickBtn.disabled = FC.busy;
  go.disabled = go.disabled || !!p?.countyOnly || !!FC.query?.trim();
  const kids = [fieldLocationForm(go), el("div", {className: "satrow"}, pickBtn, ctlField("Season", ys), go)];
  if (!p) kids.push(el("p", {className: "note", textContent: "Paste coordinates to check a field, or enter a county and click inside a cornfield on the photo. Choose the season, then press “Check this field”. Reading the satellite pictures can take 20–60 seconds."}));
  else {
    kids.push(el("div", {className: "note", textContent: `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}${p.fips ? " · " + countyName(p.fips) : ""} · ${p.countyOnly ? "County center. Click inside a cornfield on the photo to enable the check." : "Click the photo to move the pin."}`}));
    const main = el("div", {className: "fcmain"});
    if (FC.busy) main.append(el("div", {className: "fcbusy"}, el("div", {className: "spin"}), el("div", {textContent: `Reading every Sentinel-2 picture of this spot for ${FC.year}…`}), el("div", {className: "note", textContent: "About 60–100 pictures, a few seconds each, read in parallel."})));
    else if (FC.live?.error) main.append(el("p", {className: "callout", textContent: FC.live.error}));
    else if (FC.live) main.append(verdictBox(FC.live), ndviChart(FC.live), el("p", {className: "note", textContent: `${FC.live.pictures} Sentinel-2 pictures, ${FC.live.clear} clear enough to use. Check the photo: the pin must sit inside one cornfield. Other crops, roads or woods give a meaningless answer.`}));
    main.append(aerial(p.lon, p.lat, null, (lon, lat) => setFieldPin(lon, lat)));
    kids.push(main);
  }
  return el("div", {className: "fcbody one"}, el("div", {}, ...kids));
}
async function runLive() {
  const p = FC.pick; if (!p || FC.busy) return; FC.busy = true; FC.live = null; renderFieldCard();
  try { const r = await fetch(`/api/field?lon=${p.lon}&lat=${p.lat}&year=${FC.year}&fips=${p.fips || ""}`); const j = await r.json(); FC.live = r.ok ? j : {error: j.error || "Lookup failed."}; }
  catch (e) { FC.live = {error: window.__SNAP ? "The live lookup needs the hosted board; this offline copy only has the USDA test fields." : "Couldn't reach the board's server."}; }
  FC.busy = false; if (FC.open) renderFieldCard();
}
async function fieldMapClick(e) {        // capture-phase click on the US map while picking
  if (!FC.picking || dragged) return; e.stopPropagation(); e.preventDefault();
  const [sx, sy] = svgPt($("#usmap"), e), x = (sx - M.tx) / M.k, y = (sy - M.ty) / M.k, [lon, lat] = UNALB(x, y);
  if (!(lat > 24 && lat < 50 && lon > -125 && lon < -66)) return;
  await loadCounties();
  if (FC.picking) setFieldPin(lon, lat);
}
function verdictBox(r, truth) {
  if (!r.call) return el("p", {className: "callout", textContent: r.why || "No answer."});
  const f = r.features || {};
  return el("div", {className: "verdict " + r.call}, el("div", {className: "vbig", textContent: r.call == "silage" ? "SILAGE" : "GRAIN"}),
    el("div", {}, el("div", {textContent: r.why}), truth ? el("div", {className: truth == r.call ? "pass" : "fail", textContent: `USDA's record: ${truth} ${truth == r.call ? "✓ right" : "✗ missed"}`}) : null,
      f.drop_days != null ? el("div", {className: "note", textContent: `Drop from 80% to 20% green: day ${f.drop_start} → day ${f.drop_end} (${doyDate(f.drop_start)} to ${doyDate(f.drop_end)}). Cut-off: ${r.cutoff} days.`}) : null));
}
function ndviChart(r) {
  const W = 560, H = 210, L = 34, R = 10, T = 10, B = 26, x0 = 60, x1 = 360, X = d => L + (d - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - Math.max(0, Math.min(1, v))) * (H - T - B);
  const s = svgEl("svg", {viewBox: `0 0 ${W} ${H}`, width: "100%", class: "ndvi"}), f = r.features || {};
  [0, 0.25, 0.5, 0.75, 1].forEach(v => { s.append(svgEl("line", {x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: "grid"})); const t = svgEl("text", {x: L - 5, y: Y(v) + 3, "text-anchor": "end"}); t.textContent = v.toFixed(2).replace(/0$/, ""); s.append(t); });
  [91, 152, 213, 274, 335].forEach(d => { const t = svgEl("text", {x: X(d), y: H - 8, "text-anchor": "middle"}); t.textContent = new Date(2026, 0, d).toLocaleDateString("en-US", {month: "short"}); s.append(t); });
  if (f.drop_start != null) { s.append(svgEl("rect", {x: X(f.drop_start), y: T, width: Math.max(2, X(f.drop_end) - X(f.drop_start)), height: H - T - B, class: "dropwin " + r.call}));
    const span = f.peak - f.low; [0.8, 0.2].forEach(q => s.append(svgEl("line", {x1: L, x2: W - R, y1: Y(f.low + q * span), y2: Y(f.low + q * span), class: "lvl"})));
    const t = svgEl("text", {x: (X(f.drop_start) + X(f.drop_end)) / 2, y: T + 12, "text-anchor": "middle", class: "droplab"}); t.textContent = `${f.drop_days} days`; s.append(t); }
  (r.points || []).forEach(([d, v, c]) => d >= x0 && d <= x1 && s.append(svgEl("circle", {cx: X(d), cy: Y(v), r: 2.6, class: "pt" + (c >= 0.4 ? "" : " cloudy")})));
  if (r.line?.length) s.append(svgEl("path", {d: "M" + r.line.filter(p => p[0] >= x0 && p[0] <= x1).map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join("L"), class: "ln"}));
  return el("div", {className: "ndvibox"}, el("div", {className: "note", textContent: "Greenness (NDVI) through the season · dashed lines: 80% and 20% of this field's range"}), s);
}
// Satellite photo of a spot (Esri World Imagery tiles), with the field outline or a pin. Click to move the pin.
function aerial(lon, lat, outline, onPick) {
  const z = 16, n = 2 ** z, wx = (lon + 180) / 360 * n * 256, wy = (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n * 256;
  const W = 768, H = 512, ox = wx - W / 2, oy = wy - H / 2, box = el("div", {className: "aerial"});
  const tx0 = Math.floor(ox / 256), ty0 = Math.floor(oy / 256), tx1 = Math.floor((ox + W) / 256), ty1 = Math.floor((oy + H) / 256);
  let failed = false;
  for (let tx = tx0; navigator.onLine && tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
    const img = el("img", {alt: "", src: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`, draggable: false});
    Object.assign(img.style, {left: (100 * (tx * 256 - ox) / W) + "%", top: (100 * (ty * 256 - oy) / H) + "%", width: (100 * 256 / W) + "%", height: (100 * 256 / H) + "%"});
    img.onerror = () => { img.remove(); if (!failed) { failed = true; box.append(el("div", {className: "aerr", textContent: "Satellite photo didn't load (no connection to the imagery service). The result above doesn't need it."})); } };
    box.append(img); }
  const ov = svgEl("svg", {viewBox: `0 0 ${W} ${H}`, class: "aov"}), P = (lo, la) => { const px = (lo + 180) / 360 * n * 256 - ox, py = (1 - Math.log(Math.tan(la * Math.PI / 180) + 1 / Math.cos(la * Math.PI / 180)) / Math.PI) / 2 * n * 256 - oy; return [px, py]; };
  if (outline) outline.forEach(ring => ov.append(svgEl("path", {d: "M" + ring.map(q => P(...q).map(v => v.toFixed(1)).join(",")).join("L") + "Z", class: "aoutline"})));
  else { ov.append(svgEl("circle", {cx: W / 2, cy: H / 2, r: 45 / (156543.03 * Math.cos(lat * Math.PI / 180) / n), class: "adisc"}), svgEl("circle", {cx: W / 2, cy: H / 2, r: 5, class: "apin"})); }
  box.append(ov, el("div", {className: "attr", textContent: navigator.onLine ? "Imagery: Esri, Maxar, Earthstar Geographics" : "Offline · field location"}));
  if (onPick) { box.classList.add("clickable"); box.onclick = e => { const b = box.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * W + ox, py = (e.clientY - b.top) / b.height * H + oy;
    const lo = px / (n * 256) * 360 - 180, la = Math.atan(Math.sinh(Math.PI * (1 - 2 * py / (n * 256)))) * 180 / Math.PI; onPick(lo, la); }; }
  return box;
}

// ---------------------------------------------------------------- one-page state brief (opens a printable page)
function stateBriefButton(code) {
  const b = el("button", {className: "ghost tiny", type: "button", textContent: "\u{1F5A8}️ One-page brief"}); b.onclick = () => stateBrief(code); return b;
}
function stateBrief(code) {
  const name = NAMES[code] || code, esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const sid = bs6Id(), gid = ag9Id(), fs = fcValue(sid, code), fg = fcValue(gid, code), yr = Math.max(lastActualYear("silage"), lastActualYear("grain"));
  const h = (c, y) => hist(code, y)?.[c], chg = (v, b) => v != null && b ? `${v >= b ? "+" : ""}${(100 * (v / b - 1)).toFixed(1)}% vs ${yr}` : "";
  const C = EXT.county, cy = C.census_years.at(-1), inSt = f => stateOfFips(f) == code;
  const cows = Object.entries(C.milk_cows[cy] || {}).filter(([f]) => inSt(f)), cowSum = cows.reduce((a, [, v]) => a + v, 0);
  const farms = Object.entries(C.farms?.[cy] || {}).filter(([f]) => inSt(f)).reduce((a, [, v]) => a + v, 0);
  const silC = Object.entries(C.silage[cy] || {}).filter(([f]) => inSt(f)).reduce((a, [, v]) => a + v, 0);
  const topC = cows.sort((a, b) => b[1] - a[1]).slice(0, 5);
  const fy = feedYears().at(-1), fst = feedStats(fy), feedCows = Object.entries(fst.lvl).filter(([f]) => inSt(f)).reduce((a, [f]) => a + ((C.milk_cows[fst.cy] || {})[f] || 0), 0);
  const svg = briefChart(code, fs, fg), hv = EXT.harvest[code];
  const best = crop => errModels(crop).map(mid => ({mid, e: stateErrors(mid)[code]})).filter(x => x.e).sort((a, b) => a.e.v - b.e.v);
  const pickErr = (crop, head) => { const all = best(crop), h = all.find(x => x.mid == head); return [...(h ? [h] : []), ...all.filter(x => x.mid != head).slice(0, h ? 2 : 3)]; };
  const errs = [...pickErr("silage", sid), ...pickErr("grain", gid)];
  const dr = DR?.states[code], wi20 = dr ? DR.gamma * (Math.max(0, 0.20 - DR.threshold) - Math.max(0, dr.shortfall - DR.threshold)) * dr.grain_last : null;
  const sig = hist(code, lastActualYear("silage")) || {};
  const row = (k, v) => `<tr><td>${esc(k)}</td><td class="n">${esc(v)}</td></tr>`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(name)}: corn grain and silage brief</title><style>
@page{size:letter;margin:14mm}body{font:12px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#15181d;margin:0 auto;max-width:780px;padding:18px}
h1{font-size:22px;margin:0}h2{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#5a6270;margin:14px 0 4px;border-bottom:1px solid #dde1e7;padding-bottom:3px}
.sub{color:#5a6270}.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.kpi{border:1px solid #dde1e7;border-radius:8px;padding:8px 10px}
.kpi b{display:block;font:600 20px/1.2 ui-monospace,Menlo,monospace}.kpi span{font-size:10.5px;color:#5a6270;text-transform:uppercase;letter-spacing:.05em}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}table{border-collapse:collapse;width:100%}td{padding:3px 4px;border-bottom:1px solid #eef0f3}td.n{text-align:right;font-family:ui-monospace,Menlo,monospace}
.foot{margin-top:14px;font-size:10px;color:#6b7280;border-top:1px solid #dde1e7;padding-top:6px}button{position:fixed;top:12px;right:12px;padding:8px 14px;font:600 13px sans-serif;background:#e0b04a;border:0;border-radius:6px;cursor:pointer}
@media print{button{display:none}}</style></head><body><button onclick="print()">Print / Save as PDF</button>
<div class="sub">${esc(TEAM?.team || "Team Kernel")} · ${esc(TEAM?.event || "Hack the Harvest 2026")} · ${new Date().toLocaleDateString("en-US", {year: "numeric", month: "long", day: "numeric"})}</div>
<h1>${esc(name)}: corn for grain and silage, 2026</h1>
<div class="kpis"><div class="kpi"><span>Silage acres, 2026 forecast</span><b>${fs ? kfmt(fs.predicted) : "—"}</b>${fs?.lo80 != null ? `80% range ${kfmt(fs.lo80)}–${kfmt(fs.hi80)} · ` : ""}${chg(fs?.predicted, h("silage", yr))}</div>
<div class="kpi"><span>Grain acres, 2026 forecast</span><b>${fg ? kfmt(fg.predicted) : "—"}</b>${fg?.lo80 != null ? `80% range ${kfmt(fg.lo80)}–${kfmt(fg.hi80)} · ` : ""}${chg(fg?.predicted, h("grain", yr))}</div>
<div class="kpi"><span>Milk cows (${cy} Census)</span><b>${kfmt(cowSum)}</b>${farms ? farms.toLocaleString("en-US") + " dairy farms" : ""}</div></div>
<h2>Acres harvested (NASS finals) and our 2026 forecast</h2>${svg}
<div class="cols"><div><h2>Where the cows are</h2><table>${topC.map(([f, v]) => row(countyName(f), kfmt(v) + " cows")).join("")}${row("Silage acres, all counties (" + cy + " Census)", kfmt(silC))}</table>
<h2>This season (${fy})</h2><table>${row("Cows in counties with a dry season", feedCows ? kfmt(feedCows) + " (" + Math.round(100 * feedCows / Math.max(1, cowSum)) + "%)" : "none")}
${sig.drought != null ? row("Drought, share of state D2+ (" + sig.year + ")", Math.round(100 * sig.drought) + "%") : ""}${sig.poor_condition != null ? row("Corn rated poor/very poor (" + sig.year + ")", Math.round(100 * sig.poor_condition) + "%") : ""}
${hv?.typical_half_doy ? row("Half the silage usually chopped by", doyDate(hv.typical_half_doy)) : ""}${hv?.half_doy ? row(`Half chopped in ${hv.latest_year} by`, doyDate(hv.half_doy)) : ""}</table></div>
<div><h2>If drought hits</h2><p>${dr ? `If ${esc(name)}'s corn yield fell 20% below normal, our silage model expects about <b>${kfmt(Math.max(0, wi20))}</b> more acres chopped for silage, taken out of the grain harvest. ${DR.worst[code] ? `Worst year on record here: ${DR.worst[code].year} (${Math.round(100 * DR.worst[code].shortfall)}% below trend).` : ""}` : "No drought data for this state."}</p>
<h2>Track record in ${esc(code)}</h2><table>${errs.map(x => row((x.mid == sid || x.mid == gid ? "★ " : "") + (MODELS[x.mid]?.label || x.mid) + " (" + (MODELS[x.mid]?.target || "") + ")", x.e.v.toFixed(1) + "% avg miss")).join("") || row("No state-level backtests", "")}</table><p style="font-size:10px;color:#6b7280;margin:4px 0 0">★ = headline model. Average miss per year in this state, backtest years.</p><table></table></div></div>
<div class="foot">Forecasts: headline models A-G9 (grain: FSA certified acres × each state's usual NASS/FSA ratio) and B-S6 (silage: smoothed level plus drought chopping from NASS's in-season yield forecast), as of 15 November; neither uses NASS's acreage forecast.
Data: USDA NASS Quick Stats and Census of Agriculture (counties USDA withholds are estimated), USDA FSA crop acreage, NOAA nClimGrid, US Drought Monitor. Backtest misses are averages over the board's backtest years. Code and data: ${esc(REPO_URL().replace("https://", ""))}</div>
</body></html>`;
  const w = open(URL.createObjectURL(new Blob([html], {type: "text/html"})), "_blank");
  if (!w) alert("Your browser blocked the new tab. Allow pop-ups for this page to open the brief.");
}
function briefChart(code, fs, fg) {
  const W = 740, H = 170, L = 50, R = 70, T = 8, B = 20, yr = Math.max(lastActualYear("silage"), lastActualYear("grain"));
  const rows = MAP.history.filter(r => r.state == code && r.year >= yr - 15 && (r.silage != null || r.grain != null)).sort((a, b) => a.year - b.year), y0 = rows[0]?.year ?? yr - 15;
  const vals = rows.flatMap(r => [r.silage, r.grain]).concat([fs?.predicted, fg?.predicted]).filter(v => v != null), hi = Math.max(1, ...vals) * 1.08;
  const X = y => L + (y - y0) / (yr + 1 - y0) * (W - L - R), Y = v => T + (1 - v / hi) * (H - T - B), line = (k, c) => {
    const pts = rows.filter(r => r[k] != null); return pts.length ? `<path d="M${pts.map(r => X(r.year).toFixed(1) + "," + Y(r[k]).toFixed(1)).join("L")}" fill="none" stroke="${c}" stroke-width="2"/>` : ""; };
  let g = ""; for (let i = 0; i <= 4; i++) { const v = hi * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eef0f3"/><text x="${L - 6}" y="${Y(v) + 3}" text-anchor="end" font-size="9" fill="#6b7280">${kfmt(v)}</text>`; }
  for (let y = Math.ceil(y0 / 5) * 5; y <= yr + 1; y += 5) g += `<text x="${X(y)}" y="${H - 5}" text-anchor="middle" font-size="9" fill="#6b7280">${y}</text>`;
  const dot = (v, c, lab) => v == null ? "" : `<circle cx="${X(yr + 1)}" cy="${Y(v.predicted)}" r="4.5" fill="${c}"/>${v.lo80 != null ? `<line x1="${X(yr + 1)}" x2="${X(yr + 1)}" y1="${Y(v.lo80)}" y2="${Y(v.hi80)}" stroke="${c}" stroke-width="2"/>` : ""}<text x="${X(yr + 1) + 8}" y="${Y(v.predicted) + 3}" font-size="10" fill="${c}">2026 ${lab}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}${line("grain", "#c98500")}${line("silage", "#1c7c54")}${dot(fg, "#c98500", "grain")}${dot(fs, "#1c7c54", "silage")}</svg>`;
}

// ---------------------------------------------------------------- briefing mode: the five-minute USDA story, told on the live map
// Every number on a card comes from the board's data (/api/board, /api/scorecard, /api/extras, /api/fields_md).
// Each step: short (chapter label), ask (which USDA question it answers), t, b, tiles [{v, l, s}], list, chart, src,
// notes (what to say, for the presenter window), secs (time budget), view (map and focus), go/done (field demo).
const pc1 = v => v == null || !isFinite(v) ? "—" : v.toFixed(1) + "%";
const sg1 = v => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
function btMean(id, y0, y1) {
  const r = (BT[id] || []).filter(x => (x.asof == null || x.asof == "nov") && x.year >= y0 && x.year <= y1 && x.state_error_pct != null);
  return r.length ? r.reduce((a, x) => a + x.state_error_pct, 0) / r.length : null;
}
function modelId(code, crop) { return Object.values(MODELS).find(m => m.model == code && m.target == crop)?.model_id; }
function yearsChart(rows, crop, hold) {   // state error by year: ours vs "same as last year"
  const r = rows.filter(x => x.crop == crop && x.baseline_state_error_pct != null).sort((a, b) => a.year - b.year); if (!r.length) return "";
  const W = 300, H = 120, L = 30, R = 16, T = 18, B = 18, hi = Math.max(...r.flatMap(x => [x.state_error_pct, x.baseline_state_error_pct])) * 1.1;
  const X = y => L + (y - r[0].year) / Math.max(1, r.at(-1).year - r[0].year) * (W - L - R), Y = v => T + (1 - v / hi) * (H - T - B);
  const path = k => "M" + r.map(x => X(x.year).toFixed(1) + "," + Y(x[k]).toFixed(1)).join("L");
  let g = ""; for (const v of [0, hi / 2 / 1.1, hi / 1.1]) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 4}" y="${Y(v) + 3}" text-anchor="end">${Math.round(v)}%</text>`;
  for (const y of [r[0].year, r.at(-1).year]) g += `<text class="ax" x="${X(y)}" y="${H - 4}" text-anchor="middle">${y}</text>`;
  const h = r.find(x => x.year == hold);
  return `<figure class="bchart"><figcaption>${crop == "grain" ? "Grain" : "Silage"}: error by state, each year</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${crop} state error by year, ours versus same as last year">${g}
<path class="base" d="${path("baseline_state_error_pct")}"/><path class="ours" d="${path("state_error_pct")}"/>${r.map(x => `<circle class="${x.state_error_pct < x.baseline_state_error_pct ? "win" : "loss"}" cx="${X(x.year)}" cy="${Y(x.state_error_pct)}" r="2.6"/>`).join("")}
${h ? `<text class="hold" x="${X(h.year)}" y="${T - 6}" text-anchor="end">${hold} held out</text>` : ""}</svg></figure>`;
}
// Compare the same November forecasts within each state. The slide totals use the national scorecard.
function briefingErrors(id, years, baseline = null) {
  const rows = MAP.state_predictions.filter(r => years.includes(r.year) && r.asof == "nov" && r.actual > 0 && r.predicted != null);
  const error = r => 100 * Math.abs(r.predicted - r.actual) / r.actual;
  const key = r => r.state + r.year;
  const ref = new Map(rows.filter(r => r.model_id == baseline).map(r => [key(r), error(r)]));
  const state = {};
  for (const r of rows) {
    if (r.model_id != id || (baseline && !ref.has(key(r)))) continue;
    (state[r.state] ??= []).push(error(r) - (baseline ? ref.get(key(r)) : 0));
  }
  return Object.fromEntries(Object.entries(state).map(([code, errors]) => [code, mean(errors)]));
}
function briefingSteps() {
  const sid = bs6Id(), gid = ag9Id(), us = id => usTotal(id, MODELS[id]?.target) || {}, nSt = id => D.forecast.filter(r => r.model_id == id && r.state != "US" && r.predicted != null).length;
  const S2 = SCARD?.summary || [], G = S2.find(r => r.crop == "grain") || {}, Sl = S2.find(r => r.crop == "silage") || {}, hold = SCARD?.holdout_year;
  const BY = SCARD?.by_year || [], grainPair = baselinePair(SCARD, "grain"), silagePair = baselinePair(SCARD, "silage");
  const {wins: gw, n: gn} = grainPair, {wins: sw, n: sn} = silagePair;
  const ins = c => { const r = (SCARD?.states || []).filter(x => x.crop == c && x.inside80 != null); return [r.filter(x => x.inside80).length, r.length]; };
  const [gi, gin] = ins("grain"), [si, sin] = ins("silage"), k = (Sl.interval_note || G.interval_note || "").match(/x(\d+(?:\.\d+)?)/)?.[1];
  const lt = (c, a) => (SCARD?.leadtime || []).find(x => x.crop == c && x.asof == a)?.state_error_pct;
  const bt = Sl.backtest_years || [2012, 2024], s7 = modelId("B-S7", "silage"), s8 = modelId("B-S8", "silage");
  const cmpY = id => { const ys = (BT[id] || []).filter(x => x.state_error_pct != null && (x.asof == null || x.asof == "nov")).map(x => x.year); return ys.length ? [Math.max(bt[0], Math.min(...ys)), Math.min(bt[1], Math.max(...ys))] : null; };
  const pair = id => { const y = id && cmpY(id); return y ? [btMean(sid, ...y), btMean(id, ...y), y] : [null, null, null]; };
  const [b6a, b7, y7] = pair(s7), [b6b, b8, y8] = pair(s8);
  const hv = Object.entries(EXT.harvest || {}).filter(([, v]) => v.typical_half_doy != null).sort((a, b) => a[1].typical_half_doy - b[1].typical_half_doy), early = hv[0], late = hv.at(-1);
  const cowsUS = Object.values(EXT.county.milk_cows[EXT.county.census_years.at(-1)] || {}).reduce((a, b) => a + b, 0);
  const saved = {mode: M.wi.mode, where: M.wi.where, pct: M.wi.pct};
  Object.assign(M.wi, {mode: DR?.by_year[2012] ? 2012 : "custom", where: "ALL", pct: 30}); const w12 = whatIf(); Object.assign(M.wi, saved);
  const rng = u => u.lo != null ? `80% range ${kfmt(u.lo)}–${kfmt(u.hi)}` : "";
  const nc = EXT.county.silage_2026 ? Object.keys(EXT.county.silage_2026).length : null, team = TEAM?.team || "Team Kernel";
  const tested = (SCARD?.states || []).filter(r => r.crop == "silage");
  const ia = tested.find(r => r.state == "IA"), wi = tested.find(r => r.state == "WI");
  const acres = n => n == null ? "—" : Math.round(n).toLocaleString("en-US");
  const miss = r => r ? acres(Math.abs(r.predicted - r.actual)) + (r.predicted > r.actual ? " high" : r.predicted < r.actual ? " low" : " off") : "—";
  const delta = y8 ? briefingErrors(s8, Array.from({length: y8[1]-y8[0]+1}, (_,i) => y8[0]+i), sid) : {};
  const replay = Object.fromEntries(Object.entries(w12?.states || {}).map(([st,r]) => [st, r.extra]));
  const grade = Object.fromEntries(tested.filter(r => r.error_pct != null).map(r => [r.state, r.error_pct]));
  const coverage = Object.fromEntries(tested.filter(r => r.inside80 != null).map(r => [r.state, +r.inside80]));
  const grainErrors = briefingErrors(gid, grainPair.years);
  const grain = MODELS[gid]?.model, silage = MODELS[sid]?.model;
  const spokenAcres = v => v == null ? "—" : (v / 1e6).toFixed(2) + " million";
  const direction = v => v == null ? "—" : pc1(Math.abs(v)) + (v > 0 ? " high" : v < 0 ? " low" : "");
  const picks = `${grain} grain and ${silage} silage`;
  const demo = demoField(), slow = grainExample();
  const nFields = FIELDS ? new Set(FIELDS.fields.map(q => q.id)).size : null;
  const variants = [b7 != null && MODELS[s7].model, b8 != null && MODELS[s8].model].filter(Boolean);
  const example = DR?.states?.OK;
  const chopExample = example?.shortfall > DR?.threshold && example.grain_last > 0
    ? ` In Oklahoma, a ${pc1(100 * example.shortfall)} shortfall leaves ${(100 * (example.shortfall - DR.threshold)).toFixed(1)} percentage points above the threshold. That adds about ${Math.round(DR.gamma * (example.shortfall - DR.threshold) * example.grain_last).toLocaleString("en-US")} acres.` : "";
  const theta = DR?.threshold?.toFixed(2) ?? "—", cutoff = FIELDS?.cutoff ?? "—";
  return [
    {speaker: 1, short: "Kernel", ask: `${team} · ${TEAM?.event || "Hack the Harvest 2026"}`, t: `${picks}, two months before January`, credits: true, secs: 20,
      b: "Acres of corn harvested for grain and chopped for silage, for the United States and every state, forecast as of November 15 and graded against NASS.",
      cue: "Start with the US silage map. Pause after the question.",
      notes: `How much corn will farmers harvest for grain, and how much will they chop for silage to feed livestock? We’re ${team}. We estimate both on November 15, about two months before USDA publishes its January totals.`,
      view: {layer: "forecast", crop: "silage", title: `${silage} · 2026 silage acres`,
        caption: "Across the US, lighter states have more corn grown for silage."}},
    {speaker: 1, short: "Your ask", ask: "What USDA asked for, at the November 14 Q&A", t: "Five things you asked for", secs: 25,
      quote: "“I just need effectively two numbers, for the United States and for each state.”",
      list: [["Two numbers, US and each state", "Grain and silage acres, " + Math.max(nSt(gid), nSt(sid)) + " states"], ["Earlier than January", "Forecast as of Nov 15, replayed from Sep 15"],
        ["How confident are you", "80% ranges, checked against NASS"], ["Explain why you can or can't", "Grain yes; silage, the reasons and the fix"], ["One more consistent signal", "The harvest itself, seen from space"]],
      cue: "Read the quote. Point to Iowa on the map.",
      notes: `Take Iowa. Last year, farmers harvested ${spokenAcres(hist("IA", hold)?.grain)} acres for grain and chopped ${acres(hist("IA", hold)?.silage)} for silage. USDA needs both numbers for each state and the nation. Can we deliver them early, show our uncertainty and check the harvest from space?`,
      view: {layer: "history", crop: "grain", year: hold, focus: ["IA"], title: `USDA · ${hold} grain acres`,
        caption: `Iowa in ${hold} · ${kfmt(hist("IA", hold)?.grain)} grain acres and ${kfmt(hist("IA", hold)?.silage)} silage acres.`}},
    {speaker: 1, short: "2026", ask: "Ask 1 · two numbers, US and each state", t: `2026 forecast · ${picks}`, secs: 28,
      tiles: [{v: kfmt(us(gid).v), l: "Grain acres, US", s: rng(us(gid))}, {v: kfmt(us(sid).v), l: "Silage acres, US", s: rng(us(sid))}, {v: String(nSt(sid) || "—"), l: "States, each with a range", s: nc ? `plus ${nc.toLocaleString("en-US")} counties for silage` : ""}],
      math: [
        [`${grain} grain = FSA acres × r × λ`, "r is the three-year median NASS/FSA ratio. Use positive FSA acres and 0.25 ≤ r ≤ 4.0. Otherwise keep last year’s NASS acres.",
          `Start with acres reported for grain to the Farm Service Agency (FSA). Multiply by r, the median ratio of final NASS acres to reported acres over the past three years. Keep last year’s acres if the report is missing or zero, or if r is missing or outside 0.25 to 4.0.`],
        ["λ = FSA group target ÷ unscaled group total", "Only FSA states share this factor. Their target is current FSA acres times the median ratio of past group totals.",
          `Lambda scales only the states using FSA reports. Divide their combined target by their unscaled sum. Their target is their reported total times the usual ratio of final to reported totals. This keeps each state’s share intact.`],
        [`${silage} silage = exp(L) + C`, `C is this year’s drought chopping estimate. L smooths the log of past acres after subtracting each year’s chopping.`,
          `Read exp(L) as “our usual level converted back to acres.” Add C, the extra acres we expect farmers to chop this year because of drought.`],
        ["L = α ln(A) + (1 − α) L_previous", `A is last year’s adjusted acreage, floored at 30% of reported silage. α = ${DR?.alpha ?? "—"}.`,
          `A is last year’s silage acreage after removing estimated drought chopping, with a floor of 30% of reported acres. We smooth on a log scale so proportional changes matter. With α = ${DR?.alpha ?? "—"}, last year gets ${DR ? Math.round(DR.alpha*100) : "—"}% of the weight and the earlier level gets ${DR ? Math.round((1-DR.alpha)*100) : "—"}%.`]],
      src: "Both forecasts exclude NASS’s current acreage forecast. Ranges use past errors. The 2025 widening factors are separate.",
      cue: "Read the two US totals, then point to the formulas below.",
      notes: `For 2026, we forecast ${spokenAcres(us(gid).v)} acres of grain and ${spokenAcres(us(sid).v)} acres of silage. ${grain} multiplies reported grain acres by a historical correction. ${silage} starts with recent silage acreage and adds what farmers might chop because of drought. How close were we last year?`,
      view: {layer: "forecast", crop: "grain", title: `${grain} · 2026 grain acres`,
        caption: `Iowa accounts for ${kfmt(fcValue(gid,"IA")?.predicted)} forecast grain acres.`, outline: ["IA"]}},
    {speaker: 1, short: `Graded ${hold ?? ""}`, ask: "How it is judged · state and US error against the NASS final", t: `${picks} vs. NASS ${hold ?? "—"}`, secs: 30,
      tiles: [{v: sg1(G.us_error_pct), l: "Grain, US total", s: `same as last year ${sg1(G.baseline_us_error_pct)}`}, {v: pc1(G.state_error_pct), l: `Grain, by state (${G.n_states ?? "—"})`, s: `same as last year ${pc1(G.baseline_state_error_pct)}`},
        {v: sg1(Sl.us_error_pct), l: "Silage, US total", s: `same as last year ${sg1(Sl.baseline_us_error_pct)}`}, {v: pc1(Sl.state_error_pct), l: `Silage, by state (${Sl.n_states ?? "—"})`, s: `same as last year ${pc1(Sl.baseline_state_error_pct)}`}],
      b: `You told us NASS's own forecast usually lands within 3% of its final. Our ${hold} grain total missed by ${pc1(Math.abs(G.us_error_pct))}, silage by ${pc1(Math.abs(Sl.us_error_pct))}.`,
      math: [["State error = 100 × Σ|ŷ − y| / Σy", "Each state contributes its absolute error.",
          `Read ŷ as “our forecast,” y as “the final count,” and Σ as “add across states.” The bars mean absolute value. Add the size of every state’s miss, divide by total final acres and multiply by 100. Every missed acre counts.`],
             ["US error = 100 × Σ(ŷ − y) / Σy", "ŷ is predicted acreage and y is the NASS final. Positive means the US forecast was high.",
          `Remove the absolute-value bars. High and low misses now offset one another. A positive answer means we overestimated US acreage. A negative answer means we underestimated it.`]],
      cue: "Compare the outlined states. Red means high and blue means low.",
      notes: `We kept ${hold} out of training. Our US grain forecast was ${direction(G.us_error_pct)} and silage was ${direction(Sl.us_error_pct)}. Repeating last year came closer on the US silage total. But Iowa was ${miss(ia)} and Wisconsin ${miss(wi)}. Those errors almost cancel. Counting both misses, we cut state error from ${pc1(Sl.baseline_state_error_pct)} to ${pc1(Sl.state_error_pct)}.`,
      view: {title: `${silage} · ${hold} silage forecast error`, vals: grade, div: true, fmt: sg1, focus: ["IA","WI"],
        ends: ["low", "near target", "high"], caption: `Silage acres · Iowa ${miss(ia)} · Wisconsin ${miss(wi)}`}},
    {speaker: 1, short: "Every year", ask: "Generalizes to other years", t: `${picks} vs. copying last year`, secs: 25,
      tiles: [{v: `${gw} of ${gn}`, l: "Years grain beat last year", s: `${grainPair.period} · ${pc1(grainPair.a)} vs ${pc1(grainPair.b)}`}, {v: `${sw} of ${sn}`, l: "Years silage beat last year", s: `${silagePair.period} · ${pc1(silagePair.a)} vs ${pc1(silagePair.b)}`}],
      chart: yearsChart(BY, "grain", hold) + yearsChart(BY, "silage", hold), legend: true,
      src: `November 15 forecasts. Means and wins use only years with both scores, excluding the ${hold} holdout.`,
      cue: "Trace the gold and gray lines. Lower means less error.",
      notes: `Gold is Kernel. Gray repeats last year’s acreage. Across ${grainPair.period}, grain beat that baseline in ${gw} of ${gn} years. Silage beat it in ${sw} of ${sn}. The harder question is how wide a range we need around each forecast.`,
      view: {title: `${grain} · average absolute grain error, ${grainPair.period}`, vals: grainErrors, fmt: pc1, ramp: SEQ2,
        ends: ["closer", "", "larger miss"], caption: "Each state shows its average percentage miss. The lines compare acreage-weighted error by year."}},
    {speaker: 1, short: "Ranges", ask: "Ask 3 · how confident are you", t: `80% ranges for ${picks}`, secs: 20,
      tiles: [{v: `${gi} of ${gin}`, l: `Grain states inside, ${hold}`, s: G.inside80_backtest_rate != null ? `${pc1(G.inside80_backtest_rate)} in the backtest` : ""}, {v: `${si} of ${sin}`, l: `Silage states inside, ${hold}`, s: Sl.inside80_backtest_rate != null ? `${pc1(Sl.inside80_backtest_rate)} in the backtest` : ""}],
      b: `One widening factor per crop${k ? ` (×${k})` : ""} was fitted on the years before ${hold}, leaving one year out at a time. Then ${hold} was scored once.`,
      math: [["Range = forecast × exp(c ± k × h)", "c and h are the midpoint and half-width between the 10th and 90th percentiles of log(actual / forecast). k widens the range.",
          `Take the 10th and 90th percentiles of past log ratios of actual to forecast acres. Their midpoint is c and half their distance is h. Widen h by k. The minus sign gives the low end and the plus sign gives the high end. Exponentiating converts both to multipliers for the forecast.`]],
      cue: "Point to Iowa. Ask the last question, then pass to Speaker 2.",
      notes: `Our ranges aim to cover four out of five outcomes. In ${hold}, they covered ${gi} of ${gin} grain states and ${si} of ${sin} silage states. Iowa’s silage total fell below its range. Why is silage harder to predict?`,
      view: {title: `${silage} · did the ${hold} silage total fall inside the 80% range?`, vals: coverage,
        binary: ["Outside", "Inside"], colors: ["#c7603a", "#177b79"], fmt: v => v ? "Inside" : "Outside", outline: ["IA","WI"],
        caption: `Iowa · ${kfmt(ia?.actual)} acres against ${kfmt(ia?.lo80)}–${kfmt(ia?.hi80)}. Wisconsin · ${kfmt(wi?.actual)} against ${kfmt(wi?.lo80)}–${kfmt(wi?.hi80)}.`}},
    {speaker: 2, short: "Why / why not", ask: "Ask 4 · explain why you can or can't", t: `${grain} and ${silage} · testing ${variants.join(" and ")}`, secs: 32,
      list: [["Forecast later: Sep 15 → Nov 15", `grain ${pc1(lt("grain", "sep"))} → ${pc1(lt("grain", "nov"))}; silage ${pc1(lt("silage", "sep"))} → ${pc1(lt("silage", "nov"))}`],
        ...(b8 != null ? [["Add dairy herds and FSA failed acres (B-S8)", `${pc1(b6b)} → ${pc1(b8)}`]] : []), ...(b7 != null ? [["Pin states to a national total (B-S7)", `${pc1(b6a)} → ${pc1(b7)}`]] : [])],
      math: [
        ...(b8 != null ? [[`B-S8 = ${silage} × exp(δ)`, "δ is a ridge correction from dairy and FSA data, limited to ±0.25.",
          `Delta is a correction learned from dairy and FSA reports and limited to ±0.25. A positive delta raises the ${silage} forecast, a negative one lowers it, and zero leaves it unchanged.`]] : []),
        ...(b7 != null ? [[`B-S7 = ${silage} × √(last US / forecast US)`, "Scale each state by the same factor using last year’s final and this year’s forecast.",
          `Multiply every state by the same square-root factor. This puts the new US total at the geometric mean of last year’s actual total and this year’s ${silage} total. State shares stay the same.`]] : [])],
      src: `Silage error by state, mean over the backtest years${y8 ? ` (B-S8 compared over ${y8[0]}–${y8[1]})` : ""}.`,
      cue: "Take over on slide 7. Answer the question and point to the blue states.",
      notes: `Because a farmer can change plans. Corn planted for grain can become silage if drought hits. Waiting until November helped grain more than silage. We tried adding dairy and farm reports in B-S8 and adjusting the national total in B-S7. B-S8 helped in the blue states, but both alternatives raised overall state error slightly. We kept ${silage}.`,
      view: {title: `B-S8 vs. ${silage} · change in mean absolute error`, vals: delta, div: true,
        fmt: v => sg1(v).replace("%"," pp"), ends: ["B-S8 closer", "similar", "B-S6 closer"],
        caption: `Adding dairy and farm reports · blue means a smaller miss, red a larger one. ${y8 ? y8.join("–") : ""}, percentage points.`}},
    {speaker: 2, short: "Weather", ask: "Trap: the satellite signal alone, without weather and prices", t: `${silage} silage · what drought changes`, secs: 24,
      tiles: [{v: w12 ? kfmt(w12.moved) : "—", l: "More silage acres if 2012 repeats", s: w12 ? `US silage ${kfmt(w12.us0)} → ${kfmt(w12.us1)}` : ""}, {v: (cowsUS / 1e6).toFixed(1) + "M", l: `Milk cows, ${EXT.county.census_years.at(-1)} Census`, s: "silage is grown near them"}],
      math: [
        ["f = 1 − forecast yield / trend yield", "The trend uses a line fitted to at least five final yields from the previous ten years.",
          `Divide expected yield by the yield we would expect from the historical trend. Subtract that fraction from one. A positive f is the percentage shortfall expressed as a decimal.`],
        ["C = γ × max(0, f − θ) × prior grain acres", `θ = ${theta} is fixed. Only α and γ are fitted on earlier years. For ${DR?.year ?? "—"}, γ = ${DR?.gamma ?? "—"}.`,
          `Theta is the fixed ${DR ? Math.round(DR.threshold*100) : "—"}% threshold. Keep only the shortfall above it. Multiply that excess by gamma (${DR?.gamma ?? "—"} for ${DR?.year ?? "—"}) and last year’s grain acres. The result is additional silage acreage. We fit alpha first and gamma second on earlier years.${chopExample}`],
        ["Extra acres = max(0, C_replay − C_base)", "Apply the 2012 shortfall to today’s acreage. Count only the increase in each state.",
          `Subtract the chopping already in the forecast from the replay estimate in each state. Keep positive increases and add them across states. That avoids counting existing drought effects twice.`]],
      cue: "Point to Illinois, then give the national increase.",
      notes: `What if we replayed the 2012 drought on today’s acres? When yield falls more than ${DR ? 100 * DR.threshold : "—"}% below trend, we estimate how much extra corn farmers might chop. Illinois alone adds about ${replay.IL == null ? "—" : acres(Math.round(replay.IL / 1000) * 1000)} acres. Nationally, we add about ${w12 ? (Math.round(w12.moved / 1000) * 1000).toLocaleString("en-US") : "—"} silage acres. Can we see that harvest decision from space?`,
      view: {title: `${silage} · extra silage acres in a 2012 drought replay`, vals: replay, ramp: SEQ2, fmt: kfmt,
        focus: ["IL"], caption: `Illinois · ${acres(replay.IL)} extra acres if 2012 yield losses repeat on today’s acreage.`}},
    {speaker: 2, short: "From space", ask: "Ask 5 · a signal NASS doesn't use for acreage", t: "Sentinel-2 field rule · silage or grain?", secs: 36,
      tiles: [{v: FIELDS ? `${FIELDS.correct} of ${FIELDS.n}` : "—", l: "Correct Maryland field-year calls", s: "labels from USDA ARS Beltsville"}, {v: FIELDS?.cutoff != null ? `< ${FIELDS.cutoff} days` : "—", l: "80% to 20% greenness", s: "one cut-off, learned in Quebec"}],
      math: [
        ["NDVI = (NIR − red) / (NIR + red)", "Use near-infrared and red light to track greenness. Smooth the daily curve over 15 days.",
          `NDVI measures greenness. Subtract reflected red light from near-infrared light and divide by their sum. We remove cloudy pixels and smooth the daily curve over 15 days.`],
        [`X = day₂₀% − day₈₀% · silage if X < ${cutoff} days`, "After the peak, time the fall from 80% to 20% of the field’s own range.",
          `Find when greenness first falls to 80% and then 20% of this field’s seasonal range after its peak. Subtract the two dates. A drop shorter than ${cutoff} days points to a one-pass chop.`],
        [`X < ${cutoff} + 3 and winter NDVI > 0.65`, "Also call silage under this condition in winter-vegetation counties. Otherwise call grain.",
          `For a borderline drop, allow three extra days only in a county with winter vegetation and only if median winter NDVI exceeds 0.65. Otherwise the rule calls grain.`]],
      src: "USDA labels come from one Maryland research farm. These field calls do not enter the acreage forecasts.",
      cue: "Show Field 280, then click Field 24. Run the live check only if time permits.",
      demo: demo ? `Any field in the US (live) → paste ${demo.lat.toFixed(5)}, ${demo.lon.toFixed(5)} → Set pin → Season ${demo.year} → Check this field. The live check samples a 45 m radius. Compare its drop time with the whole field. If the archive is slow, return to USDA test fields → ${demo.year} → Field ${demo.field}.` : "",
      notes: `Here’s one USDA research farm in Beltsville, Maryland. We checked ${nFields ?? "—"} fields across ${FIELDS?.n ?? "—"} field-seasons. The gold outline marks Field ${demo?.field ?? "—"}. Its greenness dropped in ${demo?.features.drop_days ?? "—"} days. That’s under ${cutoff} days, a sign it was chopped green for silage. Field ${slow?.field ?? "—"} faded over ${slow?.features.drop_days ?? "—"} days as grain dried. USDA confirms both. We got ${FIELDS?.correct ?? "—"} of ${FIELDS?.n ?? "—"} right. Would the same rule work elsewhere?`,
      view: {field: true, focus: ["MD"], vals: {MD: nFields}, title: "Beltsville, Maryland · USDA research farm",
        caption: `${nFields ?? "—"} fields · ${FIELDS?.n ?? "—"} harvest records · ${FIELDS?.correct ?? "—"} correct calls`},
      go: () => openFieldCard("test", demo), done: closeFieldCard},
    {speaker: 2, short: "Traps", ask: "The traps you warned us about", t: "Sentinel-2 field rule across regions", secs: 27,
      list: [["One harvest calendar", early && late ? `Half of silage chopped by ${doyDate(early[1].typical_half_doy)} in ${NAMES[early[0]] || early[0]}, ${doyDate(late[1].typical_half_doy)} in ${NAMES[late[0]] || late[0]}: each field is read from its own peak` : "Each field is read from its own peak"],
        ["Soil colour differs by region", "The rule uses each field's own green-to-bare range, never a fixed threshold"], ["Clouds", "Cloudy pixels are dropped one by one; the curve is smoothed across passes"],
        ["Satellite alone", "Certified acres, drought and yield go in first"], ["Over-calibrating to one place", "Cut-off learned in Quebec, tested in Maryland: another country, another soil"]],
      cue: "Move from Maryland to the two outlined states. Read their dates.",
      notes: `Timing is the challenge. Half the silage harvest typically happens by ${early ? doyDate(early[1].typical_half_doy) : "—"} in ${early ? NAMES[early[0]] : "—"} and ${late ? doyDate(late[1].typical_half_doy) : "—"} in ${late ? NAMES[late[0]] : "—"}. We start each field’s clock at its own peak and measure the drop against its own range. We learned the cutoff in Quebec and tested it in Maryland. We still need evidence from more regions.`,
      view: {layer: "harvest", title: "Typical date half the silage has been chopped", focus: [early?.[0], late?.[0]],
        caption: [early,late].filter(Boolean).map(([st,r]) => `${NAMES[st]} · ${doyDate(r.typical_half_doy)}`).join("     /     ")}},
    {speaker: 2, short: "$100M?", ask: "“Would you bet 100 million dollars on your answer?”", t: `${grain} grain leads. ${silage} silage needs more evidence.`, secs: 28,
      b: `Grain beat last year in ${gw} of ${gn} years and landed ${pc1(Math.abs(G.us_error_pct))} from NASS's ${hold} total. Silage beat last year in ${sw} of ${sn}. The next test is whether field observations improve the state forecasts. After Finish, use “Find your area” to explore a county.`,
      src: `Code and data are open: ${REPO_URL().replace("https://", "")}`, credits: true,
      cue: "Pause on the final question. Click Finish after the closing line.",
      notes: `So where would we put our money? Grain. For silage, we’d report the range and keep watching the harvest. Our next test is whether field observations reduce state errors across regions. For now, the satellite check stays separate from both acreage forecasts. Thank you.`,
      view: {layer: "forecast", crop: "silage", title: `${silage} · 2026 silage acres`,
        caption: `US forecast · ${kfmt(us(gid).v)} grain acres and ${kfmt(us(sid).v)} silage acres. Field checks are a separate test.`}},
  ];
}
let SCARD = null;   // /api/scorecard: the one-time grade on the held-out year
function briefingView(view) {
  M.briefView = view;
  M.layer = view.layer || "history";
  M.crop = view.crop || "silage";
  if (view.year != null) M.year = view.year;
  M.sel = null;
  document.body.classList.toggle("field-step", !!view.field);
  $("#tip").hidden = true;
  draw();
  const focus = GEO.states.filter(s => (view.focus || []).includes(s.code));
  if (focus.length) {
    const bounds = focus.map(s => s.b);
    const edge = i => (i < 2 ? Math.min : Math.max)(...bounds.map(b => b[i]));
    zoomToRect([0,1,2,3].map(edge), 0.73, 2.8, 680);
  } else tween({k: 1, tx: 0, ty: 0}, 620);
}
function briefingLegend(cls) {
  const v = M.briefView, box = $("#legend-map");
  const states = GEO.states.filter(s => (v.outline || v.focus || []).includes(s.code));
  $("#selpath").setAttribute("d", states.map(s => s.d).join(" "));
  $("#usmap").setAttribute("aria-label", v.title + ". " + v.caption);
  const caption = $("#briefcaption") || el("div", {id: "briefcaption"});
  caption.textContent = v.caption;
  if (!caption.isConnected) $(".stage").append(caption);
  const title = el("div", {className: "lt", textContent: v.title});
  if (v.field) {
    if (v.picking) { box.replaceChildren(title); return; }
    const reopen = el("button", {className: "ghost", type: "button", textContent: "Show the fields"});
    reopen.onclick = () => openFieldCard("test", FC.sel || demoField());
    caption.append(" ", reopen);
    box.replaceChildren(title);
    return;
  }
  if (!cls.bins.length) { box.replaceChildren(title, "No data available"); return; }
  if (GEO.states.some(s => !["AK","HI","PR","DC"].includes(s.code) && CUR.vals[s.code] == null)) {
    title.append(el("span", {className: "missing"}, el("i", {className: "dot", style: "background:" + NODATA + ";border:1px solid var(--muted)"}), "no data"));
  }
  if (v.binary) {
    const key = v.binary.map((label,i) => el("span", {}, el("i", {className: "dot", style: "background:" + v.colors[i]}), label));
    box.replaceChildren(title, el("div", {className: "rl"}, key));
    return;
  }
  const ends = v.ends || (v.layer == "harvest" ? ["earlier", "", "later"] : ["less", "", "more"]);
  const scale = el("div", {className: "ramp"}, cls.bins.map(b => el("i", {style: "background:" + b.c})));
  const label = (n,i) => el("span", {textContent: `${CUR.fmt(n)} · ${ends[i]}`});
  box.replaceChildren(title, scale, el("div", {className: "rl"}, label(cls.bins[0].lo,0), ends[1], label(cls.bins.at(-1).hi,2)));
}
let previousMap = null, BSTEP = -1, BSTEPS = null, BT0 = 0, BSTEP0 = 0, NOTESW = null, BTICK = null;
async function startBriefing() {
  endGuide(false); closeLayerMenu(); closeFieldCard(); try { DR ??= await fetch("/api/drought").then(r => r.ok ? r.json() : null); } catch (e) { /* optional */ }
  try { SCARD ??= await fetch("/api/scorecard").then(r => r.ok ? r.json() : null); } catch (e) { /* optional */ }
  if (!TEAM) TEAM = await fetch("/api/team").then(r => r.ok ? r.json() : null).catch(() => null);
  await loadFields().catch(() => null); S.tab = "map"; draw();
  // Keep the map on the models named in the talk, then restore the viewer's selections.
  endGuide(false);
  stopPlay();
  const {layer, crop, sel, year, k, tx, ty, fcModel} = M;
  previousMap = {layer, crop, sel, year, k, tx, ty, fcModel: {...fcModel}};
  Object.assign(M.fcModel, {grain: ag9Id(), silage: bs6Id()});
  BSTEPS = briefingSteps();
  document.body.classList.add("briefing"); BSTEP = -1; BT0 = Date.now(); await briefTo(0);
  try { await document.documentElement.requestFullscreen?.(); } catch (e) { /* not allowed: fine */ }
  addEventListener("keydown", briefKey, true); BTICK = setInterval(renderNotes, 1000);
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function briefTile(x) { return el("div", {className: "btile"}, el("b", {textContent: x.v ?? "—"}), el("span", {textContent: x.l}), x.s ? el("small", {textContent: x.s}) : ""); }
function briefTo(i) {
  if (BSTEP >= 0) BSTEPS[BSTEP].done?.();
  BSTEP = Math.max(0, Math.min(BSTEPS.length - 1, i)); BSTEP0 = Date.now(); const st = BSTEPS[BSTEP];
  briefingView(st.view);
  st.go?.();
  let card = $("#briefcard"); if (!card) { card = el("div", {id: "briefcard", role: "region", "aria-live": "polite"}); document.body.append(card); }
  let bar = $("#briefbar"); if (!bar) { bar = el("div", {id: "briefbar", role: "navigation", "aria-label": "Briefing steps"}); document.body.append(bar); }
  bar.replaceChildren(...BSTEPS.map((s, j) => { const b = el("button", {type: "button", className: j == BSTEP ? "on" : j < BSTEP ? "past" : "", textContent: s.short, title: s.t}); b.onclick = () => briefTo(j); return b; }));
  const prev = el("button", {className: "ghost", type: "button", textContent: "← Back", disabled: BSTEP == 0}); prev.onclick = () => briefTo(BSTEP - 1);
  const next = el("button", {className: "act", type: "button", textContent: BSTEP == BSTEPS.length - 1 ? "Finish" : "Next →"}); next.onclick = () => BSTEP == BSTEPS.length - 1 ? endBriefing() : briefTo(BSTEP + 1);
  const exit = el("button", {className: "linkish", type: "button", textContent: "Exit (Esc)"}); exit.onclick = endBriefing;
  const notes = el("button", {className: "linkish", type: "button", textContent: self === top ? "Speaker notes (N)" : "Slide notes PDF (N)"}); notes.onclick = openNotes;
  const credits = st.credits && TEAM?.members?.length ? el("div", {className: "bcred"}, TEAM.members.map(m => el("span", {textContent: m.name + (m.role ? " · " + m.role : "")}))) : null;
  const chart = st.chart ? el("div", {className: "bcharts"}) : null; if (chart) chart.innerHTML = st.chart;
  const legend = st.legend ? el("div", {className: "blegend"}, el("i", {className: "ours"}), "Kernel", el("i", {className: "base"}), "Same as last year") : null;
  card.className = st.tiles || st.list || st.chart ? "wide" : "";
  card.replaceChildren(...[el("div", {className: "bstep"}, el("span", {textContent: `${BSTEP + 1} / ${BSTEPS.length}`}), el("span", {className: "bask", textContent: st.ask || ""})),
    el("h2", {textContent: st.t}), st.quote ? el("blockquote", {textContent: st.quote}) : null,
    st.tiles ? el("div", {className: "btiles"}, st.tiles.map(briefTile)) : null, chart, legend,
    st.list ? el("ol", {className: "blist"}, st.list.map(([a, b]) => el("li", {}, el("b", {textContent: a}), el("span", {textContent: b})))) : null,
    st.math ? el("dl", {className: "bmath"}, st.math.flatMap(([eq, note]) =>
      [el("dt", {textContent: eq}), el("dd", {textContent: note})])) : null,
    st.b ? el("p", {textContent: st.b}) : null, credits, st.src ? el("div", {className: "bsrc", textContent: st.src}) : null,
    el("div", {className: "grow"}, notes, exit, prev, next)].filter(Boolean));
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const node of [card, $("#briefcaption"), $("#legend-map"), $("#fieldcard")]) {
      if (!node) continue;
      node.getAnimations().forEach(a => a.cancel());
      const reveal = node.id == "fieldcard";
      node.animate([{opacity: reveal ? 0 : 0.3, translate: "0 7px"}, {opacity: 1, translate: "0 0"}],
        {duration: 280, delay: reveal ? 520 : 0, fill: "backwards", easing: "ease-out"});
    }
  }
  next.focus({preventScroll: true}); card.scrollTop = 0;
  bar.querySelector(".on").scrollIntoView({block: "nearest", inline: "nearest"});
  renderNotes();
}
function openNotes() {   // presenter window: the script for this step, the next step, and the clock
  // An embedded Space can open a tab but cannot reliably access its document.
  if (self !== top) {
    const page = BSTEP < 3 ? 1 : BSTEP < 6 ? 2 : BSTEP < 8 ? 3 : 4;
    const link = $("#briefguide");
    if (link.hasAttribute("download")) link.click();
    else window.open(link.href + "#page=" + page, "_blank", "noopener");
    return;
  }
  if (NOTESW && !NOTESW.closed) { NOTESW.focus(); return; }
  NOTESW = open("", "kernel-notes", "width=640,height=810"); if (!NOTESW) { alert("Allow pop-ups for this page to open the speaker notes."); return; }
  NOTESW.document.title = "Kernel briefing: speaker notes";
  NOTESW.document.body.innerHTML = `<style>body{background:#11151b;color:#e6e9ee;font:17px/1.55 -apple-system,Segoe UI,sans-serif;margin:0;padding:20px 24px}
#clock{display:flex;flex-wrap:wrap;gap:8px 16px;font:600 14px ui-monospace,Menlo,monospace;color:#9aa4b2;margin-bottom:12px}#clock span{white-space:nowrap}#clock b{color:#e3b341;font-size:21px}#pace.late{color:#f08a7a}#pace.ok{color:#7cc49a}
h1{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#e3b341;margin:16px 0 4px}h2{font-size:22px;margin:0 0 10px}#say{font-size:20px;line-height:1.55}#next{color:#9aa4b2;border-top:1px solid #2a3240;margin-top:18px;padding-top:10px}
#speaker{font-size:17px}#ask{font-size:13px;color:#9aa4b2;margin-bottom:6px}#cue{color:#e3b341;font-size:15px;margin-bottom:8px}#demo{margin-top:10px;font-size:15px}#math dt{font:600 15px/1.5 ui-monospace,monospace;color:#e3b341;overflow-wrap:anywhere}#math dd{margin:4px 0 14px;font-size:16px}
small{color:#9aa4b2}</style><div id="clock"><span>Total <b id="tot"></b></span><span>This step <b id="stp"></b></span><span id="pace"></span></div>
<h1 id="speaker"></h1><div id="ask"></div><h2 id="ttl"></h2><div id="cue"></div><div id="say"></div><div id="demo"></div><section id="extra"><h1>How to explain the equations</h1><dl id="math"></dl></section><div id="next"></div><p><small>Keys work here too: → next, ← back, Esc ends the briefing.</small></p>`;
  NOTESW.addEventListener("keydown", briefKey, true); renderNotes();
}
function renderNotes() {
  if (!NOTESW || NOTESW.closed || BSTEP < 0) return; const d = NOTESW.document, st = BSTEPS[BSTEP], nx = BSTEPS[BSTEP + 1];
  const tot = (Date.now() - BT0) / 1000, cum = BSTEPS.slice(0, BSTEP + 1).reduce((a, s) => a + (s.secs || 0), 0), all = BSTEPS.reduce((a, s) => a + (s.secs || 0), 0);
  const set = (id, v) => { const e = d.getElementById(id); if (e && e.textContent != v) e.textContent = v; };
  set("tot", `${mmss(tot)} / ${mmss(all)}`); set("stp", `${mmss((Date.now() - BSTEP0) / 1000)} / ${mmss(st.secs || 0)}`);
  const p = d.getElementById("pace"); if (p) { const late = tot > cum; p.className = late ? "late" : "ok"; p.textContent = late ? `${mmss(tot - cum)} behind` : `move on by ${mmss(cum)}`; }
  if (d.body.dataset.step == BSTEP) return;
  d.body.dataset.step = BSTEP;
  set("speaker", `Speaker ${st.speaker} · ${mmss(cum - st.secs)}–${mmss(cum)}`);
  set("cue", st.cue || ""); set("demo", st.demo || "");
  d.getElementById("extra").hidden = !st.math;
  const term = (tag, value) => { const node = d.createElement(tag); node.textContent = value; return node; };
  d.getElementById("math").replaceChildren(...(st.math || []).flatMap(([eq, note, talk]) => [term("dt", eq), term("dd", talk || note)]));
  NOTESW.scrollTo(0, 0);
  set("ask", `${BSTEP + 1} / ${BSTEPS.length} · ${st.ask || ""}`); set("ttl", st.t); set("say", st.notes || st.b || ""); set("next", nx ? `${nx.speaker !== st.speaker ? "Hand off to Speaker " + nx.speaker : "Next"} · ${nx.t}` : "Finish and take questions together.");
}
function briefKey(e) {
  if (["INPUT", "SELECT"].includes(e.target.tagName) && e.key != "Escape") return;
  const go = j => { e.preventDefault(); e.stopPropagation(); briefTo(j); };
  if (e.key == "ArrowRight" || e.key == " " || e.key == "PageDown") { e.preventDefault(); e.stopPropagation(); BSTEP == BSTEPS.length - 1 ? endBriefing() : briefTo(BSTEP + 1); }
  else if (e.key == "ArrowLeft" || e.key == "PageUp") go(BSTEP - 1);
  else if (e.key == "Home") go(0);
  else if (e.key == "End") go(BSTEPS.length - 1);
  else if (/^[1-9]$/.test(e.key)) go(+e.key - 1);
  else if (e.key == "0") go(9);
  else if (e.key == "n" || e.key == "N") { e.preventDefault(); openNotes(); }
  else if (e.key == "Escape") { e.preventDefault(); e.stopPropagation(); endBriefing(); }
}
function endBriefing() {
  if (BSTEP < 0) return;
  BSTEPS[BSTEP].done?.();
  tween.id++;
  Object.assign(M, previousMap); delete M.briefView;
  $("#briefcaption")?.remove(); $("#usmap").setAttribute("aria-label", "Map of US states");
  BSTEP = -1; $("#briefcard")?.remove(); $("#briefbar")?.remove(); document.body.classList.remove("briefing", "field-step"); removeEventListener("keydown", briefKey, true);
  clearInterval(BTICK); if (NOTESW && !NOTESW.closed) NOTESW.close(); NOTESW = null;
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => null);
  draw(); setTimeout(() => applyT(), 50);
}
function teamFooter() {
  if ($("#teamfoot") || !TEAM) return;
  document.body.append(el("footer", {id: "teamfoot"}, el("b", {textContent: TEAM.team}), " · ", (TEAM.members || []).map(m => m.name).join(", "), " · ", TEAM.event, " \u00b7 ", el("a", {href: REPO_URL(), target: "_blank", rel: "noopener", className: "brlink", textContent: "Code on GitHub"}),
    el("div", {className: "note", textContent: "Data: USDA NASS Quick Stats and Census of Agriculture, USDA FSA crop acreage, USDA RMA, NOAA nClimGrid, US Drought Monitor, ESA Sentinel-2 (Copernicus) via Microsoft Planetary Computer, USGS Landsat. Orbits: CelesTrak. Place search: OpenStreetMap."})));
}

// ---------------------------------------------------------------- "About & code": a README for the GitHub repo
const REPO_URL = () => TEAM?.repo || "https://github.com/Severynson/Hack-the-Harvest";
function headline() {   // the same live numbers the briefing uses
  const sid = bs6Id(), gid = ag9Id(), yrs = [2017, 2024];
  const err = id => { const r = (BT[id] || []).filter(x => (x.asof == null || x.asof == "nov") && x.year >= yrs[0] && x.year <= yrs[1] && x.state_error_pct != null); return r.length ? r.reduce((a, x) => a + x.state_error_pct, 0) / r.length : null; };
  const nass = (CAT.benchmarks || []).find(b => b.crop == "grain" && /NASS/i.test(b.label))?.model_id, last = (CAT.benchmarks || []).find(b => b.crop == "silage" && /last year/i.test(b.label))?.model_id;
  return {yrs, eG: err(gid), eN: nass && err(nass), eS: err(sid), eL: last && err(last), sUS: usTotal(sid, "silage"), gUS: usTotal(gid, "grain")};
}
async function aboutTab() {
  const box = $("#about"); if (!box) return;
  if (!TEAM) TEAM = await fetch("/api/team").then(r => r.ok ? r.json() : null).catch(() => null);
  await loadFields().catch(() => null);
  const R = REPO_URL(), h = headline(), f2 = v => v == null ? "—" : v.toFixed(2) + "%", f1 = v => v == null ? "—" : v.toFixed(1) + "%";
  const a = (href, text, cls = "") => el("a", {href, target: "_blank", rel: "noopener", className: cls, textContent: text});
  const card = (title, ...kids) => el("div", {className: "card"}, el("h2", {textContent: title}), ...kids);
  const branch = (name, what, path, label) => el("div", {className: "brcard"}, el("div", {className: "mono br", textContent: name}), el("p", {textContent: what}), a(R + path, label + " →", "brlink"));
  box.replaceChildren(
    el("div", {className: "abouthero"},
      el("div", {}, el("div", {className: "eyebrow", textContent: `${TEAM?.team || "Team Kernel"} · ${TEAM?.event || "Hack the Harvest 2026"}`}),
        el("h1", {textContent: "Grain or silage? Corn harvest type from public data"}),
        el("p", {textContent: "USDA's National Agricultural Statistics Service publishes how much US corn was harvested for grain and how much was chopped for silage in January. We estimate both in November, state by state, from public data, and call single fields from satellite pictures. All the code, data and tests are open."}),
        TEAM?.award ? el("p", {className: "callout", textContent: "\u{1F3C6} " + TEAM.award}) : null),
      el("div", {className: "aboutbtns"}, a(R, "⭐ View the code on GitHub", "act big"), a(R + "/blob/main/grain-or-silage.ipynb", "Open the notebook", "ghostl"),
        a(R + "/tree/hackathon-2026-submission", "Full hackathon code", "ghostl"), TEAM?.live_url ? a(TEAM.live_url, "Live board", "ghostl") : null,
        el("div", {className: "mono note", textContent: R.replace("https://", "")}))),
    el("div", {className: "aboutgrid"},
      card("What's in the repository",
        branch("main", "The clean version: one notebook (grain-or-silage.ipynb) with the three headline models, 9 MB of public data, runs start to finish offline in about 20 seconds.", "", "Browse main"),
        branch("hackathon-2026-submission", "Everything from the two hackathon days, unchanged: every experiment, all of the team's models, the agents' coordination files and the data this board reads.", "/tree/hackathon-2026-submission", "Browse the full history"),
        branch("board", "This website: the model board, its map layers, the briefing mode and the field checker (folder board/).", "/tree/board/board", "Browse the board code")),
      card("The three models, and how well they do",
        el("table", {className: "mini"},
          el("tr", {}, el("td", {}, el("b", {textContent: "A-G9 · grain acres by state"}), el("div", {className: "note", textContent: "Farmers certify their planted acres and intended use to USDA's Farm Service Agency by mid-July. Each state's FSA count differs from NASS's final by a steady ratio: learn it from the last three years and apply it."})),
            el("td", {className: "n", textContent: `${f2(h.eG)} state error`}), el("td", {className: "n muted", textContent: h.eN != null ? `NASS's own Nov forecast: ${f2(h.eN)}` : ""})),
          el("tr", {}, el("td", {}, el("b", {textContent: "B-S6 · silage acres by state"}), el("div", {className: "note", textContent: "A smoothed level of each state's past silage acres (most year-to-year swings are survey noise), plus the acres farmers chop when drought ruins the grain crop, from NASS's in-season yield forecast."})),
            el("td", {className: "n", textContent: `${f1(h.eS)} state error`}), el("td", {className: "n muted", textContent: h.eL != null ? `Same as last year: ${f1(h.eL)}` : ""})),
          el("tr", {}, el("td", {}, el("b", {textContent: "Caveman rule · silage or grain, per field"}), el("div", {className: "note", textContent: "Silage is chopped in one pass, so a field's greenness falls off a cliff; grain fades for weeks. Silage if greenness falls from 80% to 20% of its range in under 17.5 days. Learned on 801 Quebec fields, tested on USDA's Maryland fields."})),
            el("td", {className: "n", textContent: FIELDS ? `${FIELDS.correct}/${FIELDS.n} fields right` : "42/44 fields right"}), el("td", {className: "n muted", textContent: "Always guessing grain: 72.7%"}))),
        el("p", {className: "note", textContent: `State error = total acres put in the wrong state ÷ true acres, averaged over forecasts made each 15 November, ${h.yrs[0]}–${h.yrs[1]}. No model uses NASS's acreage forecast for the year it predicts. 2026 forecast: ${h.sUS ? (h.sUS.v / 1e6).toFixed(2) + "M acres of silage" : "—"}, ${h.gUS ? (h.gUS.v / 1e6).toFixed(2) + "M acres of grain" : "—"}.`})),
      card("Run it yourself",
        el("p", {className: "note", textContent: "The notebook (main branch): no accounts or keys needed."}),
        el("pre", {textContent: `git clone ${R}.git\ncd Hack-the-Harvest\npip install -r requirements.txt\njupyter lab grain-or-silage.ipynb      # Run All, about 20 seconds`}),
        el("p", {className: "note", textContent: "This board (board branch, reading the full hackathon data):"}),
        el("pre", {textContent: `git clone --branch hackathon-2026-submission ${R}.git hth\ncd hth\ngit fetch origin board && git checkout origin/board -- board\npip install pandas numpy pyarrow geopandas fastapi uvicorn\npython board/app.py                      # http://localhost:7870`})),
      card("Data (all public)",
        el("ul", {className: "srcs"}, [
          ["USDA NASS Quick Stats", "acres, yields, prices, harvest progress, milk cows", "https://quickstats.nass.usda.gov/"],
          ["USDA Census of Agriculture", "county milk cows and silage acres, 2017 and 2022", "https://www.nass.usda.gov/AgCensus/"],
          ["USDA FSA crop acreage", "acres farmers certify, by intended use", "https://www.fsa.usda.gov/news-room/efoia/electronic-reading-room/frequently-requested-information/crop-acreage-data"],
          ["USDA ARS Beltsville", "the organizers' labeled Maryland fields", ""],
          ["La Financière agricole du Québec", "801 declared grain/silage parcels, 2023", ""],
          ["ESA Copernicus Sentinel-2", "field greenness, via Microsoft Planetary Computer", "https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a"],
          ["NOAA nClimGrid · US Drought Monitor · USDA RMA", "weather, drought and insurance losses", ""],
        ].map(([n, w, u]) => el("li", {}, u ? a(u, n) : el("b", {textContent: n}), " — ", w)))),
      card("Team",
        el("div", {className: "teamlist"}, (TEAM?.members || []).map(m => el("div", {}, el("b", {textContent: m.name}), m.role ? el("div", {className: "note", textContent: m.role}) : null))),
        el("p", {className: "note", textContent: "Questions or ideas: open an issue on GitHub."}), a(R + "/issues", "Open an issue →", "brlink"))));
}

// ---------------------------------------------------------------- overlays: highway shields, cities, farms (dot density)
let CITIES = null;
const LODG = () => $("#ov-lod") || (() => { const g = svgEl("g", {id: "ov-lod"}); $("#overlays").after(g); return g; })();
function decorateRoads(rg) {        // whole-route highlight on hover, and anchor points for route shields
  const byName = {};
  rg.querySelectorAll(".road").forEach(p => { const n = OVDATA.roads.roads.find(r => r.d == p.getAttribute("d"))?.n; if (!n) return;
    p.dataset.n = n; (byName[n] ??= []).push(p);
    p.addEventListener("pointerenter", () => byName[n].forEach(q => q.classList.add("hl")));
    p.addEventListener("pointerleave", () => byName[n].forEach(q => q.classList.remove("hl"))); });
  ROADPTS = OVDATA.roads.roads.filter(r => r.c == "interstate").flatMap(r => {
    const pts = (r.d.match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g) || []).map(q => q.split(",").map(Number));
    return pts.filter((_, i) => i % 6 == 3).map(([x, y]) => ({x, y, n: r.n}));
  });
}
let ROADPTS = [];
let lodTimer = null;
function scheduleLOD() { clearTimeout(lodTimer); if (!M.briefView) lodTimer = setTimeout(drawLOD, 80); }
function viewBox() { return [(VB.x - M.tx) / M.k, (VB.y - M.ty) / M.k, (VB.x + VB.w - M.tx) / M.k, (VB.y + VB.h - M.ty) / M.k]; }
async function drawLiveOverlays() {
  if (OV.cities && !CITIES) CITIES = await fetch("/api/cities").then(r => r.ok ? r.json() : {cities: []}).then(j => j.cities.map(c => ({...c, xy: ALB(c.lon, c.lat)}))).catch(() => []);
  if (OV.farms) await loadCounties();
  $("#states")?.classList.toggle("dim", OV.trade || OV.farms); $("#usmap")?.classList.toggle("farmsdim", OV.farms);
  drawLOD();
}
function drawLOD() {
  const g = $("#overlays") ? LODG() : null; if (!g || !GEO) return;
  const [x0, y0, x1, y1] = viewBox(), k = M.k, inView = (x, y, pad = 0) => x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad;
  const kids = [], boxes = [];       // screen-space label boxes, to keep labels from piling up
  const free = (x, y, w, h) => { const sx = x * k, sy = y * k; if (boxes.some(b => sx < b[0] + b[2] && sx + w > b[0] && sy < b[1] + b[3] && sy + h > b[1])) return false; boxes.push([sx, sy, w, h]); return true; };
  // farms: dot density, denser as you zoom in
  if (OV.farms && CTY && EXT) {
    const cy = EXT.county.census_years.at(-1), corn = {}, cows = EXT.county.milk_cows[cy] || {};
    for (const [f, v] of Object.entries(EXT.county.corn_grain?.[cy] || {})) corn[f] = (corn[f] || 0) + v;
    for (const [f, v] of Object.entries(EXT.county.silage[cy] || {})) corn[f] = (corn[f] || 0) + v;
    const tier = k < 2.5 ? 0 : k < 6 ? 1 : 2, unitCorn = [25000, 8000, 2000][tier], unitCow = [5000, 1500, 400][tier];
    let dc = "", dw = "", n = 0;
    for (const c of CTY) {
      if (tier && !(c.b[2] >= x0 && c.b[0] <= x1 && c.b[3] >= y0 && c.b[1] <= y1)) continue;
      const pc = dotsFor(c, corn[c.id] || 0, unitCorn, 1), pw = dotsFor(c, cows[c.id] || 0, unitCow, 2);
      for (const [x, y] of pc) dc += `M${x.toFixed(1)},${y.toFixed(1)}h0`; for (const [x, y] of pw) dw += `M${x.toFixed(1)},${y.toFixed(1)}h0`;
      n += pc.length + pw.length; if (n > 40000) break;
    }
    kids.push(svgEl("path", {d: dc + dw, class: "dots halo"}), svgEl("path", {d: dc, class: "dots corn"}), svgEl("path", {d: dw, class: "dots cows"}));
    farmKey(unitCorn, unitCow, cy);
  } else $("#farmkey")?.remove();
  // cities: more names as you zoom in
  if (OV.cities && CITIES) {
    const maxTier = k < 2 ? 1 : k < 4 ? 2 : 3;
    for (const c of CITIES) { if (c.t > maxTier || !inView(...c.xy, 20 / k)) continue;
      const label = c.n, w = 7 + label.length * (c.t == 1 ? 6.6 : 6), r = (c.t == 1 ? 3.4 : c.t == 2 ? 2.8 : 2.3) / k;
      const showLabel = free(c.xy[0] + 5 / k, c.xy[1] - 7 / k, w, 14);
      const cg = svgEl("g", {class: "city t" + c.t}); cg.append(svgEl("circle", {cx: c.xy[0], cy: c.xy[1], r}));
      if (showLabel) { const t = svgEl("text", {x: c.xy[0] + 5 / k, y: c.xy[1] + 3.5 / k, style: `font-size:${(c.t == 1 ? 11.5 : 10.5) / k}px;stroke-width:${3 / k}px`}); t.textContent = label; cg.append(t); }
      cg.addEventListener("pointermove", e => tipText(e, `${c.n}, ${c.s}`, "Click to see the farms, cows and weather around it"));
      cg.addEventListener("pointerleave", () => $("#tip").hidden = true);
      cg.addEventListener("click", e => { if (dragged) return; e.stopPropagation(); setLocation({lat: c.lat, lon: c.lon, label: `${c.n}, ${c.s}`}); });
      kids.push(cg); }
  }
  // highway shields along interstates
  if (OV.roads && ROADPTS.length) {
    const minGap = (k < 2 ? 260 : 170) / k, placed = {}, major = /^I-(5|10|15|20|25|35|40|45|55|65|70|75|80|90|94|95)$/;
    for (const p of ROADPTS) { if (!inView(p.x, p.y) || (k < 2 && !major.test(p.n))) continue;
      if ((placed[p.n] || []).some(q => Math.hypot(q[0] - p.x, q[1] - p.y) < minGap)) continue;
      const num = p.n.replace(/^I-/, ""), w = 12 + 7 * num.length;
      if (!free(p.x - w / 2 / k, p.y - 8 / k, w, 16)) continue;
      (placed[p.n] ??= []).push([p.x, p.y]);
      const sg = svgEl("g", {class: "shield", transform: `translate(${p.x},${p.y}) scale(${1 / k})`});
      sg.append(svgEl("rect", {x: -w / 2, y: -8, width: w, height: 16, rx: 4}), Object.assign(svgEl("text", {x: 0, y: 4}), {textContent: num}));
      kids.push(sg); if (kids.length > 160) break; }
  }
  g.replaceChildren(...kids);
}
const DOTCACHE = {};
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function dotsFor(c, amount, unit, kind) {   // same random spots every time, so dots don't jump around
  const n = Math.floor(amount / unit + rng(+c.id * 7 + kind)()); if (n <= 0) return [];
  const key = c.id + ":" + kind, have = DOTCACHE[key] ??= [];
  if (have.length < n) { const r = rng(+c.id * 31 + kind * 997 + have.length); let tries = 0;
    while (have.length < n && tries++ < n * 40) { const x = c.b[0] + r() * (c.b[2] - c.b[0]), y = c.b[1] + r() * (c.b[3] - c.b[1]); if (inRings(c.rings, x, y)) have.push([x, y]); } }
  return have.slice(0, n);
}
function farmKey(unitCorn, unitCow, cy) {
  let k = $("#farmkey"); if (!k) { k = el("div", {id: "farmkey"}); $(".stage").append(k); }
  k.replaceChildren(el("b", {textContent: "\u{1F69C} Where the farms are"}),
    el("div", {}, el("i", {className: "fk corn"}), `corn: 1 dot ≈ ${unitCorn.toLocaleString("en-US")} acres`),
    el("div", {}, el("i", {className: "fk cows"}), `dairy: 1 dot ≈ ${unitCow.toLocaleString("en-US")} milk cows`),
    el("div", {className: "note", textContent: `${cy} Census of Agriculture, by county · zoom in for more detail`}));
}

// ---------------------------------------------------------------- "How the models work": the three models we use, and why the others lost
// Text comes from board/explain.json; every number is computed here from the board's backtests (BT), the scorecard and the field file.
let EXPL = null;
const guidePercent = new Intl.NumberFormat("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
// Remove binary summation noise before rounding a halfway value such as 1.685%.
function barPercent(v) { return guidePercent.format(v.toPrecision(14)) + "%"; }
function stateErrByYear(id) {
  const out = {}, hy = CAT.holdout_year || SCARD?.holdout_year || 2025;
  for (const r of BT[id] || []) if ((r.asof == null || r.asof == "nov") && r.state_error_pct != null && r.year < hy) out[r.year] = r.state_error_pct;
  return out;
}
function compareYears(A, B) {
  const years = Object.keys(A).filter(y => Number.isFinite(A[y]) && Number.isFinite(B[y])).map(Number).sort((x, y) => x - y);
  const n = years.length, contiguous = n > 1 && years.at(-1) - years[0] + 1 == n;
  const period = contiguous ? `${years[0]}–${years.at(-1)}` : years.join(", ") || "—";
  return {years, period, n, a: mean(years.map(y => A[y])), b: mean(years.map(y => B[y])), wins: years.filter(y => A[y] < B[y]).length};
}
function baselinePair(scorecard, crop) {
  const model = {}, baseline = {};
  for (const r of scorecard?.by_year || []) {
    if (r.crop != crop || r.year >= scorecard.holdout_year) continue;
    model[r.year] = r.state_error_pct;
    baseline[r.year] = r.baseline_state_error_pct;
  }
  return compareYears(model, baseline);
}
function familyStats(f, ours) {
  const ids = f.members.filter(id => MODELS[id]), rivals = ids.filter(id => id != ours);
  const reference = stateErrByYear(ours);
  let best = null;
  for (const id of rivals) {
    const p = compareYears(stateErrByYear(id), reference);
    if (p.n && (!best || p.n > best.p.n || (p.n == best.p.n && p.a < best.p.a))) best = {id, p};
  }
  return {ids, best};
}
async function howTab() {
  const box = $("#how"); if (!box) return;
  if (!EXPL) { box.replaceChildren(el("p", {className: "note", textContent: "Loading…"}));
    try { EXPL = await fetch("/api/explain").then(r => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))); }
    catch (e) { box.replaceChildren(el("div", {className: "callout", textContent: "The model guide could not load: " + e.message})); return; } }
  try { SCARD ??= await fetch("/api/scorecard").then(r => r.ok ? r.json() : null); } catch (e) { /* optional */ }
  try { DR ??= await fetch("/api/drought").then(r => r.ok ? r.json() : null); } catch (e) { /* optional */ }
  await loadFields().catch(() => null);
  if (S.tab != "how") return;
  const fill = t => String(t).replace(/\{(gamma|alpha|threshold|cutoff|year)\}/g, (_, k) => {
    const v = k == "cutoff" ? FIELDS?.cutoff : DR?.[k];
    return v == null ? "—" : k == "threshold" ? v.toFixed(2) : String(v);
  });
  const ours = Object.fromEntries(EXPL.headline.filter(h => h.crop != "field").map(h => [h.crop, modelId(h.model, h.crop)]));
  const nModels = Object.keys(MODELS).length;
  const fact = h => {
    if (h.crop == "field") return FIELDS ? [[`${FIELDS.correct} of ${FIELDS.n}`, "Maryland field-year calls correct against USDA labels"]] : [];
    const p = baselinePair(SCARD, h.crop);
    return [[pc1(p.a), `mean state error, ${p.period}`], [pc1(p.b), "copying last year, same years"], ...(p.n ? [[`${p.wins} of ${p.n}`, "years it beat copying last year"]] : [])];
  };
  const card = h => el("article", {className: "how-card how-" + h.key},
    el("div", {className: "how-chip", textContent: h.chip}), el("h3", {textContent: h.title}), el("p", {className: "how-q", textContent: h.answers}),
    el("h4", {textContent: "How it works"}),
    el("ol", {className: "how-steps"}, h.steps.map(([t, d]) => el("li", {}, el("b", {textContent: t}), el("span", {textContent: d})))),
    h.math ? el("h4", {textContent: "The math"}) : null,
    h.math ? el("div", {className: "how-math"}, el("p", {className: "how-src", textContent: h.source}),
      el("dl", {}, h.math.flatMap(([eq, note]) => [el("dt", {textContent: fill(eq)}), el("dd", {textContent: fill(note)})])),
      el("p", {className: "how-where", textContent: fill(h.where)})) : null,
    el("h4", {textContent: "Why this one"}), el("p", {className: "how-why", textContent: h.why}),
    el("div", {className: "how-sw"},
      el("div", {}, el("h4", {textContent: "Strong at"}), el("ul", {className: "how-good"}, h.strong.map(t => el("li", {textContent: t})))),
      el("div", {}, el("h4", {textContent: "Weak at"}), el("ul", {className: "how-bad"}, h.weak.map(t => el("li", {textContent: t}))))),
    el("div", {className: "how-facts"}, fact(h).map(([v, l]) => el("div", {}, el("b", {textContent: v}), el("span", {textContent: l})))),
    el("p", {className: "how-code", textContent: h.crop == "field" ? "On the map · “Silage or grain?”" : ours[h.crop] || "—"}));
  const famRows = crop => {
    const fams = EXPL.families.filter(f => f.crop == crop).map(f => ({f, st: familyStats(f, ours[crop])}));
    fams.sort((x, y) => (y.f.ours ? 1 : 0) - (x.f.ours ? 1 : 0) || (x.f.yardstick ? 1 : 0) - (y.f.yardstick ? 1 : 0) || (x.st.best?.p.a ?? 99) - (y.st.best?.p.a ?? 99));
    const max = Math.max(1, ...fams.flatMap(x => x.st.best ? [x.st.best.p.a, x.st.best.p.b] : []));
    const bar = (v, cls, id) => {
      const split = id.lastIndexOf("/") + 1;
      return el("div", {className: "how-bar " + cls},
        el("span", {className: "how-bl"}, id.slice(0, split), el("wbr"), id.slice(split)),
        el("span", {className: "how-track"}, el("i", {style: `width:${(100 * v / max).toFixed(1)}%`})),
        el("b", {textContent: barPercent(v)}));
    };
    return fams.map(({f, st}) => el("div", {className: "how-fam" + (f.ours ? " ours" : "") + (f.yardstick ? " yard" : "")},
      el("div", {className: "how-fhead"}, el("h4", {textContent: f.name}), el("span", {className: "how-tag", textContent: f.ours ? "our pick comes from here" : f.yardstick ? "yardstick, not a candidate" : `${st.ids.length} model${st.ids.length == 1 ? "" : "s"}`})),
      el("p", {className: "how-idea", textContent: f.idea}),
      st.best ? el("div", {className: "how-bars"},
        el("span", {className: "note", textContent: `Mean state error · ${st.best.p.period}`}),
        bar(st.best.p.a, "best", st.best.id), bar(st.best.p.b, "mine", ours[crop]))
        : el("p", {className: "note", textContent: "No shared years with state scores."}),
      el("dl", {className: "how-dl"}, el("dt", {textContent: "Good"}), el("dd", {textContent: f.strong}), el("dt", {textContent: "Bad"}), el("dd", {textContent: f.weak}), el("dt", {textContent: "Verdict"}), el("dd", {textContent: f.verdict})),
      el("details", {}, el("summary", {textContent: `See the ${st.ids.length} model${st.ids.length == 1 ? "" : "s"}`}), el("ul", {className: "how-list"}, st.ids.map(id => el("li", {textContent: MODELS[id]?.label || id}))))));
  };
  const grouped = new Set(EXPL.families.flatMap(f => f.members)), other = Object.keys(MODELS).filter(id => !grouped.has(id));
  const tried = crop => { const n = Object.values(MODELS).filter(m => m.target == crop).length, g = EXPL.families.filter(f => f.crop == crop).length; return `${n} models in ${g} groups`; };
  box.replaceChildren(
    el("div", {className: "how-hero"}, el("h2", {textContent: "How the models work"}),
      el("p", {textContent: `We built and tested ${nModels} ways to forecast corn acres. Two made the official forecast: one for grain, one for silage. A third checks single fields from space. Here is how each works, what it does well, where it falls short, and why the others lost.`})),
    el("h3", {className: "how-sec", textContent: "The three we use"}),
    el("div", {className: "how-three"}, EXPL.headline.map(card)),
    el("h3", {className: "how-sec", textContent: "How we chose"}),
    el("ol", {className: "how-rules"}, EXPL.rules.map(([t, d]) => el("li", {}, el("b", {textContent: t}), el("span", {textContent: d})))),
    el("h3", {className: "how-sec", textContent: "Everything else we tried"}),
    el("p", {className: "note", textContent: EXPL.error_formula + " Bars average those percentages over shared years before the holdout. Shorter is better. The top bar shows the alternative with the most shared years, breaking ties by lower mean error. The bottom bar shows our pick."}),
    el("div", {className: "how-crops"},
      el("section", {className: "card"}, el("h3", {}, "Grain ", el("span", {className: "muted", textContent: "· " + tried("grain")})), famRows("grain")),
      el("section", {className: "card"}, el("h3", {}, "Silage ", el("span", {className: "muted", textContent: "· " + tried("silage")})), famRows("silage"))),
    other.length ? el("p", {className: "note", textContent: "Not yet in a group: " + other.map(id => MODELS[id]?.label || id).join(", ")}) : "");
}
