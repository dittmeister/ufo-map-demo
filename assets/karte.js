import * as maplibregl from "./vendor/maplibre-gl.mjs";

const STIL = "https://tiles.openfreemap.org/styles/positron";
// Überkategorien: fassen die Bewertungen der GEP grob zusammen (keine eigene Einteilung)
const KAT = {
  himmel: { name: "Himmelskörper", farbe: "#6F86C8" },
  satellit: { name: "Satelliten", farbe: "#5FA39E" },
  flug: { name: "Fluggeräte & Ballons", farbe: "#C2A15A" },
  licht: { name: "Lichteffekte", farbe: "#A58DC2" },
  sonst: { name: "Sonstige Erklärungen", farbe: "#B5B5AC" },
  offen: { name: "Noch nicht bewertet", farbe: "#E07B00" },
};
// Farbe auf der Karte: die spannenden Fälle (ungeklärt, offen) kräftig, alle erklärten gedeckt
const FARBE = { ...Object.fromEntries(Object.entries(KAT).map(([k, v]) => [k, v.farbe])), ungeklaert: "#D3245C", wenig: "#6B6E75" };
// Füllung auf der Karte: „zu wenige Angaben“ ist ein leerer Ring (weiß gefüllt, grauer Rand)
const FUELL = { ...FARBE, wenig: "#FFFFFF" };
const RAND = ["match", ["get", "c"], "wenig", FARBE.wenig, "#FFFFFF"], RANDBREITE = ["match", ["get", "c"], "wenig", 2.4, 1.6];
const STATUS = { geklaert: "Geklärt durch die GEP", ungeklaert: "Ungeklärt laut GEP", wenig: "Zu wenige Angaben", offen: "Noch nicht bewertet" };
const ZEIT = { 30: "letzte 30 Tage", 365: "letzte 12 Monate", 1826: "letzte 5 Jahre" };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const datum = (d) => d.split("-").reverse().join(".");
const handy = matchMedia("(max-width: 760px)");

