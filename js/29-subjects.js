// Mata pelajaran: bawaan (indo, mtk) + buatan pengguna. Id dibuat dari nama, jadi nama sama = id sama di semua perangkat.
const SUBJ_KEY = "belajar_subjects_v1";
const KOMP_KEY = "belajar_komposisi_v1";
const SUBJ_BASE = ["indo", "mtk"];
const subjectClean = (n) => String(n || "").replace(/[<>&"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
function subjectIdFor(name) {
  let h = 5381;
  for (const c of name.toLowerCase()) h = (h * 33 + c.codePointAt(0)) >>> 0;
  return "m_" + h.toString(36);
}
function subjectCustom() {
  const v = store.get(SUBJ_KEY, null);
  return (v && Array.isArray(v.items) ? v.items : []).filter((x) => x && /^m_[a-z0-9]+$/.test(x.id) && subjectClean(x.name)).map((x) => ({ id: x.id, name: subjectClean(x.name) }));
}
const subjectIds = () => SUBJ_BASE.concat(subjectCustom().map((s) => s.id));
function subjectsApply() {
  const list = subjectCustom();
  list.forEach((s) => { SUBJECT_NAME[s.id] = s.name; if (!questionsData[s.id]) questionsData[s.id] = []; });
  new Set([...document.querySelectorAll('option[value="mtk"]')].map((o) => o.parentElement)).forEach((sel) => {
    sel.querySelectorAll('option[value^="m_"]').forEach((o) => o.remove());
    list.forEach((s) => sel.add(new Option(s.name, s.id)));
  });
}
function subjectSave(items) { store.set(SUBJ_KEY, { schemaVersion: 1, items }); subjectsApply(); }
// Dari id atau nama (file impor, sinkron): pakai yang ada, buat bila belum ada.
function subjectResolve(key, name) {
  const k = String(key || "").trim();
  if (subjectIds().includes(k)) return k;
  let n = subjectClean(name || (/^m_[a-z0-9]+$/.test(k) ? "Pelajaran" : k));
  if (!n || /^(indo|indonesia|bahasa indonesia)$/i.test(n)) return "indo";
  if (/^(mtk|mat|matematika|math)$/i.test(n)) return "mtk";
  const id = /^m_[a-z0-9]+$/.test(k) ? k : subjectIdFor(n);
  if (!subjectIds().includes(id)) subjectSave(subjectCustom().concat({ id, name: n }));
  return id;
}
function subjectAdd() {
  const n = subjectClean(prompt("Nama mata pelajaran baru (mis. IPA, Bahasa Inggris):"));
  if (!n) return;
  const before = subjectIds().length;
  subjectResolve(n);
  if (subjectIds().length === before) return showToast("Mata pelajaran itu sudah ada.", true);
  saveToLocalStorage();
  startAdd(subjectIdFor(n));
}
async function subjectRemove(id) {
  if (getUnits(id).length) return showToast("Hapus dulu semua paket soalnya.", true);
  if (!(await askConfirm("Hapus mata pelajaran “" + SUBJECT_NAME[id] + "”?", "Hapus", true))) return;
  delete questionsData[id];
  subjectSave(subjectCustom().filter((s) => s.id !== id));
  saveToLocalStorage();
}
function subjectCards() {
  const box = document.getElementById("customSubjects");
  if (!box) return;
  box.innerHTML = subjectCustom().map((s, i) => {
    const units = getUnits(s.id), q = units.reduce((a, u) => a + u.questions.length, 0);
    return `<div class="dash-subj ui-card ui-card--interactive subj-card subj--${i % 2 ? "b" : "a"}" role="button" tabindex="0" onclick="openSubject('${s.id}')" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();this.click()}">
      <span class="subj-ico" aria-hidden="true"><b>${s.name[0].toUpperCase()}</b></span>
      <div class="subj-body"><div class="flex items-start justify-between"><h3 class="subj-name">${s.name}</h3><button type="button" class="subj-menu" aria-label="Menu ${s.name}" onclick="event.stopPropagation();subjectMenu('${s.id}')">⋮</button></div>
      <span class="ui-card__meta">${units.length} paket · ${q} soal</span></div></div>`;
  }).join("");
}
