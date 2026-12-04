// Menü am Handy: drei Striche öffnen die Navigation unter der Kopfzeile
(() => {
  const k = document.getElementById("menueKnopf"); if (!k) return;
  const auf = (an) => {
    document.body.classList.toggle("menue-offen", an);
    k.setAttribute("aria-expanded", an); k.setAttribute("aria-label", an ? "Menü schließen" : "Menü");
  };
  k.addEventListener("click", (e) => { e.stopPropagation(); auf(!document.body.classList.contains("menue-offen")); });
  document.addEventListener("click", (e) => { if (!e.target.closest("#nav")) auf(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") auf(false); });
})();

// „Sichtung melden“: erst kurz erklären, wohin es geht, dann öffnet der Knopf die Meldestelle der GEP in einem neuen Tab
(() => {
  const links = document.querySelectorAll("a.melden"); if (!links.length) return;
  const url = links[0].href;
  const d = document.createElement("dialog");
  d.className = "weiter";
  d.setAttribute("aria-labelledby", "weiterTitel");
  d.innerHTML = `<h2 id="weiterTitel">Weiter zur GEP</h2>
    <p>Die GEP e.V. (Gesellschaft zur Erforschung des UFO-Phänomens) ist ein Verein, der seit 1972 UFO-Meldungen untersucht.
    Die Fälle auf dieser Karte stammen aus ihrer Datenbank. Über ihre Meldestelle kannst du eine eigene Beobachtung melden.</p>
    <div class="weiter-knoepfe">
      <a class="weiter-los" href="${url}" target="_blank" rel="noopener">Zur Meldestelle der GEP <span aria-hidden="true">↗</span></a>
      <button type="button" class="weiter-ab">Abbrechen</button>
    </div>`;
  document.body.append(d);
  const zu = () => d.close();
  d.querySelector(".weiter-ab").addEventListener("click", zu);
  d.querySelector(".weiter-los").addEventListener("click", () => setTimeout(zu, 50));
  d.addEventListener("click", (e) => { if (e.target === d) zu(); });     // Tipp auf den abgedunkelten Rand schließt
  for (const a of links) a.addEventListener("click", (e) => {
    if (typeof d.showModal !== "function") return;                     // sehr alte Browser: direkt weiter
    e.preventDefault();
    document.body.classList.remove("menue-offen");
    d.showModal();
  });
})();
