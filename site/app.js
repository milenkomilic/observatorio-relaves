/* Observatorio de Relaves — 3D map of Chile's tailings deposits (public data). */
"use strict";

const ESTADOS = [
  ["ACTIVO", "#ffb020", "Activo"],
  ["INACTIVO", "#7fb0e0", "Inactivo"],
  ["ABANDONADO", "#ff5a4e", "Abandonado"],
  ["EN CONSTRUCCION", "#9be36b", "En construcción"],
  ["ELIMINADO", "#8a929c", "Eliminado"],
  ["EN REVISION", "#c79bff", "En revisión"],
  ["SIN DATO", "#d0d4da", "Sin dato"],
];
const COLOR = Object.fromEntries(ESTADOS.map(([k, c]) => [k, c]));
const LABEL = Object.fromEntries(ESTADOS.map(([k, , l]) => [k, l]));
const colorExpr = ["match", ["get", "estado"], ...ESTADOS.flatMap(([k, c]) => [k, c]), "#d0d4da"];
const MAG = ["interpolate", ["exponential", 2], ["get", "mag"], 5, 2, 7, 7, 8.8, 18];
const START = { center: [-71.05, -30.35], zoom: 7.1, pitch: 58, bearing: -18 };
const CHILE = [[-73.5, -38.5], [-67.5, -17.6]]; // where 98% of the deposits are

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmtInt = (n) => Number(n).toLocaleString("es-CL");
function fmtTon(t) {
  if (t == null) return "s/d";
  if (t >= 1e9) return (t / 1e9).toLocaleString("es-CL", { maximumFractionDigits: 2 }) + " Gt";
  if (t >= 1e6) return (t / 1e6).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " Mt";
  if (t >= 1e3) return (t / 1e3).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " kt";
  return fmtInt(t) + " t";
}
const fmtPpm = (v) => (v == null ? "—" : v.toLocaleString("es-CL", { maximumFractionDigits: v < 10 ? 2 : 0 }) + " ppm");

