// Bantuan pengguna baru: dialog isi soal, dan form tulis soal sendiri.
let startSubject = "indo"; // pelajaran tujuan bila file impor tidak menyebut mapel
function startClose() { const m = document.getElementById("startModal"); if (m) m.remove(); }
function startDialog(title, body) {
  const html = `<div class="flex items-center justify-between gap-2 mb-3"><h3 class="font-bold text-lg">${esc(title)}</h3><button type="button" aria-label="Tutup" onclick="startClose()">✕</button></div>${body}`;
  const old = document.querySelector("#startModal > [role=dialog]");
  if (old) { old.setAttribute("aria-label", title); old.innerHTML = html; return; }
  const m = document.createElement("div");
  m.id = "startModal";
  m.className = "fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4";
  m.style.zIndex = 60;
  m.innerHTML = `<div class="ui-card w-full max-w-md" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="max-height:90vh;overflow:auto">
    ${html}</div>`;
  document.body.appendChild(m);
}
function startAdd(subject) {
  startSubject = subject;
  const btn = (fn, t, d) => `<button type="button" class="block w-full text-left border rounded-xl p-3 mb-2" onclick="${fn}"><b class="block">${t}</b><span class="text-sm">${d}</span></button>`;
  startDialog("Isi soal " + SUBJECT_NAME[subject],
    btn("startWrite()", "Tulis sendiri", "Paling mudah. Ketik satu soal dan jawabannya.") +
    btn("startClose();document.getElementById('pkgImportFile').click()", "Punya file soal", "CSV atau JSON. Contoh CSV ada di Kelola Soal.") +
    btn("kompDialog(startSubject,()=>startAdd(startSubject))", "Atur soal per stimulus", KOMP_TYPES.filter(([t]) => kompGet(subject)[t]).map(([t, l]) => kompGet(subject)[t] + " " + l).join(", ")) +
    btn("startPdf()", "Masukkan PDF soal", "Untuk file stimulus dan soal hasil AI.") +
    btn("startAi()", "Minta dibuatkan AI", "Salin perintah, tempel ke AI, lalu masukkan hasilnya."));
}
// Buka Kelola Soal dengan pelajaran tujuan terpilih (openManage mengosongkan startSubject).
function startToManage() {
  const s = startSubject;
  openManage();
  startSubject = s;
  const t = document.getElementById("targetSubject");
  t.value = s; t.dispatchEvent(new Event("change"));
}
function startPdf() { startToManage(); }
function startAi() { startToManage(); currentSubject = startSubject; openAi(); }
function startWrite(saved) {
  const f = "w-full border rounded-lg p-2 text-slate-800";
  startDialog("Soal baru: " + SUBJECT_NAME[startSubject],
    (saved ? `<p class="text-sm font-semibold mb-2" role="status">Tersimpan. Ada ${saved} soal di “Soal Saya”.</p>` : "") +
    `<label class="block text-sm mb-2">Pertanyaan<textarea id="swQ" rows="3" class="${f}"></textarea></label>
    <p class="text-sm mb-1">Isi pilihan, lalu tandai jawaban yang benar.</p>` +
    ["A", "B", "C", "D"].map((h, i) => `<div class="flex items-center gap-2 mb-2"><label class="flex items-center gap-1" style="min-height:44px"><input type="radio" name="swK" value="${i}">${h}</label><input id="swO${i}" class="${f}" aria-label="Pilihan ${h}" placeholder="Pilihan ${h}${i > 1 ? " (boleh kosong)" : ""}"></div>`).join("") +
    `<p id="swErr" class="text-sm text-rose-700 mb-2" role="alert"></p>
    <button type="button" class="ui-btn w-full mb-2" onclick="startSave()">Simpan &amp; tambah lagi</button>
    <button type="button" class="w-full" onclick="startClose()">Selesai</button>`);
  document.getElementById("swQ").focus();
}
function startSave() {
  const val = (id) => document.getElementById(id).value.trim();
  const q = val("swQ"), all = [0, 1, 2, 3].map((i) => val("swO" + i)), key = document.querySelector('[name="swK"]:checked');
  const filled = all.map((t, i) => ({ t, i })).filter((o) => o.t);
  const bad = !q ? "Pertanyaan masih kosong." : filled.length < 2 ? "Isi minimal 2 pilihan." : !key || !all[+key.value] ? "Tandai satu jawaban yang benar." : "";
  if (bad) return (document.getElementById("swErr").textContent = bad);
  const unit = getUnits(startSubject).find((u) => u.name === "Soal Saya"), stamp = Date.now();
  const pid = unit ? unit.key : "pkg_" + stamp;
  questionsData[startSubject].push(importQuestion({ type: "pg", question: q, options: filled.map((o) => o.t), answer: filled.findIndex((o) => o.i === +key.value) }, 0, pid, "Soal Saya", stamp));
  saveToLocalStorage();
  startWrite(getUnits(startSubject).find((u) => u.key === pid).questions.length);
}
const startOpenSubject = openSubject;
openSubject = function (s) { return getUnits(s).length ? startOpenSubject.apply(this, arguments) : startAdd(s); };
const startOpenManage = openManage;
openManage = function (...a) { startClose(); startSubject = "indo"; return startOpenManage.apply(this, a); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") startClose(); });
// Menu ⋮ di kartu pelajaran.
function subjectMenu(id) {
  const n = getUnits(id).reduce((a, u) => a + u.questions.length, 0), btn = (fn, t) => `<button type="button" class="block w-full text-left border rounded-xl p-3 mb-2 text-rose-700 font-semibold" onclick="${fn}">${t}</button>`;
  startDialog(SUBJECT_NAME[id],
    `<button type="button" class="block w-full text-left border rounded-xl p-3 mb-2 font-semibold" onclick="startAdd('${id}')">Tambah soal</button>` +
    (n ? btn(`subjectClear('${id}')`, `Hapus semua soal (${n})`) : "") +
    (SUBJ_BASE.includes(id) ? "" : btn(`subjectDrop('${id}')`, "Hapus pelajaran")));
}
async function subjectWipe(id) {
  const keys = getUnits(id).map((u) => u.key);
  questionsData[id] = [];
  keys.forEach((k) => delete packageImages[k]);
  saveImages();
  for (const k of keys) await dropStimFiles(k);
  saveToLocalStorage();
}
async function subjectClear(id) {
  startClose();
  const n = getUnits(id).reduce((a, u) => a + u.questions.length, 0);
  if (await askConfirm("Hapus semua soal “" + SUBJECT_NAME[id] + "” (" + n + " soal)? Tindakan ini tidak bisa dibatalkan.", "Hapus", true)) await subjectWipe(id);
}
async function subjectDrop(id) {
  startClose();
  if (!getUnits(id).length) return subjectRemove(id);
  const n = getUnits(id).reduce((a, u) => a + u.questions.length, 0);
  if (!(await askConfirm("Hapus pelajaran “" + SUBJECT_NAME[id] + "” beserta " + n + " soalnya? Tindakan ini tidak bisa dibatalkan.", "Hapus", true))) return;
  await subjectWipe(id);
  delete questionsData[id];
  subjectSave(subjectCustom().filter((s) => s.id !== id));
  saveToLocalStorage();
}
// Satu tombol ⋮ di layar soal: Bantuan dan Pengaturan.
function examMenu() {
  const btn = (fn, t) => `<button type="button" class="block w-full text-left border rounded-xl p-3 mb-2" onclick="startClose();${fn}">${t}</button>`;
  startDialog("Menu", btn("BELAJAR.help.open()", "Bantuan") + btn("openSettings()", "Pengaturan"));
}
// Ketuk di luar panel Filter untuk menutupnya.
document.addEventListener("click", (e) => { const f = document.getElementById("statFilter"); if (f && !f.contains(e.target)) f.open = false; });
// Jalan pintas untuk pengguna baru.
function quickStart() {
  const unit = getUnits(currentSubject)[0];
  if (!selectedPackageKey && unit) pickPackage(unit.key);
  setMode("belajar"); setDuration("0"); startQuiz();
}
(() => {
  const mode = document.getElementById("modeBox");
  if (mode) mode.insertAdjacentHTML("beforebegin", '<button type="button" id="quickBtn" class="ui-btn w-full" onclick="quickStart()">Langsung mulai</button><p class="text-xs text-center text-slate-500">Mode belajar, tanpa batas waktu. Atau atur sendiri di bawah.</p>');
  const box = document.getElementById("customSubjects");
  const label = box && [...box.parentElement.querySelectorAll(":scope > h3")].find((h) => h.textContent.trim().toLowerCase() === "mata pelajaran");
  if (label) label.textContent = "Pilih pelajaran untuk mulai";
})();
