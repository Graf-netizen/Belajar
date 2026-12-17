      // =====================================================================
      // BANTUAN (Fase 1): satu tombol "?" di header dan bilah ujian membuka bantuan sesuai layar yang tampil.
      // Penjelasan panjang yang dulu menempel di layar dipindah ke sini. Edit isi di objek CONTENT.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.help = (function () {
        const CONTENT = {
          beranda: {
            title: "Beranda",
            sections: [
              { h: "Mulai berlatih", p: "Pilih mata pelajaran untuk mulai mengerjakan soal. Di jendela berikutnya kamu memilih mode, paket soal, dan waktu." },
              { h: "Ringkasan", p: "Bagian atas menampilkan jumlah ujian selesai, rata-rata nilai, dan nilai terakhir. Tanda beruntun menunjukkan berapa hari berturut-turut kamu belajar." },
              { h: "Target dan level", p: "Kartu target menunjukkan soal yang sudah kamu jawab hari ini dan XP menuju level berikutnya. Benar = 10 XP, salah = 2 XP; mencapai target harian memberi bonus 20 XP. Matikan di Pengaturan bila tidak perlu." },
            ],
          },
          opsi: {
            title: "Mode dan paket soal",
            sections: [
              { h: "Ujian", p: "Waktu wajib. Ujian tidak bisa ditinggalkan; waktu tetap berjalan saat layar mati. Keluar hanya dengan mengumpulkan jawaban. Tanpa clue." },
              { h: "Pembelajaran", p: "Boleh tanpa batas waktu. Waktu berhenti saat kamu keluar dari aplikasi. Clue bisa diminta." },
              { h: "Pilih soal", p: "Pilih paket soal yang ingin dikerjakan. Gunakan kotak cari bila paketnya banyak. Aktifkan \"Acak urutan soal\" bila ingin urutan berbeda setiap kali." },
              { h: "Atur sendiri", p: "Tombol \"Atur jumlah soal sendiri\" membuka pembuat latihan: tentukan berapa soal pilihan ganda, PG jamak, benar/salah, dan isian singkat." },
            ],
          },
          builder: {
            title: "Buat latihan",
            sections: [
              { h: "Mode", list: ["Santai: waktu bebas, pembahasan bisa langsung tampil setelah menjawab.", "Ujian: waktu wajib, pembahasan setelah selesai.", "Harian: 5 soal campuran dari semua paket; soal yang jatuh tempo pengulangan berjarak didahulukan.", "Remedial: soal yang pernah salah diulang sampai benar 3 kali berturut-turut."] },
              { h: "Jumlah soal", p: "Atur jumlah tiap jenis dengan tombol + dan −. \"Tersedia\" menunjukkan isi bank soal pada paket yang dipilih. Bila permintaan melebihi yang tersedia, tombol Mulai terkunci dan kamu bisa memakai \"Sesuaikan otomatis\"." },
              { h: "Paket", p: "Kosongkan pilihan untuk memakai semua paket, atau centang paket tertentu. Soal yang belum punya kunci dan soal kembar dilewati." },
              { h: "Nilai sebagian", p: "PG jamak: poin = (pilihan benar − pilihan salah) dibagi jumlah kunci, minimal 0. PG kategori: pernyataan benar dibagi jumlah pernyataan. Bila dimatikan, soal hanya benar bila semua benar." },
              { h: "Acak pilihan jawaban", p: "Huruf A, B, C ikut diurutkan ulang. Pembahasan yang menyebut huruf tertentu bisa jadi tidak cocok, jadi biarkan mati untuk soal seperti itu." },
              { h: "Preset", p: "Simpan pengaturan yang sering dipakai. \"Perbarui\" menimpa preset terpilih; nama yang sama akan ditimpa." },
              { h: "Isian singkat", p: "Ketik 1–3 kata. Huruf besar/kecil, spasi, dan tanda baca tidak dipersoalkan; koma desimal dianggap sama dengan titik. Satu soal bisa punya beberapa jawaban yang diterima." },
            ],
          },
          ujian: {
            title: "Mengerjakan soal",
            sections: [
              { h: "Bilah atas", list: ["Ketuk nomor soal untuk membuka daftar soal (terjawab, belum, ragu-ragu).", "Ketuk waktu untuk menyembunyikan atau menampilkannya.", "Tombol ⋮ membuka pengaturan tema dan ukuran teks."] },
              { h: "Pilihan jawaban", p: "Tekan lama (atau klik kanan) pada pilihan untuk mencoretnya. Pada soal isian singkat, ketik jawabanmu; tekan Enter untuk memeriksa bila pembahasan langsung aktif." },
              { h: "Tandai Ragu", p: "Menandai soal agar mudah ditemukan lagi lewat daftar soal sebelum mengumpulkan." },
            ],
          },
          hasil: {
            title: "Hasil",
            sections: [{ h: "Meninjau jawaban", p: "Lihat skor, lalu tinjau jawabanmu untuk setiap soal. Hasil juga tersimpan otomatis di Riwayat." }],
          },
          materi: {
            title: "Materi",
            sections: [
              { h: "Materi belajar", p: "Simpan dan baca materi di sini. Untuk cara menambah, mengelompokkan, dan mengubah materi, buka panduan lengkap di bawah." },
              { h: "Membaca PDF", list: ["Halaman otomatis pas lebar layar dan bisa digulir ke bawah terus-menerus.", "Cubit dengan dua jari untuk memperbesar atau memperkecil (50% sampai 400%); ketuk dua kali untuk memperbesar cepat; geser dengan satu jari saat diperbesar.", "Di komputer: tombol + dan −, Ctrl + roda mouse, tombol Pas lebar, serta PageUp/PageDown.", "Kotak \"Hal.\" untuk lompat ke halaman; tombol Cari untuk mencari kata (hanya PDF yang punya lapisan teks, bukan hasil pindai).", "Posisi terakhir dibaca diingat untuk tiap materi."] },
            ],
            foot: [{ label: "Panduan materi", fn: () => typeof openMateriHelp === "function" && openMateriHelp() }],
          },
          kelola: {
            title: "Kelola soal",
            sections: [{ h: "Paket soal", p: "Tambah paket baru, ubah, atau hapus paket soal di sini. Untuk format file dan langkah pengisian, buka panduan lengkap di bawah." }],
            foot: [{ label: "Cara mengisi", fn: () => typeof openManageHelp === "function" && openManageHelp() }],
          },
          riwayat: {
            title: "Statistik",
            sections: [
              { h: "Ringkasan", list: ["Grafik garis menunjukkan skor dari waktu ke waktu. Ketuk titik untuk melihat tanggal dan rinciannya; garis putus-putus = rata-rata.", "Pilih pelajaran dan rentang waktu (7, 30, 90 hari) di kanan atas.", "\"Paket yang perlu diperkuat\" memperlihatkan paket dengan ketepatan terendah (minimal 5 soal terjawab). Tombol \"Latih paket ini\" langsung membuka pembuat latihan untuk paket itu."] },
              { h: "Remedial", p: "Soal yang pernah salah atau kosong masuk daftar Remedial. Soal keluar dari daftar setelah dijawab benar 3 kali berturut-turut; salah lagi mengulang hitungan dari awal." },
              { h: "Riwayat", p: "Hasil dikelompokkan per mode (Ujian atau Pembelajaran). Ketuk satu hasil untuk melihat detailnya." },
              { h: "Lencana", p: "Tab Lencana memperlihatkan level, XP, dan 10 lencana. Yang belum diraih menampilkan syaratnya." },
              { h: "Tersimpan", p: "Soal yang kamu simpan dengan tombol Simpan beserta catatanmu. \"Latih\" mengerjakan semua soal tersimpan untuk satu pelajaran." },
            ],
          },
          pengaturan: {
            title: "Pengaturan",
            sections: [
              { h: "Tema", p: "Otomatis mengikuti pengaturan perangkat. Tema Pixel masih tahap awal; tampilan lengkapnya menyusul." },
              { h: "Ukuran teks", p: "\"Ukuran Teks\" mengubah seluruh aplikasi. \"Ukuran Teks Soal\" hanya mengubah teks soal, pilihan jawaban, dan bacaan saat mengerjakan." },
              { h: "Motivasi", p: "Menampilkan target harian, XP, level, lencana, dan rekap setelah latihan. Bila dimatikan, semuanya disembunyikan dan tidak ada XP atau lencana baru; data lama tetap tersimpan. Target harian = jumlah soal terjawab (benar atau salah) per hari." },
              { h: "Mode fokus", p: "Menyembunyikan elemen pengalih: ringkasan dan beruntun di beranda, pengingat cadangan, label stimulus, dan tanda ragu. Waktu, nomor soal, dan tombol tetap tampil." },
              { h: "Pasang aplikasi", p: "Membuka BELAJAR dari layar utama seperti aplikasi biasa dan membuatnya bisa dipakai tanpa internet." },
              { h: "Sambungkan perangkat", p: "Menyamakan soal dan materi teks antara HP dan PC." },
            ],
          },
        };
        function currentScreen() {
          const vis = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains("hidden"); };
          if (vis("builderModal")) return "builder";
          if (vis("quizOptionsView")) return "opsi";
          if (vis("quizView")) return "ujian";
          if (vis("resultView")) return "hasil";
          if (vis("materiView")) return "materi";
          if (vis("manageView")) return "kelola";
          if (vis("historyView")) return "riwayat";
          if (vis("settingsView")) return "pengaturan";
          return "beranda";
        }
        const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        function open(screen) {
          const key = screen || currentScreen(), c = CONTENT[key] || CONTENT.beranda;
          document.getElementById("helpTitle").textContent = "Bantuan: " + c.title;
          document.getElementById("helpBody").innerHTML = c.sections
            .map((s) => "<h4>" + esc2(s.h) + "</h4>" + (s.list ? "<ul>" + s.list.map((x) => "<li>" + esc2(x) + "</li>").join("") + "</ul>" : "<p>" + esc2(s.p) + "</p>"))
            .join("");
          const foot = document.getElementById("helpFoot");
          foot.innerHTML = "";
          const add = (label, fn, cls) => {
            const b = document.createElement("button");
            b.type = "button"; b.className = "ui-btn ui-btn--sm " + cls; b.textContent = label;
            b.addEventListener("click", () => { close(); fn(); });
            foot.appendChild(b);
          };
          (c.foot || []).forEach((f) => add(f.label, f.fn, "ui-btn--secondary"));
          add("Cara pakai", () => typeof openGuide === "function" && openGuide(), "ui-btn--ghost");
          document.getElementById("helpModal").classList.remove("hidden");
          return key;
        }
        function close() { document.getElementById("helpModal").classList.add("hidden"); }
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
        return { open, close, currentScreen, CONTENT };
      })();