/* ---------------- map style: satellite + dark base, real terrain ---------------- */
const style = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    sat: {
      type: "raster", tileSize: 256, maxzoom: 15,
      tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg"],
      attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2023 by EOX</a> (Copernicus Sentinel data 2023), CC BY-NC-SA 4.0',
    },
    ofm: {
      type: "vector", url: "https://tiles.openfreemap.org/planet",
      attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    },
    dem: {
      type: "raster-dem", tileSize: 256, maxzoom: 14, encoding: "terrarium",
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      attribution: '<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles (AWS Open Data)</a>',
    },
    hillsrc: {
      type: "raster-dem", tileSize: 256, maxzoom: 14, encoding: "terrarium",
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0d1218" } },
    { id: "sat", type: "raster", source: "sat", paint: { "raster-saturation": -0.1, "raster-contrast": 0.08 } },
    { id: "d-water", type: "fill", source: "ofm", "source-layer": "water", layout: { visibility: "none" }, paint: { "fill-color": "#0a1826" } },
    { id: "hill", type: "hillshade", source: "hillsrc", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#05070a", "hillshade-highlight-color": "#ffffff" } },
    { id: "d-roads", type: "line", source: "ofm", "source-layer": "transportation", minzoom: 6, layout: { visibility: "none" },
      filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
      paint: { "line-color": "#3a4655", "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.4, 12, 1.6] } },
    { id: "boundary", type: "line", source: "ofm", "source-layer": "boundary", filter: ["all", ["<=", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": "rgba(255,255,255,0.35)", "line-width": ["match", ["get", "admin_level"], 2, 1.4, 0.7], "line-dasharray": [3, 2] } },
    { id: "places", type: "symbol", source: "ofm", "source-layer": "place", minzoom: 5,
      filter: ["in", ["get", "class"], ["literal", ["city", "town", "village"]]],
      layout: { "text-field": ["coalesce", ["get", "name:es"], ["get", "name"]], "text-font": ["Noto Sans Regular"],
        "text-size": ["match", ["get", "class"], "city", 14, "town", 12, 11], "text-max-width": 8,
        "symbol-sort-key": ["match", ["get", "class"], "city", 0, "town", 1, 2] },
      paint: { "text-color": "#f2f4f7", "text-halo-color": "rgba(6,9,13,0.9)", "text-halo-width": 1.5 } },
  ],
  terrain: { source: "dem", exaggeration: 1.6 },
};

const map = new maplibregl.Map({
  container: "map", style, ...START, maxPitch: 80, hash: false, attributionControl: false, antialias: true,
});
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

/* ---------------- state ---------------- */
let ALL = [];
let BY_ID = new Map();
let META = null;
let selected = null;
const filters = { q: "", estados: new Set(ESTADOS.map((e) => e[0]).filter((e) => e !== "ELIMINADO")), region: "", muro: "", onlyGeo: false };
const pct = {};

function percentile(sorted, v) {
  if (v == null || !sorted.length) return null;
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= v) lo = mid + 1; else hi = mid; }
  return Math.round((100 * lo) / sorted.length);
}

/* ---------------- data loading ---------------- */
async function load() {
  try {
    const [rel, poly, quakes, meta] = await Promise.all(
      ["data/relaves.geojson", "data/poligonos.geojson", "data/sismos.geojson", "data/meta.json"].map((u) =>
        fetch(u).then((r) => { if (!r.ok) throw new Error(u + " → " + r.status); return r.json(); })
      )
    );
    META = meta;
    rel.features.forEach((f) => {
      const t = f.properties.tonelaje;
      f.properties.r = 2.6 + Math.max(0, Math.log10(Math.max(t || 1, 1)) - 2) * 0.95;
    });
    ALL = rel.features;
    BY_ID = new Map(ALL.map((f) => [f.properties.id, f]));
    for (const k of ["as_ppm", "hg_ppm", "pb_ppm", "cu_ppm"]) {
      pct[k] = ALL.map((f) => f.properties[k]).filter((v) => v != null && !(k === "as_ppm" && v >= 100000)).sort((a, b) => a - b);
    }
    return { rel, poly, quakes };
  } catch (err) {
    document.body.insertAdjacentHTML("beforeend",
      `<div class="warn" style="position:fixed;top:90px;left:50%;transform:translateX(-50%);z-index:9;max-width:520px">No se pudieron cargar los datos (${esc(err.message)}). Abre el sitio con un servidor local: <span class="mono">python -m http.server 8080 -d site</span></div>`);
    throw err;
  }
}

function addLayers({ rel, poly, quakes }) {
  map.addSource("relaves", { type: "geojson", data: rel, promoteId: "id" });
  map.addSource("poly", { type: "geojson", data: poly });
  map.addSource("quakes", { type: "geojson", data: quakes });

  map.addLayer({ id: "quakes", type: "circle", source: "quakes", layout: { visibility: "none" },
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, ["*", MAG, 0.7], 9, ["*", MAG, 1.6]],
      "circle-color": ["interpolate", ["linear"], ["get", "mag"], 5, "#ffe9a8", 6.5, "#ffd35a", 8, "#ff8a3d"],
      "circle-opacity": 0.28, "circle-stroke-color": "#ffd35a", "circle-stroke-width": 0.8, "circle-stroke-opacity": 0.6,
    } });
  map.addLayer({ id: "poly-fill", type: "fill", source: "poly", minzoom: 9,
    paint: { "fill-color": colorExpr, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0, 11.5, 0.42] } });
  map.addLayer({ id: "poly-line", type: "line", source: "poly", minzoom: 9,
    paint: { "line-color": colorExpr, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 15, 2.4], "line-opacity": 0.95 } });
  map.addLayer({ id: "sel-halo", type: "circle", source: "relaves", filter: ["==", ["get", "id"], ""],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, ["+", 8, ["*", ["get", "r"], 0.75]], 9, ["+", 8, ["*", ["get", "r"], 1.25]], 13, ["+", 9, ["*", ["get", "r"], 2.1]]], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.5 } });
  map.addLayer({ id: "relaves", type: "circle", source: "relaves",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, ["*", ["get", "r"], 0.75], 9, ["*", ["get", "r"], 1.25], 13, ["*", ["get", "r"], 2.1]],
      "circle-color": colorExpr,
      "circle-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0.88],
      "circle-stroke-color": ["case", ["boolean", ["feature-state", "hover"], false], "#ffffff", "#0b0e12"],
      "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 2, 1],
    } });
  map.addLayer({ id: "relaves-label", type: "symbol", source: "relaves", minzoom: 11.5,
    layout: { "text-field": ["get", "nombre"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true },
    paint: { "text-color": "#ffffff", "text-halo-color": "#0b0e12", "text-halo-width": 1.6 } });
  try {
    map.setSky({ "sky-color": "#0d1626", "horizon-color": "#28384f", "fog-color": "#0b0e12", "sky-horizon-blend": 0.55, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.35 });
  } catch (_) { /* sky not supported: the map works without it */ }
}