const stilAnfrage = fetch(STIL, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const alle = await (await fetch("daten/faelle.json")).json();
const zaehler = {};
for (const f of alle) {
  f.status = ["offen", "ungeklaert", "wenig"].includes(f.kat) ? f.kat : "geklaert";
  // gleiche PLZ = gleicher Punkt: minimal auseinanderrücken, damit beim Hineinzoomen jeder Fall einzeln anklickbar ist
  const k = f.lat + "," + f.lon, n = (zaehler[k] = (zaehler[k] || 0) + 1) - 1;
  const w = n * 2.4, r = 0.0025 * Math.sqrt(n);
  f.x = f.lon + r * Math.cos(w) * 1.6; f.y = f.lat + r * Math.sin(w);
}
const kats = Object.keys(KAT).filter((k) => k !== "offen" && alle.some((f) => f.kat === k));
let auswahl = null, popup = null;

// Auswahllisten füllen
const anz = (fn) => alle.filter(fn).length;
$("fStatus").innerHTML = `<option value="" data-name="Alle">Alle (${alle.length})</option>` +
  Object.entries(STATUS).map(([k, n]) => `<option value="${k}" data-name="${n}">${n} (${anz((f) => f.status === k)})</option>`).join("");
$("fErkl").innerHTML = `<option value="">Alle Erklärungen</option>` + kats.map((k) => {
  const werte = {};
  for (const f of alle) if (f.kat === k) werte[f.gep] = (werte[f.gep] || 0) + 1;
  return `<optgroup label="${KAT[k].name}"><option value="k:${k}" data-name="Alle: ${KAT[k].name}">Alle: ${KAT[k].name} (${anz((f) => f.kat === k)})</option>` +
    Object.entries(werte).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<option value="g:${esc(g)}" data-name="${esc(g)}">${esc(g)} (${n})</option>`).join("") + "</optgroup>";
}).join("");
$("legende").innerHTML = `<span class="stark"><i style="background:${FARBE.ungeklaert}"></i>Ungeklärt</span><span class="stark"><i class="ring" style="border-color:${FARBE.wenig}"></i>Zu wenige Angaben</span><span class="stark"><i style="background:${FARBE.offen}"></i>Noch nicht bewertet</span>` +
  `<span class="lz">Geklärt durch die GEP:</span>` + kats.map((k) => `<span><i style="background:${KAT[k].farbe}"></i>${KAT[k].name}</span>`).join("");

// Schild mit der Bewertung der GEP, in derselben Farbe wie der Punkt
const schild = (f) => f.status === "geklaert" ? `<span class="tag ${f.kat}">${f.bew === "near" ? "GEP: wahrscheinlich " : "GEP-Erklärung: "}${esc(f.gep)}</span>`
  : f.status === "offen" ? `<span class="tag offen">Noch keine GEP-Bewertung</span>`
  : f.status === "wenig" ? `<span class="tag wenig">GEP: zu wenige Angaben</span>`
  : `<span class="tag ungeklaert">GEP: ungeklärt</span>`;
// Eigener Zeitraum: Schieberegler mit zwei Griffen über den Jahren, dahinter Balken mit der Zahl der Fälle pro Jahr
const jahrVon = Math.min(...alle.map((f) => +f.datum.slice(0, 4))), jahrBis = Math.max(new Date().getFullYear(), ...alle.map((f) => +f.datum.slice(0, 4)));
const proJahr = {}; for (const f of alle) proJahr[f.datum.slice(0, 4)] = (proJahr[f.datum.slice(0, 4)] || 0) + 1;
const maxJahr = Math.max(...Object.values(proJahr));
for (const id of ["jVon", "jBis"]) Object.assign($(id), { min: jahrVon, max: jahrBis, step: 1 });
$("jVon").value = jahrVon; $("jBis").value = jahrBis;
$("jMin").textContent = jahrVon; $("jMax").textContent = jahrBis;
$("balken").innerHTML = Array.from({ length: jahrBis - jahrVon + 1 }, (_, i) =>
  `<i data-j="${jahrVon + i}" style="height:${proJahr[jahrVon + i] ? Math.max(8, proJahr[jahrVon + i] / maxJahr * 100) : 0}%"></i>`).join("");
const jahrBereich = () => { const a = +$("jVon").value, b = +$("jBis").value; return [Math.min(a, b), Math.max(a, b)]; };
function jahreZeigen() {
  const [a, b] = jahrBereich();
  $("jahrText").textContent = a === b ? a : `${a} – ${b}`;
  const pz = (j) => (j - jahrVon) / (jahrBis - jahrVon);
  $("spur").style.setProperty("--a", pz(a)); $("spur").style.setProperty("--b", pz(b));
  document.querySelectorAll("#balken i").forEach((i) => i.classList.toggle("an", +i.dataset.j >= a && +i.dataset.j <= b));
  $("jahre").hidden = $("fZeit").value !== "eigen";
}

// Ansicht merken (Ausschnitt, Zoom, Filter), damit „Zurück zur Karte“ wieder an derselben Stelle landet
let gemerkt = null;
try { gemerkt = JSON.parse(sessionStorage.getItem("ufoAnsicht") || "null"); } catch {}
const h = location.hash.match(/^#([\d.]+)\/(-?[\d.]+)\/(-?[\d.]+)$/);
if (h) gemerkt = { ...(gemerkt || {}), z: +h[1], lat: +h[2], lon: +h[3] };
if (gemerkt?.f) for (const [id, v] of Object.entries(gemerkt.f)) { const el = $(id); if (el && [...(el.options || [{ value: v }])].some((o) => o.value === v)) el.value = v; }
function merken() {
  const c = karte.getCenter(), z = karte.getZoom();
  const f = Object.fromEntries(["fStatus", "fErkl", "fZeit", "fOrt", "jVon", "jBis"].map((id) => [id, $(id).value]));
  try { sessionStorage.setItem("ufoAnsicht", JSON.stringify({ z, lat: c.lat, lon: c.lng, f })); } catch {}
  history.replaceState(null, "", `#${z.toFixed(2)}/${c.lat.toFixed(4)}/${c.lng.toFixed(4)}`);
}
function filterWerte() {
  return { s: $("fStatus").value, e: $("fErkl").value, z: $("fZeit").value, o: $("fOrt").value.trim() };
}
function gefiltert(ohne) {     // ohne = "s" oder "e": diesen Filter auslassen (für die Zahlen in den Auswahllisten)
  const w = filterWerte(), s = ohne === "s" ? "" : w.s, e = ohne === "e" ? "" : w.e, z = w.z, o = w.o, ol = o.toLowerCase();
  const ab = z === "alle" || z === "eigen" ? "0" : new Date(Date.now() - z * 864e5).toISOString().slice(0, 10);
  const [ja, jb] = z === "eigen" ? jahrBereich() : [0, 9999];
  return alle.filter((f) => (!s || f.status === s) && f.datum >= ab && +f.datum.slice(0, 4) >= ja && +f.datum.slice(0, 4) <= jb && (!ol || (f.ort || "").toLowerCase().includes(ol)) &&
    (!e || (e.startsWith("k:") ? f.kat === e.slice(2) : f.gep === e.slice(2))));
}
// Zahlen in den Auswahllisten: berücksichtigen alle anderen Filter (z. B. „letzte 12 Monate“), so sieht man vorher, ob sich ein Filter lohnt
function zahlen() {
  const ohneS = gefiltert("s"), ohneE = gefiltert("e");
  for (const o of $("fStatus").options) o.textContent = `${o.dataset.name} (${o.value ? ohneS.filter((f) => f.status === o.value).length : ohneS.length})`;
  for (const o of $("fErkl").options) {
    if (!o.value) continue;
    const v = o.value.slice(2), n = o.value.startsWith("k:") ? ohneE.filter((f) => f.kat === v).length : ohneE.filter((f) => f.gep === v).length;
    o.textContent = `${o.dataset.name} (${n})`;
  }
}
function aktiveFilter() {
  const { s, e, z, o } = filterWerte(), a = [];
  if (s) a.push(["fStatus", STATUS[s]]);
  if (e) a.push(["fErkl", e.startsWith("k:") ? KAT[e.slice(2)].name : e.slice(2)]);
  if (z !== "alle") a.push(["fZeit", z === "eigen" ? $("jahrText").textContent : ZEIT[z]]);
  if (o) a.push(["fOrt", "„" + o + "“"]);
  $("aktiv").innerHTML = a.map(([id, t]) => `<button data-f="${id}" aria-label="Filter ${esc(t)} entfernen">${esc(t)}<span aria-hidden="true">×</span></button>`).join("");
  $("filterAuf").textContent = a.length ? `Filter (${a.length})` : "Filter";
}
const geo = (liste) => ({ type: "FeatureCollection", features: liste.map((f) => ({ type: "Feature", properties: { id: f.id, kat: f.kat, c: f.kat }, geometry: { type: "Point", coordinates: [f.x, f.y] } })) });

// Karte – fällt auf einen schlichten Hintergrund zurück, wenn der Kartenserver nicht erreichbar ist
let stil = STIL, mitText = true;
try {
  if (!(await stilAnfrage)) throw new Error();
} catch {
  mitText = false; $("kartenfehler").style.display = "block";
  stil = { version: 8, sources: { laender: { type: "geojson", data: "daten/laender.json" } }, layers: [
    { id: "hg", type: "background", paint: { "background-color": "#F1F1EC" } },
    { id: "lf", type: "fill", source: "laender", paint: { "fill-color": "#E6E6E0" } },
    { id: "ll", type: "line", source: "laender", paint: { "line-color": "#FFFFFF", "line-width": 1.2 } }] };
}
const karte = new maplibregl.Map({ container: "karte", style: stil,
  center: gemerkt?.lat != null ? [gemerkt.lon, gemerkt.lat] : [10.4, 51.15], zoom: gemerkt?.z ?? (handy.matches ? 4.6 : 5), minZoom: 4, maxZoom: 14,
  fadeDuration: 0,   // Gruppenzahlen sofort wechseln, sonst steht beim Zoomen kurz die alte Zahl über den neuen Punkten
  attributionControl: { compact: true } });
karte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
const DICHTE_BIS = 7.5;   // Dichte (Heatmap) nur rausgezoomt; ab hier nur Gruppen und Punkte, nie beides zugleich
// Beschriftungen auf Deutsch: deutscher Name, sonst der Name vor Ort
function deutsch(m) {
  for (const l of m.getStyle().layers) {
    if (l.type !== "symbol") continue;
    const t = m.getLayoutProperty(l.id, "text-field");
    if (t && JSON.stringify(t).includes("name")) m.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:de"], ["get", "name_de"], ["get", "name"]]);
  }
}
karte.on("load", () => {
  if (mitText) deutsch(karte);
  const daten = geo(gefiltert());
  karte.addSource("heat", { type: "geojson", data: daten });
  karte.addSource("punkte", { type: "geojson", data: daten, cluster: true, clusterRadius: 44, clusterMaxZoom: 12 });
  karte.addLayer({ id: "heat", type: "heatmap", source: "heat", maxzoom: DICHTE_BIS, layout: { visibility: "none" }, paint: {
    "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 4, 0.5, 7.5, 1.3],
    "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 4, 12, 7.5, 24], "heatmap-opacity": 0.85,
    "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(47,91,211,0)", 0.2, "rgba(143,166,234,0.55)", 0.45, "#8FA6EA", 0.75, "#2F5BD3", 1, "#16307A"] } });
  karte.addLayer({ id: "gruppen", type: "circle", source: "punkte", filter: ["has", "point_count"], paint: {
    "circle-color": "#FFFFFF", "circle-stroke-color": "#14161B", "circle-stroke-width": 1.5,
    "circle-radius": ["step", ["get", "point_count"], 13, 10, 17, 50, 22] } });
  if (mitText) karte.addLayer({ id: "gruppen-zahl", type: "symbol", source: "punkte", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true }, paint: { "text-color": "#14161B" } });
  karte.addLayer({ id: "einzel", type: "circle", source: "punkte", filter: ["!", ["has", "point_count"]], paint: {
    "circle-color": ["match", ["get", "c"], ...Object.entries(FUELL).flat(), "#999"],
    "circle-radius": 6.5, "circle-stroke-color": RAND, "circle-stroke-width": RANDBREITE } });
  // Ausgewählter Fall: eigene Ebene über den Gruppen, damit er auch sichtbar ist, wenn er in einer Gruppe steckt
  karte.addSource("gewaehlt", { type: "geojson", data: LEER });
  karte.addLayer({ id: "gew-puls", type: "circle", source: "gewaehlt", paint: {     // heller, breiter Ring in der Farbe des Falls
    "circle-radius": 16, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#14161B",
    "circle-stroke-width": 2.5, "circle-stroke-opacity": 0,
    // ohne Überblenden: sonst zieht die Karte den Ring beim Neustart sichtbar von groß nach klein zusammen („Einsaugen“)
    "circle-radius-transition": { duration: 0, delay: 0 }, "circle-stroke-opacity-transition": { duration: 0, delay: 0 } } });
  karte.addLayer({ id: "gew-ring", type: "circle", source: "gewaehlt", paint: {
    "circle-radius": 13, "circle-color": "rgba(255,255,255,.9)", "circle-stroke-color": "#14161B", "circle-stroke-width": 2.5 } });
  karte.addLayer({ id: "gew-punkt", type: "circle", source: "gewaehlt", paint: {
    "circle-radius": 6.5, "circle-color": ["match", ["get", "c"], ...Object.entries(FUELL).flat(), "#999"],
    "circle-stroke-color": RAND, "circle-stroke-width": ["match", ["get", "c"], "wenig", 2.4, 0] } });
  // zuletzt angesehener Fall bleibt beim Zurückkommen markiert
  let zuletzt = null; try { zuletzt = sessionStorage.getItem("ufoZuletzt"); } catch {}
  const zf = zuletzt && alle.find((x) => x.id === zuletzt);
  if (zf) {   // wie verlassen: markiert und mit Fallkarte (Handy) bzw. Fenster (Rechner); sobald die Karte steht, einmal pulsieren
    zeige(zf.id, false);
    karte.once("idle", () => setTimeout(() => { if (auswahl === zf.id) markiere(zf, true, 1); }, 300));
  }
  for (const l of ["gruppen", "einzel"]) {
    karte.on("mouseenter", l, () => (karte.getCanvas().style.cursor = "pointer"));
    karte.on("mouseleave", l, () => (karte.getCanvas().style.cursor = ""));
  }
  karte.on("click", (e) => {
    const r = handy.matches ? 22 : 10, { x, y } = e.point;
    const treffer = karte.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ["einzel", "gruppen"] })
      .map((f) => { const p = karte.project(f.geometry.coordinates); return [Math.hypot(p.x - x, p.y - y), f]; }).sort((a, b) => a[0] - b[0]);
    if (!treffer.length) return schliesseFall();
    const f = treffer[0][1];
    if (f.layer.id === "einzel") return zeige(f.properties.id, false);
    karte.getSource("punkte").getClusterExpansionZoom(f.properties.cluster_id).then((z) => karte.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2 }));
  });
  karte.on("moveend", () => { liste(); merken(); });
  liste();
});

