// Komposisi soal per stimulus, per mata pelajaran. Dipakai prompt AI dan pembaca PDF/TXT.
const KOMP_TYPES = [["pg", "PG biasa"], ["pgk", "PG jamak"], ["bs", "Benar/Salah"], ["kat", "Kategori"]];
const KOMP_DESC = {
  pg: "Pilihan Ganda: opsi A sampai D, hanya satu jawaban benar.",
  pgk: "Pilihan Ganda Kompleks: opsi A sampai E, dua atau lebih jawaban benar.",
  bs: "Benar/Salah: satu pernyataan tanpa opsi, kuncinya Benar atau Salah.",
  kat: "Pilihan Ganda Kompleks Kategori: 3-4 pernyataan, tiap pernyataan dikelompokkan ke satu kategori.",
};
function kompSaved(subject) {
  const all = store.get(KOMP_KEY, null), c = all && all.items && all.items[subject];
  if (!c) return null;
  const out = {};
  KOMP_TYPES.forEach(([t]) => (out[t] = Math.min(20, Math.max(0, parseInt(c[t], 10) || 0))));
  return KOMP_TYPES.some(([t]) => out[t]) ? out : null;
}
const kompGet = (s) => kompSaved(s) || (s === "mtk" ? { pg: 1, pgk: 1, bs: 0, kat: 1 } : { pg: 3, pgk: 1, bs: 0, kat: 1 });
// Urutan jenis dalam satu stimulus, atau null bila pengguna belum mengatur.
function kompPattern(subject) {
  const c = kompSaved(subject);
  return c ? KOMP_TYPES.flatMap(([t]) => Array(c[t]).fill(t)) : null;
}
function kompSet(subject, c) {
  const all = store.get(KOMP_KEY, null), items = (all && all.items) || {};
  if (c) items[subject] = c; else delete items[subject];
  store.set(KOMP_KEY, { schemaVersion: 1, items });
}
function kompRows(c, fn) {
  const total = KOMP_TYPES.reduce((n, [t]) => n + c[t], 0);
  const btn = (t, d, sign, label) => `<button type="button" class="border rounded-lg font-bold" style="min-width:44px;min-height:44px" aria-label="${sign > 0 ? "Tambah" : "Kurangi"} ${label}" onclick="${fn}('${t}',${d})">${sign > 0 ? "+" : "−"}</button>`;
  return KOMP_TYPES.map(([t, label]) => `<div class="flex items-center justify-between gap-2 mb-2"><span>${label}</span><span class="flex items-center gap-2">${btn(t, -1, -1, label)}<b data-k="${t}" class="text-center" style="min-width:2ch">${c[t]}</b>${btn(t, 1, 1, label)}</span></div>`).join("") +
    `<p class="text-sm font-semibold" role="status">Total ${total} soal per stimulus</p>`;
}
const kompStep = (c, t, d) => {
  const n = { ...c, [t]: Math.min(20, Math.max(0, c[t] + d)) };
  return KOMP_TYPES.some(([k]) => n[k]) ? n : c;
};
let kompDraft = null, kompFor = "", kompNext = null;
function kompDialog(subject, next) {
  kompFor = subject; kompNext = next; kompDraft = kompGet(subject); kompRender();
}
function kompRender() {
  startDialog("Soal per stimulus: " + SUBJECT_NAME[kompFor],
    `<p class="text-sm mb-3">Stimulus = bacaan atau gambar yang dipakai bersama beberapa soal. Bisa diubah lagi nanti.</p>` +
    kompRows(kompDraft, "kompDialogStep") +
    `<button type="button" class="ui-btn w-full mt-3" onclick="kompConfirm()">Konfirmasi</button>`);
}
function kompDialogStep(t, d) { kompDraft = kompStep(kompDraft, t, d); kompRender(); }
function kompConfirm() { kompSet(kompFor, kompDraft); startClose(); if (kompNext) kompNext(); }
// Kotak pengatur di layar prompt AI.
function kompAiRender() {
  const s = document.getElementById("aiSubject").value, text = document.getElementById("aiPromptText");
  let box = document.getElementById("kompAi");
  if (!box) {
    box = document.createElement("div");
    box.id = "kompAi";
    box.className = "border rounded-lg p-3";
    text.before(box);
  }
  box.innerHTML = `<p class="font-medium mb-2">Jumlah soal per stimulus</p>` + kompRows(kompGet(s), "kompAiStep") +
    (kompSaved(s) ? `<button type="button" class="underline text-sm" onclick="kompSet(document.getElementById('aiSubject').value,null);refreshAiPrompt()">Pakai bawaan</button>` : "");
}
function kompAiStep(t, d) {
  const s = document.getElementById("aiSubject").value;
  kompSet(s, kompStep(kompGet(s), t, d));
  refreshAiPrompt();
}
const kompRefresh = refreshAiPrompt;
refreshAiPrompt = function () {
  kompRefresh();
  if (!SUBJ_BASE.includes(document.getElementById("aiSubject").value)) document.getElementById("aiHint").innerText = "Pilih mode stimulus yang sama dengan pilihan di Kelola Soal.";
  kompAiRender();
};
// Tambah pelajaran: nama, lalu komposisi, lalu isi soal.
subjectAdd = function () {
  startDialog("Mata pelajaran baru", '<input id="saN" maxlength="40" aria-label="Nama mata pelajaran" placeholder="mis. IPA" class="w-full border rounded-lg p-2 mb-2 text-slate-800"><p id="saE" role="alert" class="text-sm text-rose-700 mb-2"></p><button type="button" class="ui-btn w-full" onclick="subjectAddSave()">Tambah</button>');
  document.getElementById("saN").focus();
};
function subjectAddSave() {
  const n = subjectClean(document.getElementById("saN").value), before = subjectIds().length;
  if (!n) return;
  const id = subjectResolve(n);
  if (subjectIds().length === before) return (document.getElementById("saE").textContent = "Mata pelajaran itu sudah ada.");
  saveToLocalStorage();
  kompDialog(id, () => startAdd(id));
}