/* ---------------- filtering ---------------- */
function visible() {
  const q = filters.q.trim().toLowerCase();
  return ALL.filter(({ properties: p }) =>
    filters.estados.has(p.estado) &&
    (!filters.region || p.region === filters.region) &&
    (!filters.muro || p.muro === filters.muro) &&
    (!filters.onlyGeo || p.as_ppm != null) &&
    (!q || `${p.nombre} ${p.empresa} ${p.faena} ${p.comuna}`.toLowerCase().includes(q))
  );
}

function sortList(list) {
  const key = $("sort").value;
  const by = {
    tonelaje: (a, b) => (b.properties.tonelaje || 0) - (a.properties.tonelaje || 0),
    sismos: (a, b) => b.properties.sismos_m5_50km - a.properties.sismos_m5_50km,
    arsenico: (a, b) => (b.properties.as_ppm ?? -1) - (a.properties.as_ppm ?? -1),
    nombre: (a, b) => a.properties.nombre.localeCompare(b.properties.nombre, "es"),
  }[key];
  return [...list].sort(by);
}

function applyFilters() {
  const list = visible();
  const ids = list.map((f) => f.properties.id);
  const filter = ["in", ["get", "id"], ["literal", ids]];
  if (map.getLayer("relaves")) {
    map.setFilter("relaves", filter);
    map.setFilter("relaves-label", filter);
    map.setFilter("poly-fill", filter);
    map.setFilter("poly-line", filter);
  }
  renderStats(list);
  renderList(list);
  renderChips();
}

/* ---------------- UI renderers ---------------- */
function renderStats(list) {
  const n = (s) => list.filter((f) => f.properties.estado === s).length;
  const ton = list.reduce((s, f) => s + (f.properties.tonelaje || 0), 0);
  $("stats").innerHTML = [
    [fmtInt(list.length), "depósitos visibles"],
    [fmtInt(n("ABANDONADO")), "abandonados"],
    [fmtInt(n("ACTIVO")), "activos"],
    [fmtTon(ton), "tonelaje autorizado"],
  ].map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join("");
}

function renderChips() {
  const counts = {};
  ALL.forEach((f) => (counts[f.properties.estado] = (counts[f.properties.estado] || 0) + 1));
  $("estadoChips").innerHTML = "<legend>Estado 2026</legend>" + ESTADOS.filter(([k]) => counts[k]).map(([k, c, l]) =>
    `<button type="button" class="chip" style="--c:${c}" data-estado="${k}" aria-pressed="${filters.estados.has(k)}"><i></i>${l}<span class="n">${counts[k]}</span></button>`
  ).join("");
}

function renderList(list) {
  const sorted = sortList(list);
  const key = $("sort").value;
  $("listCount").textContent = `${fmtInt(sorted.length)} depósitos`;
  $("list").innerHTML = sorted.map(({ properties: p }) => {
    const v = key === "sismos" ? `${p.sismos_m5_50km} sismos` : key === "arsenico" ? fmtPpm(p.as_ppm) : fmtTon(p.tonelaje);
    return `<li role="option" tabindex="0" data-id="${esc(p.id)}" aria-selected="${p.id === selected}" style="--c:${COLOR[p.estado] || "#ccc"}"><i></i><div class="nm"><b>${esc(p.nombre)}</b><span>${esc(p.comuna)} · ${esc(p.empresa || p.faena)}</span></div><span class="v">${v}</span></li>`;
  }).join("");
}

