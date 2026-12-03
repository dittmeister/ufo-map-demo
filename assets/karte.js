import * as maplibregl from "./vendor/maplibre-gl.mjs";

const STIL = "https://tiles.openfreemap.org/styles/positron";
const KAT = {
  himmel: { name: "Himmelskörper", farbe: "#2F5BD3" },
  satellit: { name: "Satelliten", farbe: "#1F8A84" },
  flug: { name: "Fluggeräte & Ballons", farbe: "#6B7280" },
  licht: { name: "Lichteffekte", farbe: "#8B5CB8" },
  offen: { name: "Offen", farbe: "#B8560B" },
  sonst: { name: "Sonstiges", farbe: "#9A9A92" },
};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const datum = (d) => d.split("-").reverse().join(".");

const alle = await (await fetch("daten/faelle.json")).json();
// Gleiche PLZ = gleicher Punkt: minimal auseinanderrücken, damit beim Hineinzoomen jeder Fall einzeln anklickbar ist
const zaehler = {};
for (const f of alle) {
  const k = f.lat + "," + f.lon, n = (zaehler[k] = (zaehler[k] || 0) + 1) - 1;
  const w = n * 2.4, r = 0.0025 * Math.sqrt(n);
  f.x = f.lon + r * Math.cos(w) * 1.6; f.y = f.lat + r * Math.sin(w);
}
const kats = Object.keys(KAT).filter((k) => alle.some((f) => f.kat === k));
const aktiv = new Set(kats);
let auswahl = null, popup = null;