function aktualisieren() {
  const treffer = gefiltert(), d = geo(treffer);
  // fällt der markierte Fall durch den Filter heraus, wird er abgewählt (sonst bliebe ein Kreis ohne Fall stehen)
  if (auswahl && !treffer.some((f) => f.id === auswahl)) { schliesseFall(); popup?.remove(); popup = null; abwaehlen(); }
  karte.getSource("heat")?.setData(d); karte.getSource("punkte")?.setData(d);
  aktiveFilter(); zahlen(); liste(); merken();
}
function liste() {
  // am Handy deckt der Listenkopf den unteren Kartenrand ab: was darunter liegt, zählt nicht als „im Kartenausschnitt“
  let b = karte.getBounds();
  if (handy.matches) { const c = karte.getCanvas(); b = new maplibregl.LngLatBounds(karte.unproject([0, c.clientHeight - 74]), karte.unproject([c.clientWidth, 0])); }
  const sichtbar = gefiltert().filter((f) => b.contains([f.x, f.y]));
  $("anzahl").textContent = `${sichtbar.length} Sichtung${sichtbar.length === 1 ? "" : "en"}`;
  try { sessionStorage.setItem("ufoFolge", JSON.stringify(sichtbar.map((f) => f.id))); } catch {}
  $("eintraege").innerHTML = sichtbar.length ? sichtbar.slice(0, 250).map((f) => `
    <button class="eintrag${f.id === auswahl ? " aktiv" : ""}" data-id="${f.id}">
      <span class="z1"><b>${esc(f.ort)}</b><small>${datum(f.datum)}</small></span>
      <small>${esc(f.land)} · ${f.zeit} Uhr</small>
      <span>${schild(f)}</span>
    </button>`).join("") : `<p class="leer">Keine Sichtungen in diesem Ausschnitt. Herauszoomen oder Filter ändern.</p>`;
}
const LEER = { type: "FeatureCollection", features: [] };
let pulsRaf = 0;
function markiere(f, pulsieren = true, MAL = 2) {
  karte.getSource("gewaehlt")?.setData({ type: "FeatureCollection", features: [{ type: "Feature",
    properties: { c: f.kat }, geometry: { type: "Point", coordinates: [f.x, f.y] } }] });
  cancelAnimationFrame(pulsRaf);
  if (!pulsieren || matchMedia("(prefers-reduced-motion: reduce)").matches) return karte.setPaintProperty("gew-puls", "circle-stroke-opacity", 0);
  // zwei Ringe: jeder startet direkt am Punkt, wächst nach außen und blendet dabei aus; kurze Pause, dann der nächste
  const start = performance.now(), DAUER = 1400, LAUF = 0.85;
  const schritt = (t) => {
    const k = (t - start) / DAUER;
    if (k >= MAL) return karte.setPaintProperty("gew-puls", "circle-stroke-opacity", 0);
    const x = Math.min((k % 1) / LAUF, 1), e = 1 - Math.pow(1 - x, 2);
    karte.setPaintProperty("gew-puls", "circle-radius", 17 + 24 * e);
    karte.setPaintProperty("gew-puls", "circle-stroke-opacity", x >= 1 ? 0 : 0.9 * (1 - x));
    pulsRaf = requestAnimationFrame(schritt);
  };
  pulsRaf = requestAnimationFrame(schritt);
}
function zeige(id, fliegen) {
  const f = alle.find((x) => x.id === id); if (!f) return;
  auswahl = id;
  markiere(f, fliegen);   // pulsieren nur bei Auswahl aus der Liste – wer auf den Punkt tippt, weiß ja, wo er ist
  try { sessionStorage.setItem("ufoZuletzt", id); } catch {}
  const link = `fall.html?id=${encodeURIComponent(f.id)}`;
  vorladen(f.id);
  popup?.remove(); popup = null;
  if (handy.matches) {
    // Handy: Karte unten statt kleinem Fenster – großer Knopf, gut mit dem Daumen zu treffen
    $("fkInhalt").innerHTML = `<b class="fk-ort">${esc(f.ort)}</b><div class="fk-m">${esc(f.land)} · ${datum(f.datum)} · ${f.zeit} Uhr</div>
      ${schild(f)}<a class="fk-los" href="${link}">Fall ansehen</a>`;
    const fk = $("fallkarte"); fk.classList.add("on"); fk.setAttribute("aria-hidden", "false");
    $("liste").classList.add("weg"); listeOffen(false);
    // nur so weit verschieben wie nötig: unten knapp über die Fallkarte, links/rechts weg vom Rand; oben nie
    // (zentrieren würde den Ausschnitt und damit die Liste stark verändern)
    const p = karte.project([f.x, f.y]), c = karte.getCanvas(), unten = c.clientHeight - fk.offsetHeight - 36, RAND = 30;
    const dx = p.x < RAND ? p.x - RAND : p.x > c.clientWidth - RAND ? p.x - (c.clientWidth - RAND) : 0;
    const dy = p.y > unten ? p.y - unten : 0;
    if (dx || dy) karte.panBy([dx, dy], { duration: 350 });
  } else {
    if (!karte.getBounds().contains([f.x, f.y])) karte.easeTo({ center: [f.x, f.y] });
    popup = new maplibregl.Popup({ offset: 10, maxWidth: "280px", focusAfterOpen: false }).setLngLat([f.x, f.y]).setHTML(
      `<div class="pop"><b>${esc(f.ort)}</b><div class="m">${datum(f.datum)} · ${f.zeit} Uhr</div>${schild(f)}<br><a href="${link}">Fall ansehen →</a></div>`).addTo(karte);
    popup.on("close", () => { if (auswahl === id) abwaehlen(); });
  }
  document.querySelectorAll(".eintrag").forEach((e) => e.classList.toggle("aktiv", e.dataset.id === id));
}
const vorgeladen = new Set();
function vorladen(id) {
  if (vorgeladen.has(id)) return; vorgeladen.add(id);
  fetch("daten/fall/" + encodeURIComponent(id) + ".json").catch(() => {});
  if (vorgeladen.size === 1) { const l = document.createElement("link"); l.rel = "prefetch"; l.href = "fall.html"; document.head.append(l); }
}
// Knopf sichtbar gedrückt halten, bis die Fallseite da ist; beim Zurückkommen wieder lösen
document.addEventListener("click", (e) => { const a = e.target.closest(".fk-los,.pop a"); if (a) a.classList.add("laedt"); });
// Zurück aus einem Fall: Ladezustand und Fokusrahmen des angeklickten Links zurücksetzen
addEventListener("pageshow", () => { document.querySelectorAll(".laedt").forEach((a) => { a.classList.remove("laedt"); a.blur(); }); if (document.activeElement?.matches(".fk-los,.pop a")) document.activeElement.blur(); });
function abwaehlen() {
  auswahl = null; cancelAnimationFrame(pulsRaf); karte.getSource("gewaehlt")?.setData(LEER);
  try { sessionStorage.removeItem("ufoZuletzt"); } catch {}
  document.querySelectorAll(".eintrag.aktiv").forEach((e) => e.classList.remove("aktiv"));
}
function schliesseFall() {
  const fk = $("fallkarte");
  if (fk.classList.contains("on")) { fk.classList.remove("on"); fk.style.transform = ""; fk.setAttribute("aria-hidden", "true"); $("liste").classList.remove("weg"); abwaehlen(); }
}