function meter(label, key, value) {
  const p = percentile(pct[key], value);
  const w = p == null ? 0 : Math.max(3, p);
  return `<div class="meter"><span>${label}</span><div class="bar" title="${p == null ? "Sin dato" : "Mayor que el " + p + "% de los depósitos medidos"}"><i style="width:${w}%"></i></div><span class="num">${fmtPpm(value)}${p == null ? "" : `<br><span class="pct">p${p}</span>`}</span></div>`;
}

function renderDetail(p, coords) {
  const flagged = p.flags.includes("arsenico_atipico");
  $("detailBody").innerHTML = `
    <div class="d-eyebrow"><span class="badge" style="--c:${COLOR[p.estado] || "#ccc"}">${esc(LABEL[p.estado] || p.estado)}</span><span>${esc(p.tipo)}</span></div>
    <h2 class="d-title">${esc(p.nombre)}</h2>
    <p class="d-sub">${esc(p.empresa)}${p.faena ? " · faena " + esc(p.faena) : ""}<br>${esc(p.comuna)}, ${esc(p.region)}</p>
    <div class="kv">
      <div><span>Tonelaje autorizado</span><b class="big">${fmtTon(p.tonelaje)}</b></div>
      <div><span>Método del muro</span><b>${esc(p.muro.toLowerCase())}</b></div>
      <div><span>Recurso</span><b>${esc(p.recurso.toLowerCase())}</b></div>
      <div><span>Resolución</span><b>${p.resolucion ? "N.º " + esc(p.resolucion) : "s/d"}${p.fecha_resolucion ? " · " + esc(p.fecha_resolucion) : ""}</b></div>
    </div>
    <div class="section"><h3>Sismos cercanos desde 2000</h3>
      <div class="quakes"><div><b class="big">${p.sismos_m5_50km}</b><span>de magnitud 5 o más a 50 km o menos</span></div><div><b class="big">${p.sismos_m7_150km}</b><span>de magnitud 7 o más a 150 km o menos</span></div></div>
    </div>
    <div class="section"><h3>Química del relave</h3>
      ${p.as_ppm == null ? `<p class="fine">Sin muestra de Sernageomin a 1 km o menos.</p>` : `
      ${meter("Arsénico", "as_ppm", flagged ? null : p.as_ppm)}
      ${flagged ? `<div class="warn">El arsénico registrado (${fmtPpm(p.as_ppm)}) es implausible: equivale a más de un 10% del material. Probablemente es un error de unidad en la fuente, por eso no se compara.</div>` : ""}
      ${meter("Mercurio", "hg_ppm", p.hg_ppm)}
      ${meter("Plomo", "pb_ppm", p.pb_ppm)}
      ${meter("Cobre", "cu_ppm", p.cu_ppm)}
      <p class="fine">Muestra a ${p.geoq_km} km. La barra compara con todos los depósitos medidos (p50 = mitad de ellos).</p>`}
    </div>
    <div class="section links"><h3>Ubicación y fuente</h3>
      <p class="mono">${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}</p>
      <p>Catastro de Depósitos de Relaves 2026, <a href="https://www.sernageomin.cl/catastro-relaves.html" target="_blank" rel="noopener">Sernageomin</a> · ID ${esc(p.id)}</p>
    </div>`;
  $("detail").hidden = false;
  document.body.classList.add("detail-open");
}

/* ---------------- selection & camera ---------------- */
function select(id, fly = true) {
  const f = BY_ID.get(id);
  if (!f) return;
  selected = id;
  map.setFilter("sel-halo", ["==", ["get", "id"], id]);
  renderDetail(f.properties, f.geometry.coordinates);
  document.querySelectorAll("#list li").forEach((li) => li.setAttribute("aria-selected", String(li.dataset.id === id)));
  history.replaceState(null, "", "#" + encodeURIComponent(id));
  if (fly) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.setTerrain({ source: "dem", exaggeration: Math.min(1, Number($("exag").value) || 1) });
    map.flyTo({ center: f.geometry.coordinates, zoom: 13.4, pitch: 58, bearing: map.getBearing() - 30, duration: reduce ? 0 : 2800, essential: true,
      padding: { left: innerWidth > 900 ? 360 : 0, right: innerWidth > 900 ? 400 : 0, top: 60, bottom: 60 } });
  }
}

