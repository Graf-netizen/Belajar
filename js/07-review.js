      // ===== 5b. Ulangan terjadwal (pengulangan berjarak) =====
      // Soal yang salah/kosong masuk antrean dan muncul lagi sesuai jadwal SRS_DAYS (1, 3, lalu 7 hari).
      // Benar saat jatuh tempo -> lanjut ke jarak berikutnya. Benar di jarak terakhir -> keluar dari antrean.
      // Salah lagi kapan pun -> kembali ke awal (besok). Mau ubah jadwal? Cukup ubah SRS_DAYS.
      const SRS_DAYS = [1, 3, 7];
      const SRS_MAX = 20; // paling banyak soal per sesi ulangan
      const DAY_MS = 86400000;
      let srs = {}; // { "indo:id": { s: pelajaran, id, pk: paket, fp: sidik teks soal, box: tahap, due: hari jatuh tempo } }
      const dayStart = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
      const srsAddDays = (n) => dayStart(dayStart() + n * DAY_MS + DAY_MS / 2);
      const srsFingerprint = (q) => String(q.question || "").slice(0, 120);
      function loadSrs() {
        const v = store.get(KEYS.review, {});
        srs = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      }
      const saveSrs = () => store.set(KEYS.review, srs);
      // Mencari soal untuk satu entri antrean. Soal contoh berganti id tiap dibuka, jadi dicocokkan juga lewat teksnya.
      function srsFind(it) {
        const list = questionsData[it.s] || [];
        return list.find((q) => q.id === it.id) || list.find((q) => (q.packageId || "") === it.pk && srsFingerprint(q) === it.fp) || null;
      }
      // Daftar { it, q } untuk satu pelajaran. Entri yang soalnya sudah dihapus dilewati.
      function srsItems(subject) {
        const byQ = new Map();
        Object.values(srs).forEach((it) => {
          if (!it || typeof it !== "object" || it.s !== subject) return;
          const q = srsFind(it);
          if (q && (!byQ.has(q) || it.due < byQ.get(q).it.due)) byQ.set(q, { it, q });
        });
        return [...byQ.values()];
      }
      // Dipanggil sekali per soal saat ujian selesai. status: "Benar" | "Salah" | "Kosong".
      // Mengembalikan true bila soal baru dijadwalkan (atau dijadwalkan ulang dari awal).
      function srsRecord(q, status) {
        if (!q || !q.id) return false;
        const today = dayStart(), pk = q.packageId || "", fp = srsFingerprint(q);
        const key = Object.keys(srs).find((k) => {
          const it = srs[k];
          return it && it.s === currentSubject && (it.id === q.id || (it.pk === pk && it.fp === fp));
        });
        const it = key ? srs[key] : null;
        if (status === "Benar") {
          if (!it || it.due > today) return false; // bukan soal terjadwal, atau belum waktunya: biarkan
          if (it.box + 1 >= SRS_DAYS.length) { delete srs[key]; return false; } // lulus tahap terakhir
          it.box++;
          it.due = srsAddDays(SRS_DAYS[it.box]);
          it.id = q.id;
          return false;
        }
        if (key) delete srs[key];
        srs[currentSubject + ":" + q.id] = { s: currentSubject, id: q.id, pk, fp, box: 0, due: srsAddDays(SRS_DAYS[0]) };
        return true;
      }
      function startReview(subject) {
        const today = dayStart();
        const items = srsItems(subject).filter((x) => x.it.due <= today).sort((a, b) => a.it.due - b.it.due).slice(0, SRS_MAX);
        if (!items.length) { showToast("Belum ada soal yang jatuh tempo.", true); return; }
        const chosen = new Set(items.map((x) => x.q));
        currentSubject = subject;
        currentQuestions = questionsData[subject].filter((q) => chosen.has(q)); // urutan data dipertahankan agar stimulus tetap berkelompok
        isRetry = true;
        setupExam(0);
        enterExamUI();
        showToast("Ulangan terjadwal · " + currentQuestions.length + " soal, tanpa batas waktu");
      }
      // Kartu di beranda: jumlah soal jatuh tempo + tombol per pelajaran.
      function renderHomeReview() {
        const box = $("homeReview");
        if (!box) return;
        const today = dayStart(), card = "bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm";
        const rows = Object.keys(SUBJECT_NAME).map((sj) => {
          const items = srsItems(sj);
          return { sj, items, due: items.filter((x) => x.it.due <= today).length };
        });
        const total = rows.reduce((a, r) => a + r.items.length, 0), due = rows.reduce((a, r) => a + r.due, 0);
        if (!total) {
          box.innerHTML = `<div class="${card}"><div class="text-sm font-semibold">Ulangan Terjadwal</div><div class="text-[11px] text-slate-400 mt-0.5">Soal yang salah atau kosong akan muncul lagi 1, 3, dan 7 hari kemudian supaya lebih melekat. Belum ada soal dalam antrean.</div></div>`;
          return;
        }
        if (!due) {
          const next = Math.min(...rows.flatMap((r) => r.items.map((x) => x.it.due)));
          const n = rows.reduce((a, r) => a + r.items.filter((x) => x.it.due === next).length, 0);
          const when = new Date(next).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
          box.innerHTML = `<div class="${card}"><div class="text-sm font-semibold">Ulangan Terjadwal</div><div class="text-[11px] text-slate-400 mt-0.5">Tidak ada soal jatuh tempo hari ini. Berikutnya ${esc(when)} (${n} soal). Total antrean: ${total} soal.</div></div>`;
          return;
        }
        const btns = rows.filter((r) => r.due).map((r) =>
          `<button type="button" onclick="startReview('${r.sj}')" class="px-3 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700">${esc(SUBJECT_NAME[r.sj])} · ${Math.min(r.due, SRS_MAX)} soal</button>`).join("");
        box.innerHTML = `<div class="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3"><div class="text-sm font-semibold text-indigo-900">Ulangan Terjadwal</div><div class="text-[11px] text-indigo-700 mt-0.5 mb-2">${due} soal jatuh tempo hari ini. Mengulang tepat waktu membuat ingatan lebih awet.</div><div class="flex flex-wrap gap-2">${btns}</div></div>`;
      }

      // ===== Ulangi soal salah / kosong =====
      function retryWrong() {
        if (!lastResult || !lastResult.qs.length) return;
        currentSubject = lastResult.subject;
        currentQuestions = lastResult.qs.slice();
        const mins = lastResult.minutes > 0 ? Math.max(1, Math.ceil((lastResult.minutes * currentQuestions.length) / lastResult.total)) : 0;
        isRetry = true;
        examMode = lastResult.mode === "ujian" ? "ujian" : "belajar";
        setupExam(mins);
        lockExamEnv();
        enterExamUI();
        showToast("Mengulang " + currentQuestions.length + " soal yang salah/kosong" + (mins ? " · " + mins + " menit" : ""));
      }
      function setReviewFilter(f) {
        const list = $("reviewList");
        let shown = 0;
        [...list.children].forEach((el) => {
          const ok = f === "all" || (f === "ragu" ? el.dataset.r === "1" : el.dataset.st === f);
          el.classList.toggle("hidden", !ok);
          if (ok) shown++;
        });
        $("reviewEmpty").classList.toggle("hidden", shown > 0);
        document.querySelectorAll("#reviewFilter button").forEach((b) => {
          const on = b.dataset.f === f;
          b.className = "px-3 py-1.5 rounded-full font-medium " + (on ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
        });
      }
      function toggleTimer() {
        if (totalSeconds <= 0) return; // mode santai: tidak ada waktu
        timerHidden = !timerHidden;
        try { localStorage.setItem(KEYS.timerHidden, timerHidden ? "1" : "0"); } catch (e) {}
        showTime();
      }
      function showTime() {
        const m = Math.floor(timeLeft / 60), s = timeLeft % 60, el = $("timerDisplay");
        el.innerText = timerHidden && timeLeft > 60 ? "Waktu" : `${m}:${s < 10 ? "0" : ""}${s}`;
        el.className = TIMER_BASE + (timeLeft <= 60 ? "bg-rose-100 text-rose-700" : timeLeft <= 300 ? "bg-amber-100 text-amber-800" : "bg-slate-100");
      }
      function toggleCustomDuration() {
        $("customDurationBox").classList.toggle("hidden", $("durationSelect").value !== "custom");
        paintDuration();
      }
      function showToast(msg, danger) {
        const t = $("toast");
        t.innerText = msg;
        t.className =
          "ui-toast " + (danger ? "ui-toast--danger" : "");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(hideToast, Math.max(6000, msg.length * 70));
        try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(200); } catch (e) {}
      }
      function hideToast() {
        clearTimeout(toastTimer);
        $("toast").classList.add("hidden");
      }
      function checkReminders() {
        // >>> BISA DIGANTI: menit sisa waktu saat pengingat muncul
        [15, 5, 1].forEach((min) => {
          if (min * 60 < totalSeconds && timeLeft <= min * 60 && timeLeft > 0 && !shownReminders.has(min)) {
            shownReminders.add(min);
            showToast(`Sisa waktu ${min} menit!`, min === 1);
          }
        });
      }
      function startTimer() {
        timerInterval = setInterval(() => {
          timeLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
          showTime();
          checkReminders();
          if (timeLeft <= 0) {
            clearInterval(timerInterval);
            hideToast();
            finishQuiz();
            setTimeout(() => showToast("Waktu habis! Ujian diselesaikan otomatis.", true), 80);
          }
        }, 500);
      }

      let lastShownIdx = -1;
      // Teks (stimulus) dan soal tampil bersamaan; di layar sempit ditumpuk, stimulus di atas.
      function paintQTabs(hasStim) {
        $("qGrid").dataset.nostim = hasStim ? "" : "1";
      }
      // ----- Memilih / mencoret pilihan jawaban -----
      let struck = {}; // pilihan yang dicoret: { "nomorSoal:nomorPilihan": true }
      let strikeSuppressUntil = 0;
      function chooseOption(idx) {
        const q = currentQuestions[currentIndex], type = q.type || "pg";
        if (type === "kat" || type === "short" || idx < 0 || idx >= q.options.length) return;
        delete struck[currentIndex + ":" + idx];
        if (type === "pgk") {
          const a = new Set(userAnswers[currentIndex] || []);
          a.has(idx) ? a.delete(idx) : a.add(idx);
          userAnswers[currentIndex] = [...a].sort((x, y) => x - y);
        } else { userAnswers[currentIndex] = idx; if (instantFb && examMode === "belajar") checkOpen[currentIndex] = 1; } // pembahasan langsung (pilihan tunggal)
        renderQuestion();
      }
      function toggleStrike(idx) {
        const q = currentQuestions[currentIndex], cur = userAnswers[currentIndex];
        if ((q.type === "pgk" ? (cur || []).includes(idx) : cur === idx)) return; // pilihan terpilih tidak dicoret
        const k = currentIndex + ":" + idx;
        if (struck[k]) delete struck[k]; else struck[k] = true;
        try { localStorage.setItem("tka_strike_hint", "1"); } catch (e) {}
        renderQuestion();
      }
      // Ketuk = pilih. Tekan lama (sentuh) atau klik kanan = coret.
      function bindOption(btn, idx) {
        let timer = null;
        const strike = () => {
          if (Date.now() < strikeSuppressUntil) return; // sudah ditangani (mencegah dobel)
          strikeSuppressUntil = Date.now() + 700;
          toggleStrike(idx);
        };
        const stop = () => { clearTimeout(timer); timer = null; };
        btn.addEventListener("pointerdown", (e) => { if (e.button > 0) return; timer = setTimeout(strike, 500); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
        btn.addEventListener("contextmenu", (e) => { e.preventDefault(); stop(); strike(); });
        btn.addEventListener("click", () => { if (Date.now() < strikeSuppressUntil) return; chooseOption(idx); });
      }
      // Pintasan papan ketik: panah kiri/kanan pindah soal, A–E memilih jawaban, R menandai ragu.
      document.addEventListener("keydown", (e) => {
        if (!examLive || finished || e.ctrlKey || e.metaKey || e.altKey) return;
        if ($("quizView").classList.contains("hidden")) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) return;
        if ([...MODAL_IDS, "qNavModal", "confirmModal", "blankModal"].some((id) => { const el = $(id); return el && !el.classList.contains("hidden"); })) return;
        const k = e.key.toLowerCase();
        if (k === "arrowright") nextQuestion();
        else if (k === "arrowleft") prevQuestion();
        else if (k === "r") toggleRagu();
        else if (/^[a-e]$/.test(k)) chooseOption(k.charCodeAt(0) - 97);
        else return;
        e.preventDefault();
      });
      // Isian singkat: ketikan disimpan langsung (tanpa menggambar ulang agar kursor tidak hilang). Enter = periksa (bila pembahasan langsung aktif).
      function renderShortInput(q, cur) {
        BELAJAR.qtypes.T.short.render($("optionsContainer"), q, cur, {
          onChange(v) {
            if (v.trim()) userAnswers[currentIndex] = v; else delete userAnswers[currentIndex];
            renderNavPanel();
            saveSession();
          },
          onSubmit() {
            if (instantFb && examMode === "belajar" && answered(userAnswers[currentIndex])) { checkOpen[currentIndex] = 1; paintCheck(); typeset($("checkBox")); }
          },
        });
      }
      function renderQuestion() {
        const q = currentQuestions[currentIndex], type = q.type || "pg", multi = type === "pgk";
        const revisit = pos >= currentQuestions.length;
        $("questionNumberIndicator").innerText =
          `Soal ${currentIndex + 1} dari ${currentQuestions.length}` + (revisit ? " · Tinjau Ragu-Ragu" : "");
        document.body.classList.toggle("revisit-mode", revisit && !finished);
        const hasStim = !!(q.stimPage || q.stimulus || (packageImages[q.packageId] || []).length);
        if (lastShownIdx !== currentIndex) {
          const g = $("qGrid");
          g.classList.remove("q-in");
          void g.offsetWidth;
          g.classList.add("q-in");
          lastShownIdx = currentIndex;
        }
        paintQTabs(hasStim);
        if (q.stimPage) showStimFile(q);
        else {
          hideStimFile();
          $("stimulusContainer").dataset.has = hasStim ? "1" : "";
          $("stimulusContainer").innerHTML =
            q.stimulus || (packageImages[q.packageId] || []).length
              ? stimHtml(q)
              : '<i class="text-slate-400">Tidak ada stimulus khusus untuk nomor ini.</i>';
        }
        $("questionText").innerHTML =
          `<div class="text-[11px] font-semibold text-indigo-600 mb-2">${esc(TYPE_LABEL[type])}</div>` + esc(q.question);
        const container = $("optionsContainer"), cur = userAnswers[currentIndex];
        container.innerHTML = "";
        if (!q.options.length && type !== "short")
          container.innerHTML = '<p class="text-xs text-rose-500 italic">Opsi jawaban tidak terbaca pada soal ini.</p>';
        if (type === "short") renderShortInput(q, cur);
        else if (type === "kat") {
          const cats = q.cats || ["Benar", "Salah"], n = q.options.length;
          q.options.forEach((opt, idx) => {
            const row = document.createElement("div");
            row.className = "border border-slate-200 rounded-lg p-3 text-[15px] space-y-2";
            row.innerHTML = `<div class="leading-relaxed">${esc(opt)}</div>`;
            const wrap = document.createElement("div");
            wrap.className = "flex flex-wrap gap-2";
            cats.forEach((c, ci) => {
              const sel = cur && cur[idx] === ci, b = document.createElement("button");
              b.className = `px-3 py-2 border rounded-lg text-sm transition flex items-center gap-2 ${sel ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold" : "border-slate-200 hover:bg-slate-50"}`;
              b.innerHTML = `<span class="text-indigo-600">${sel ? "●" : "○"}</span><span>${esc(c)}</span>`;
              b.onclick = () => {
                const a = (userAnswers[currentIndex] || new Array(n).fill(null)).slice();
                a[idx] = ci;
                userAnswers[currentIndex] = a;
                renderQuestion();
              };
              wrap.appendChild(b);
            });
            row.appendChild(wrap);
            container.appendChild(row);
          });
        } else
          q.options.forEach((opt, idx) => {
            const sel = multi ? (cur || []).includes(idx) : cur === idx;
            const mark = multi ? (sel ? "■" : "□") : sel ? "●" : "○";
            const btn = document.createElement("button");
            btn.className = `w-full text-left p-3 border rounded-lg text-[15px] transition flex items-center gap-3 ${sel ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold" : "border-slate-200 hover:bg-slate-50"}`;
            if (struck[currentIndex + ":" + idx] && !sel) btn.classList.add("opt-cut");
            bindOption(btn, idx);
            btn.innerHTML = `<span class="text-base text-indigo-600">${mark}</span><span class="opt-txt">${esc(opt)}</span>`;
            container.appendChild(btn);
          });
        let hintSeen = true;
        try { hintSeen = localStorage.getItem("tka_strike_hint") === "1"; } catch (e) {}
        const r = !!raguState[currentIndex];
        $("raguTag").classList.toggle("hidden", !r);
        document.querySelector("#raguBtn span").innerText = r ? "Batal Ragu" : "Tandai Ragu";
        const last = pos >= seq.length - 1;
        $("nextBtn").classList.toggle("hidden", last);
        $("finishBtn").classList.toggle("hidden", !last);
        $("prevBtn").classList.toggle("opacity-40", pos <= 0);
        paintClue();
        paintCheck();
        BELAJAR.marks.paint();
        renderNavPanel();
        saveSession();
        typeset($("quizView"));
      }
      function jumpToQuestion(idx) {
        currentIndex = parseInt(idx);
        pos = seq.indexOf(currentIndex);
        renderQuestion();
      }
      function toggleRagu() {
        const i = currentIndex;
        raguState[i] = !raguState[i];
        if (raguState[i]) { if (seq.lastIndexOf(i) <= pos) seq.push(i); }
        else seq = seq.filter((q, idx) => q !== i || idx <= pos);
        renderQuestion();
      }
      function prevQuestion() {
        if (pos > 0) { pos--; currentIndex = seq[pos]; renderQuestion(); }
      }
      function nextQuestion() {
        if (pos < seq.length - 1) { pos++; currentIndex = seq[pos]; renderQuestion(); }
      }
      function askBlank(blankIdx) {
        return new Promise((resolve) => {
          const m = $("blankModal"), chips = $("blankChips");
          $("blankTitle").innerText = `Masih ada ${blankIdx.length} soal yang kosong`;
          chips.innerHTML = "";
          const done = (v) => {
            m.classList.add("hidden");
            $("blankWork").onclick = null;
            $("blankFinish").onclick = null;
            resolve(v);
          };
          blankIdx.forEach((i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs font-semibold hover:bg-rose-200";
            b.innerText = i + 1;
            b.onclick = () => done(i);
            chips.appendChild(b);
          });
          $("blankWork").onclick = () => done(blankIdx[0]);
          $("blankFinish").onclick = () => done(null);
          m.classList.remove("hidden");
        });
      }
      async function finishQuizConfirm() {
        const blankIdx = [];
        currentQuestions.forEach((q, i) => { if (!answered(userAnswers[i])) blankIdx.push(i); });
        if (blankIdx.length) {
          const pick = await askBlank(blankIdx);
          if (pick === null) finishQuiz();       // pilih: tetap selesaikan
          else jumpToQuestion(pick);             // pilih: kerjakan soal kosong
          return;
        }
        const raguN = Object.values(raguState).filter(Boolean).length;
        const msg = raguN
          ? "Masih ada " + raguN + " soal yang ditandai ragu-ragu. Yakin ingin menyelesaikan ujian?"
          : "Yakin ingin menyelesaikan latihan ujian?";
        if (await askConfirm(msg, "Selesai")) finishQuiz();
      }

      // Rincian hasil: waktu, nilai per jenis soal dan per paket.
      function renderBreakdown(byType, byPkg, seconds, pts, total) {
        const el = $("resultBreakdown");
        if (!el) return;
        const fmtT = (s) => (s >= 3600 ? Math.floor(s / 3600) + " jam " : "") + (s >= 60 ? Math.floor((s % 3600) / 60) + " menit " : "") + (s % 60) + " dtk";
        const row = (label, b) => {
          const pct = b.n ? Math.round((b.p / b.n) * 100) : 0;
          return `<div class="rb-row"><div class="rb-top"><span class="rb-name">${esc(label)}</span><span class="rb-val">${b.c}/${b.n} benar · ${pct}%</span></div><div class="rb-bar" aria-hidden="true"><span style="width:${pct}%"></span></div></div>`;
        };
        const types = BELAJAR.qtypes.ORDER.filter((t) => byType[t]).map((t) => row(TYPE_SHORT[t], byType[t])).join("");
        const pkgs = byPkg.size > 1 ? [...byPkg].map(([n, b]) => row(n, b)).join("") : "";
        const ptsTxt = partialCredit ? ` · poin ${Math.round(pts * 100) / 100} dari ${total}` : "";
        el.innerHTML = `<div class="rb-meta">Waktu: <b>${fmtT(seconds)}</b>${ptsTxt}${partialCredit ? " · nilai sebagian aktif" : ""}</div>` +
          (types ? `<div class="rb-h">Per jenis soal</div>${types}` : "") + (pkgs ? `<div class="rb-h">Per paket</div>${pkgs}` : "");
      }
      function finishQuiz() {
        const initialMinutes = totalSeconds / 60;
        clearInterval(timerInterval);
        if (finished) return;
        finished = true;
        examLive = false;
        keepAwake(false);
        unlockExamEnv();
        pausedAt = 0;
        try { localStorage.setItem("tka_strike_hint", "1"); } catch (e) {}
        clearSession();
        hideToast();
        let correct = 0, wrong = 0, blank = 0, ragu = 0, pts = 0, exits = 0;
        const byType = {}, byPkg = new Map();
        const review = $("reviewList");
        review.innerHTML = "";
        const detail = [], missed = [];
        currentQuestions.forEach((q, idx) => {
          const ua = userAnswers[idx];
          let status;
          if (!answered(ua)) { blank++; status = "Kosong"; }
          else if (isCorrect(q, ua)) { correct++; status = "Benar"; }
          else { wrong++; status = "Salah"; }
          if (BELAJAR.stats.record(q, status) === "exit") exits++; // statistik per soal + pengulangan berjarak + Remedial
          const pt = BELAJAR.qtypes.grade(q, ua, partialCredit);
          pts += status === "Benar" ? 1 : partialCredit ? pt : 0;
          const tk = q.type || "pg", bt = byType[tk] || (byType[tk] = { n: 0, c: 0, p: 0 });
          bt.n++; if (status === "Benar") bt.c++; bt.p += status === "Benar" ? 1 : partialCredit ? pt : 0;
          const pk = q.packageName || "Soal Demo", bp = byPkg.get(pk) || { n: 0, c: 0, p: 0 };
          bp.n++; if (status === "Benar") bp.c++; bp.p += status === "Benar" ? 1 : partialCredit ? pt : 0; byPkg.set(pk, bp);
          const partTxt = partialCredit && status === "Salah" && pt > 0 ? ` (nilai sebagian ${Math.round(pt * 100)}%)` : "";
          if (raguState[idx]) ragu++;
          if (status !== "Benar") missed.push(q);
          detail.push({
              n: idx + 1,
              s: status,
              t: TYPE_SHORT[q.type || "pg"],
              q: String(q.question || "").slice(0, 240),
              a: answered(ua) ? fmtAns(q, ua) : "",
              k: hasKey(q) ? fmtAns(q, q.answer) : "",
              pt: partialCredit && status === "Salah" ? Math.round(pt * 100) / 100 : undefined,
              mr: q.materialRef || undefined,
              id: q.id,
              p: q.packageId || "",
            });
          const color = status === "Benar" ? "text-emerald-600" : status === "Salah" ? "text-rose-600" : "text-slate-500";
          const div = document.createElement("div");
          div.className = "bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-1";
          div.dataset.st = status;
          div.dataset.r = raguState[idx] ? "1" : "0";
          div.innerHTML = `<div class="text-[10px] uppercase tracking-wide text-slate-400">${esc(TYPE_SHORT[q.type || "pg"])}</div>
      <div class="font-semibold">${idx + 1}. ${esc(q.question)} <span class="${color}">[${status}]${partTxt}</span>${raguState[idx] ? ' <span class="text-amber-600">· Ragu</span>' : ""}${clueUsed[idx] ? ' <span class="text-indigo-600">· Pakai clue</span>' : ""}</div>
      <div>Jawabanmu: ${answered(ua) ? esc(fmtAns(q, ua)) : "-"}</div>
      <div>Kunci: ${hasKey(q) ? esc(fmtAns(q, q.answer)) : "<i>belum diisi</i>"}</div>
      ${q.discussion ? `<div class="text-slate-600"><b>Pembahasan:</b> ${esc(q.discussion)}</div>` : ""}${BELAJAR.viewer.refLink(q.materialRef)}<div class="mt-2 flex gap-2"><button type="button" class="ui-btn ui-btn--sm ui-btn--secondary" data-mk="${idx}">Simpan</button><button type="button" class="ui-btn ui-btn--sm ui-btn--ghost" data-mn="${idx}">Catatan</button></div>`;
          review.appendChild(div);
        });
        saveSrs(); BELAJAR.stats.save();
        const score = currentQuestions.length ? Math.round((pts / currentQuestions.length) * 100) : 0;
        countUp($("scoreDisplay"), score);
        const pkgMap = new Map();
        currentQuestions.forEach((q) => {
          const nm = (q.packageName || "Soal Demo") + (isRetry ? " (Ulangi)" : "");
          if (!pkgMap.has(nm)) pkgMap.set(nm, q.packageId || q.id);
        });
        examHistory.unshift({
          id: "h_" + Date.now(),
          time: Date.now(),
          subject: currentSubject,
          packages: [...pkgMap.keys()],
          pkgIds: [...pkgMap.values()],
          total: currentQuestions.length,
          correct, wrong, blank, ragu, score, detail,
          minutes: initialMinutes,
          mode: examMode,
          partial: partialCredit || undefined, daily: dailyMode || undefined, remedial: remedialMode || undefined,
          types: byType,
          split: splitHits,
          seconds: (() => { const sec = Math.round((Date.now() - startTime) / 1000); return totalSeconds > 0 ? Math.min(sec, totalSeconds) : sec; })(),
        });
        saveHistory();
        renderBreakdown(byType, byPkg, examHistory[0].seconds, pts, currentQuestions.length);
        BELAJAR.marks.paintReview();
        BELAJAR.motiv.onFinish(examHistory[0], exits); // XP, lencana, target harian, rekap (bila Motivasi aktif)
        $("correctCount").innerText = correct;
        $("wrongCount").innerText = wrong;
        $("blankCount").innerText = blank;
        $("raguCount").innerText = ragu;
        lastResult = { subject: currentSubject, qs: missed, total: currentQuestions.length, minutes: initialMinutes, mode: examMode };
        const rb = $("retryBtn");
        rb.classList.toggle("hidden", !missed.length);
        rb.innerText = "Ulangi Soal Salah & Kosong (" + missed.length + ")";
        $("reviewFilter").innerHTML = [["all", "Semua", currentQuestions.length], ["Benar", "Benar", correct], ["Salah", "Salah", wrong], ["Kosong", "Kosong", blank], ["ragu", "Ragu", ragu]]
          .map(([k, l, n]) => `<button type="button" data-f="${k}" onclick="setReviewFilter('${k}')">${l} (${n})</button>`)
          .join("");
        setReviewFilter("all");
        $("quizView").classList.add("hidden");
        $("resultView").classList.remove("hidden");
        { const h = $("hdrScreen"); if (h) h.textContent = "Hasil"; }
        resultReady = true;
        history.replaceState(null, "", "#hasil");
        typeset(review);
        setTimeout(() => typeset(review), 600);
      }

      // Membaca file ke kolom teks, dengan status yang terlihat di halaman.