// Bedienung
$("eintraege").addEventListener("click", (e) => {
  const b = e.target.closest(".eintrag"); if (!b) return;
  if (handy.matches) listeOffen(false);
  zeige(b.dataset.id, true);
});
for (const id of ["fStatus", "fErkl", "fZeit"]) for (const ev of ["change", "input"]) $(id).addEventListener(ev, () => { jahreZeigen(); aktualisieren(); });   // iPhone: beide Ereignisse
let jahrRaf = 0;
for (const id of ["jVon", "jBis"]) $(id).addEventListener("input", () => { jahreZeigen(); cancelAnimationFrame(jahrRaf); jahrRaf = requestAnimationFrame(aktualisieren); });
jahreZeigen(); zahlen();
let suchTimer = 0;
function zuTreffern() {
  const o = $("fOrt").value.trim(), t = o ? gefiltert() : []; if (!t.length) return;
  const b = new maplibregl.LngLatBounds(); t.forEach((f) => b.extend([f.x, f.y]));
  karte.fitBounds(b, { padding: handy.matches ? { top: 80, bottom: 120, left: 40, right: 40 } : 60, maxZoom: 10.5, duration: 600 });
}
$("fOrt").addEventListener("input", () => { aktualisieren(); clearTimeout(suchTimer); suchTimer = setTimeout(zuTreffern, 700); });
$("fOrt").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(suchTimer); zuTreffern(); filterOffen(false); $("fOrt").blur(); } });
$("aktiv").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const el = $(b.dataset.f); el.value = el.tagName === "SELECT" ? el.options[0].value : ""; jahreZeigen(); aktualisieren();
});
$("dichte").addEventListener("change", (e) => {
  const an = e.target.checked;
  karte.setLayoutProperty("heat", "visibility", an ? "visible" : "none");
  for (const l of ["gruppen", "gruppen-zahl", "einzel"]) if (karte.getLayer(l)) karte.setLayerZoomRange(l, an ? DICHTE_BIS : 0, 24);
});
const filterOffen = (an) => { document.body.classList.toggle("filter-offen", an); $("filterAuf").setAttribute("aria-expanded", an); if (an) { listeOffen(false); schliesseFall(); } };
$("filterAuf").addEventListener("click", () => filterOffen(true));
$("filterZu").addEventListener("click", () => filterOffen(false));
const listeOffen = (an) => { $("liste").classList.toggle("offen", an); $("listeKopf").setAttribute("aria-expanded", an); };
$("fkZu").addEventListener("click", schliesseFall);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { schliesseFall(); filterOffen(false); } });