function clearSelection() {
  selected = null;
  map.setFilter("sel-halo", ["==", ["get", "id"], ""]);
  $("detail").hidden = true;
  document.body.classList.remove("detail-open");
  history.replaceState(null, "", location.pathname);
  document.querySelectorAll("#list li[aria-selected=true]").forEach((li) => li.setAttribute("aria-selected", "false"));
}

/* Exaggerated relief looks great from afar, but up close it can lift the ground above the camera
   (deposits sit at up to ~4,000 m). The effective exaggeration fades to 1× as the camera gets closer. */
function terrainFactor(zoom) {
  return Math.min(1, Math.max(0, (11.5 - zoom) / 4));
}
function applyTerrain() {
  const user = Number($("exag").value);
  if (user <= 0) { map.setTerrain(null); return; }
  const eff = 1 + (user - 1) * terrainFactor(map.getZoom());
  const current = map.getTerrain();
  if (!current || Math.abs((current.exaggeration ?? 1) - eff) > 0.02) map.setTerrain({ source: "dem", exaggeration: Math.max(0.5, eff) });
}

let orbiting = false;
function orbit() {
  if (!orbiting) return;
  map.setBearing(map.getBearing() + 0.12);
  requestAnimationFrame(orbit);
}
function setOrbit(on) {
  orbiting = on && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("tOrbit").classList.toggle("on", orbiting);
  if (orbiting) orbit();
}

