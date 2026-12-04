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
