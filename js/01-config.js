      // =====================================================================
      // PETA KODE (urutan bagian di file ini)
      //   1. Konfigurasi umum ........ KEYS, VIEW_IDS, MODAL_IDS, store, hideViews
      //   2. Pola soal & data contoh .. PER_STIMULUS, INDO_PATTERN, DEFAULT_DATA
      //   3. Navigasi & pengaturan .... NAV (taskbar), menu titik tiga, ukuran teks, mode gelap
      //   4. Data soal & beranda ...... getUnits, renderHome, pilih paket/waktu
      //   5. Ujian .................... startQuiz, renderQuestion, finishQuiz
      //  5b. Ulangan terjadwal ........ srsRecord, startReview, renderHomeReview (soal salah muncul lagi 1/3/7 hari)
      //   6. Impor soal ............... baca PDF/TXT, parsing soal
      //   7. Kelola Soal .............. langkah tambah paket, editor paket, prompt AI
      //   8. Riwayat .................. grafik & detail hasil
      //   9. Materi ................... folder, baca, tambah teks, editor
      //  10. Cadangan data ............ ekspor / impor
      //
      // CARA MENAMBAH FITUR
      //   - Item baru di menu ⋮ materi ........ tambah satu baris di materiMenuItems()
      //   - Item baru di menu ⋮ folder ........ tambah satu baris di folderMenuItems()
      //   - Tab baru di taskbar bawah ......... tambah satu baris di NAV
      //   - Halaman (view) baru ............... daftarkan id-nya di VIEW_IDS, buka dengan hideViews("idBaru")
      //   - Pop-up (modal) baru ............... daftarkan id-nya di MODAL_IDS agar tertutup oleh tombol kembali
      //   - Data baru di penyimpanan browser .. tambah kunci di KEYS, pakai store.get / store.set,
      //                                         dan masukkan ke BACKUP_KEYS bila perlu ikut cadangan
      // =====================================================================

      // ===== 1. Konfigurasi umum =====
      // Semua kunci localStorage ada di sini. Jangan ubah nilainya: data pengguna tersimpan dengan kunci ini.
      const KEYS = {
        questions: "tka_master_questions_v2",
        images: "tka_master_images_v1",
        stimFiles: "tka_master_stimfiles_v1",
        history: "tka_master_history",
        materi: "tka_master_materi_v2",
        materiOld: "tka_master_materi_v1", // format lama, hanya dibaca untuk migrasi
        fontScale: "tka_font_scale",
        session: "tka_exam_session_v1",
        review: "tka_master_review_v1", // antrean ulangan terjadwal
        timerHidden: "tka_timer_hidden", // preferensi: waktu ujian disembunyikan
        guideSeen: "tka_guide_seen", // petunjuk penggunaan sudah pernah ditampilkan
        mode: "tka_exam_mode", // mode terakhir yang dipilih: ujian / belajar
        theme: "tka_theme", // pilihan tema manual: dark / light (kosong = ikuti pengaturan HP)
        firstSeen: "tka_first_seen", // waktu pertama aplikasi dipakai (untuk pengingat cadangan)
        lastBackup: "tka_last_backup", // waktu terakhir cadangan diunduh
        backupSnooze: "tka_backup_snooze", // pengingat cadangan ditunda sampai waktu ini
      };
      // Semua halaman utama. hideViews("x") menyembunyikan semuanya kecuali "x".
      const VIEW_IDS = ["homeView", "quizOptionsView", "quizView", "resultView", "historyView", "materiView", "manageView", "settingsView"];
      const hideViews = (...keep) => VIEW_IDS.filter((id) => !keep.includes(id)).forEach((id) => $(id).classList.add("hidden"));
      // Pop-up yang ikut tertutup saat tombol kembali browser ditekan.
      const MODAL_IDS = [
        "settingsPanel", "builderModal", "pdfViewer", "noteModal", "helpModal", "manageHelpModal", "materiReadModal", "materiEditModal",
        "materiHelpModal", "folderModal", "aiModal", "backupModal", "materiAddModal", "guideModal", "pageViewer", "syncModal",
      ];
      const closeAllModals = () => MODAL_IDS.forEach((id) => $(id).classList.add("hidden"));
      // Pembungkus localStorage berformat JSON: tidak pernah melempar error.
      const store = {
        get(key, fallback) {
          try {
            const v = localStorage.getItem(key);
            return v == null ? fallback : JSON.parse(v);
          } catch (e) {
            return fallback;
          }
        },
        set(key, value) {
          try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
          } catch (e) {
            return false;
          }
        },
      };

      // Semua PDF dibuka lewat openPdf(). isEvalSupported:false menutup celah CVE-2024-4367:
      // pdf.js versi lama bisa menjalankan kode dari PDF berbahaya. Jangan memanggil getDocument langsung.
      const openPdf = (data) => pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;