/* ---------------- wiring ---------------- */
function populateSelects() {
  const uniq = (k) => [...new Set(ALL.map((f) => f.properties[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  $("region").innerHTML = `<option value="">Todas</option>` + uniq("region").map((r) => `<option>${esc(r)}</option>`).join("");
  $("muro").innerHTML = `<option value="">Todos</option>` + uniq("muro").map((r) => `<option value="${esc(r)}">${esc(r.toLowerCase())}</option>`).join("");
}

function renderLegend() {
  $("legend").innerHTML = `<span class="t">Estado</span>` +
    ESTADOS.slice(0, 4).map(([, c, l]) => `<div style="--c:${c}"><i></i>${l}</div>`).join("") +
    `<span class="t">Tamaño: tonelaje autorizado</span><div class="sz"><i style="width:6px;height:6px"></i><i style="width:11px;height:11px"></i><i style="width:17px;height:17px"></i><span>1 kt · 1 Mt · 1 Gt</span></div><span class="hint">Arrastra para mover · clic derecho y arrastra para girar e inclinar · rueda para acercar</span>`;
}

function wire() {
  let hoverId = null;
  map.on("mousemove", "relaves", (e) => {
    const f = e.features[0];
    if (hoverId !== null) map.setFeatureState({ source: "relaves", id: hoverId }, { hover: false });
    hoverId = f.properties.id;
    map.setFeatureState({ source: "relaves", id: hoverId }, { hover: true });
    map.getCanvas().style.cursor = "pointer";
    const p = f.properties, tip = $("tip");
    tip.innerHTML = `<b>${esc(p.nombre)}</b><span>${esc(LABEL[p.estado] || p.estado)} · ${esc(p.comuna)} · ${fmtTon(p.tonelaje)}</span>`;
    tip.style.left = e.originalEvent.clientX + "px";
    tip.style.top = e.originalEvent.clientY + "px";
    tip.hidden = false;
  });
  map.on("mouseleave", "relaves", () => {
    if (hoverId !== null) map.setFeatureState({ source: "relaves", id: hoverId }, { hover: false });
    hoverId = null;
    map.getCanvas().style.cursor = "";
    $("tip").hidden = true;
  });
  map.on("click", "relaves", (e) => select(e.features[0].properties.id));
  ["mousedown", "wheel", "touchstart"].forEach((ev) => map.getCanvas().addEventListener(ev, () => orbiting && setOrbit(false), { passive: true }));

  $("q").addEventListener("input", (e) => { filters.q = e.target.value; applyFilters(); });
  $("region").addEventListener("change", (e) => { filters.region = e.target.value; applyFilters(); });
  $("muro").addEventListener("change", (e) => { filters.muro = e.target.value; applyFilters(); });
  $("onlyGeo").addEventListener("change", (e) => { filters.onlyGeo = e.target.checked; applyFilters(); });
  $("sort").addEventListener("change", applyFilters);
  $("estadoChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-estado]");
    if (!b) return;
    const k = b.dataset.estado;
    filters.estados.has(k) ? filters.estados.delete(k) : filters.estados.add(k);
    applyFilters();
  });
  const pick = (e) => { const li = e.target.closest("li[data-id]"); if (li) select(li.dataset.id); };
  $("list").addEventListener("click", pick);
  $("list").addEventListener("keydown", (e) => { if (e.key === "Enter") pick(e); });
  $("closeDetail").addEventListener("click", clearSelection);

  document.querySelectorAll("[data-base]").forEach((b) => b.addEventListener("click", () => {
    const sat = b.dataset.base === "sat";
    map.setLayoutProperty("sat", "visibility", sat ? "visible" : "none");
    ["d-water", "d-roads"].forEach((l) => map.setLayoutProperty(l, "visibility", sat ? "none" : "visible"));
    document.querySelectorAll("[data-base]").forEach((x) => x.classList.toggle("on", x === b));
  }));
  $("exag").addEventListener("input", (e) => {
    $("exagOut").textContent = Number(e.target.value).toFixed(1) + "×";
    applyTerrain();
  });
  map.on("zoomend", applyTerrain);
  const toggle = (btn, layers) => btn.addEventListener("click", () => {
    const on = !btn.classList.contains("on");
    btn.classList.toggle("on", on);
    layers.forEach((l) => map.setLayoutProperty(l, "visibility", on ? "visible" : "none"));
  });
  toggle($("tPoly"), ["poly-fill", "poly-line"]);
  toggle($("tQuake"), ["quakes"]);
  $("tOrbit").addEventListener("click", () => setOrbit(!orbiting));
  $("reset").addEventListener("click", () => {
    clearSelection();
    const wide = innerWidth > 900;
    map.fitBounds(CHILE, { pitch: 35, bearing: 0, duration: 2200, padding: { top: 100, bottom: 90, left: wide ? 370 : 20, right: wide ? 60 : 20 } });
  });

  $("aboutBtn").addEventListener("click", () => $("about").showModal());
  $("closeAbout").addEventListener("click", () => $("about").close());
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== $("q")) { e.preventDefault(); $("q").focus(); }
    if (e.key === "Escape" && !$("about").open) clearSelection();
  });
}

function renderAbout() {
  const extra = [
    { nombre: "Imagen satelital: Sentinel-2 cloudless 2023, EOX (CC BY-NC-SA 4.0)", url: "https://s2maps.eu" },
    { nombre: "Relieve: Terrain Tiles, AWS Open Data", url: "https://registry.opendata.aws/terrain-tiles/" },
    { nombre: "Mapa oscuro, límites y nombres: OpenFreeMap, OpenMapTiles y colaboradores de OpenStreetMap", url: "https://openfreemap.org" },
  ];
  $("srcList").innerHTML = [...META.fuentes, ...extra].map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.nombre)}</a></li>`).join("");
  $("stamp").textContent = `${fmtInt(META.depositos)} depósitos · datos al ${META.generado}`;
}

window.observatorio = { map }; // handy for debugging in the browser console
const dataReady = load();
map.on("load", async () => {
  const data = await dataReady;
  addLayers(data);
  populateSelects();
  renderLegend();
  renderAbout();
  wire();
  applyFilters();
  const fromHash = decodeURIComponent(location.hash.slice(1));
  if (fromHash && BY_ID.has(fromHash)) select(fromHash);
});