// Filter-Bedienelemente
$("fKat").innerHTML = kats.map((k) => `<button class="chip" data-k="${k}" aria-pressed="true"><span class="dot" style="background:${KAT[k].farbe}"></span>${KAT[k].name}</button>`).join(" ");
$("legende").innerHTML = kats.map((k) => `<span><i style="background:${KAT[k].farbe}"></i>${KAT[k].name}</span>`).join("");
const gepZahl = {};
for (const f of alle) gepZahl[f.gep] = (gepZahl[f.gep] || 0) + 1;
$("fGep").innerHTML += Object.entries(gepZahl).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<option value="${esc(g)}">${esc(g)} (${n})</option>`).join("");

function gefiltert() {
  const z = $("fZeit").value, g = $("fGep").value, o = $("fOrt").value.trim().toLowerCase();
  const neu = alle[0]?.datum || "2100-01-01";
  const ab = z === "alle" ? "0" : z === "12m" ? String(+neu.slice(0, 4) - 1) + neu.slice(4) : z + "-01-01";
  return alle.filter((f) => aktiv.has(f.kat) && f.datum >= ab && (!g || f.gep === g) && (!o || (f.ort || "").toLowerCase().includes(o)));
}
const geo = (liste) => ({ type: "FeatureCollection", features: liste.map((f) => ({ type: "Feature", properties: { id: f.id, kat: f.kat }, geometry: { type: "Point", coordinates: [f.x, f.y] } })) });

// Karte – fällt auf einen schlichten Hintergrund zurück, wenn der Kartenserver nicht erreichbar ist
let stil = STIL, mitText = true;
try {
  const r = await fetch(STIL, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error();
} catch {
  mitText = false; $("kartenfehler").style.display = "block";
  stil = { version: 8, sources: { laender: { type: "geojson", data: "daten/laender.json" } }, layers: [
    { id: "hg", type: "background", paint: { "background-color": "#F1F1EC" } },
    { id: "lf", type: "fill", source: "laender", paint: { "fill-color": "#E6E6E0" } },
    { id: "ll", type: "line", source: "laender", paint: { "line-color": "#FFFFFF", "line-width": 1.2 } }] };
}
const karte = new maplibregl.Map({ container: "karte", style: stil, center: [10.4, 51.15], zoom: 5, minZoom: 4, maxZoom: 14,
  attributionControl: { compact: true }, cooperativeGestures: matchMedia("(pointer: coarse)").matches });
karte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
karte.on("load", () => {
  const daten = geo(gefiltert());
  karte.addSource("heat", { type: "geojson", data: daten });
  karte.addSource("punkte", { type: "geojson", data: daten, cluster: true, clusterRadius: 44, clusterMaxZoom: 12 });
  karte.addLayer({ id: "heat", type: "heatmap", source: "heat", maxzoom: 9, paint: {
    "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 4, 0.45, 9, 1.4],
    "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 4, 11, 9, 26],
    "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 6.5, 0.85, 8.5, 0],
    "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(47,91,211,0)", 0.2, "rgba(143,166,234,0.55)", 0.45, "#8FA6EA", 0.75, "#2F5BD3", 1, "#16307A"] } });
  karte.addLayer({ id: "gruppen", type: "circle", source: "punkte", minzoom: 6.5, filter: ["has", "point_count"], paint: {
    "circle-color": "#FFFFFF", "circle-stroke-color": "#14161B", "circle-stroke-width": 1.5,
    "circle-radius": ["step", ["get", "point_count"], 13, 10, 17, 50, 22] } });
  if (mitText) karte.addLayer({ id: "gruppen-zahl", type: "symbol", source: "punkte", minzoom: 6.5, filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 12 }, paint: { "text-color": "#14161B" } });
  karte.addLayer({ id: "einzel", type: "circle", source: "punkte", minzoom: 6.5, filter: ["!", ["has", "point_count"]], paint: {
    "circle-color": ["match", ["get", "kat"], ...kats.flatMap((k) => [k, KAT[k].farbe]), "#999"],
    "circle-radius": ["case", ["==", ["get", "id"], ""], 9, 6], "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1.6 } });
  for (const l of ["gruppen", "einzel"]) {
    karte.on("mouseenter", l, () => (karte.getCanvas().style.cursor = "pointer"));
    karte.on("mouseleave", l, () => (karte.getCanvas().style.cursor = ""));
  }
  karte.on("click", "gruppen", async (e) => {
    const f = e.features[0];
    const z = await karte.getSource("punkte").getClusterExpansionZoom(f.properties.cluster_id);
    karte.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2 });
  });
  karte.on("click", "einzel", (e) => zeige(e.features[0].properties.id, false));
  karte.on("moveend", liste);
  liste();
});

function aktualisieren() {
  const d = geo(gefiltert());
  karte.getSource("heat")?.setData(d); karte.getSource("punkte")?.setData(d);
  liste();
}
function liste() {
  const b = karte.getBounds();
  const sichtbar = gefiltert().filter((f) => b.contains([f.x, f.y]));
  $("anzahl").textContent = `${sichtbar.length} Sichtung${sichtbar.length === 1 ? "" : "en"}`;
  $("eintraege").innerHTML = sichtbar.length ? sichtbar.slice(0, 250).map((f) => `
    <button class="eintrag${f.id === auswahl ? " aktiv" : ""}" data-id="${f.id}">
      <span class="z1"><b>${esc(f.ort)}</b><small>${datum(f.datum)}</small></span>
      <small>${esc(f.land)} · ${f.zeit} Uhr</small>
      <span><span class="tag ${f.kat}">GEP: ${esc(f.gep)}</span></span>
    </button>`).join("") : `<p class="leer">Keine Sichtungen in diesem Ausschnitt. Herauszoomen oder Filter ändern.</p>`;
}
function zeige(id, fliegen) {
  const f = alle.find((x) => x.id === id); if (!f) return;
  auswahl = id;
  if (fliegen) karte.flyTo({ center: [f.x, f.y], zoom: Math.max(karte.getZoom(), 10.5) });
  popup?.remove();
  popup = new maplibregl.Popup({ offset: 10, maxWidth: "280px" }).setLngLat([f.x, f.y]).setHTML(
    `<div class="pop"><b>${esc(f.ort)}</b><div class="m">${datum(f.datum)} · ${f.zeit} Uhr</div><span class="tag ${f.kat}">GEP: ${esc(f.gep)}</span><br><a href="fall.html?id=${encodeURIComponent(f.id)}">Fall und Himmel ansehen →</a></div>`).addTo(karte);
  document.querySelectorAll(".eintrag").forEach((e) => e.classList.toggle("aktiv", e.dataset.id === id));
}

$("eintraege").addEventListener("click", (e) => { const b = e.target.closest(".eintrag"); if (b) zeige(b.dataset.id, true); });
$("fKat").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  const k = b.dataset.k; aktiv.has(k) ? aktiv.delete(k) : aktiv.add(k);
  b.setAttribute("aria-pressed", aktiv.has(k)); aktualisieren();
});
for (const id of ["fZeit", "fGep"]) $(id).addEventListener("change", aktualisieren);
$("fOrt").addEventListener("input", aktualisieren);
function modus(nurPunkte) {
  $("mAuto").setAttribute("aria-pressed", !nurPunkte); $("mPunkte").setAttribute("aria-pressed", nurPunkte);
  karte.setLayoutProperty("heat", "visibility", nurPunkte ? "none" : "visible");
  for (const l of ["gruppen", "gruppen-zahl", "einzel"]) if (karte.getLayer(l)) karte.setLayerZoomRange(l, nurPunkte ? 0 : 6.5, 24);
}
$("mAuto").addEventListener("click", () => modus(false));
$("mPunkte").addEventListener("click", () => modus(true));
