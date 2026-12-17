// Tampilan ringkas: hal yang jarang dipakai dilipat di bawah "Lainnya". Elemen hanya dipindah, id dan fungsinya tetap.
function ringkas(label, ids, cls) {
  const els = ids.map((s) => document.querySelector(s)).filter(Boolean);
  if (!els.length) return null;
  const d = document.createElement("details"), s = document.createElement("summary");
  d.className = "ringkas " + (cls || "");
  s.textContent = label;
  d.append(s);
  els[0].before(d);
  d.append(...els);
  return d;
}
(() => {
  const home = ringkas("Statistik & latihan tambahan", ["#homeStats", "#homeMotiv", "#homeRemedial", "#homeReview", "#homeRecent"], "dash-full");
  if (home) {
    home.parentElement.append(home);
    const title = [...home.parentElement.querySelectorAll(":scope > h3")].find((h) => h.textContent.trim() === "Belajar cerdas");
    if (title) title.remove();
  }
  const rows = ["#qfsSeg", "#focusChk", "#motivChk", "#goalSeg"].map((s) => { const e = document.querySelector(s); return e && e.closest(".set-row, .px-4"); }).filter(Boolean);
  if (rows.length) {
    rows.forEach((r, i) => (r.dataset.ringkas = i));
    ringkas("Pengaturan lanjutan", rows.map((r, i) => `[data-ringkas="${i}"]`));
  }
  ringkas("Lainnya", ["#markBtn", "#noteBtn"], "ringkas--soal");
})();