// Wischen am Handy: Liste am Kopf hoch- und runterziehen, Fallkarte nach unten wegwischen
const KOPFHOEHE = 74;
function wischen(griff, fenster, { lage, ziel, tippen }) {
  let z = null, klickWeg = false;
  griff.addEventListener("pointerdown", (e) => {
    if (!handy.matches) return;
    klickWeg = false;
    z = { y: e.clientY, t0: lage(), t: lage(), max: fenster.offsetHeight - KOPFHOEHE, zeit: e.timeStamp, bewegt: false, id: e.pointerId };
  });
  griff.addEventListener("pointermove", (e) => {
    if (!z) return;
    const d = e.clientY - z.y;
    if (!z.bewegt && Math.abs(d) < 6) return;
    if (!z.bewegt) { z.bewegt = true; fenster.style.transition = "none"; griff.setPointerCapture(z.id); }   // erst beim Ziehen festhalten, damit Links antippbar bleiben
    z.t = Math.min(Math.max(z.t0 + d, 0), fenster.offsetHeight); fenster.style.transform = `translateY(${z.t}px)`;
  });
  const ende = (e) => {
    if (!z) return;
    const d = e.clientY - z.y, v = d / Math.max(1, e.timeStamp - z.zeit);   // schnelles Wischen zählt auch bei kurzem Weg
    fenster.style.transition = ""; fenster.style.transform = "";
    if (z.bewegt) { klickWeg = true; ziel(Math.abs(v) > 0.4 ? d < 0 : z.t < z.max / 2, d); }
    z = null;
  };
  griff.addEventListener("pointerup", ende);
  griff.addEventListener("pointercancel", ende);
  griff.addEventListener("click", () => { if (klickWeg) { klickWeg = false; return; } if (handy.matches && tippen) tippen(); });
}
const L = $("liste"), FK = $("fallkarte");
wischen($("listeKopf"), L, {
  lage: () => (L.classList.contains("offen") ? 0 : L.offsetHeight - KOPFHOEHE),
  ziel: (hoch) => listeOffen(hoch),
  tippen: () => listeOffen(!L.classList.contains("offen")) });
wischen($("fkGriff"), FK, { lage: () => 0, ziel: (oben, d) => { if (d > 40) schliesseFall(); } });
wischen($("fkInhalt"), FK, { lage: () => 0, ziel: (oben, d) => { if (d > 40) schliesseFall(); } });
aktiveFilter();
