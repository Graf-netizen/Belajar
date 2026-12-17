      // >>> BISA DIGANTI: seluruh bagian DEFAULT_DATA di bawah ini (S1, S2, SM, dan daftar mk(...)) adalah SOAL CONTOH. Isi/hapus sesuka hati
      const mk = (s, t, q, o, a, d, x) =>
        Object.assign(
          {
            id: "d" + Math.random().toString(36).slice(2, 8),
            packageId: "demo_pack",
            packageName: "Demo Bahasa Indonesia (2 stimulus)",
            stimulus: s,
            type: t,
            question: q,
            options: o,
            answer: a,
            discussion: d,
          },
          x || {},
        );
      const BS = ["Benar", "Salah"];
      const S1 =
        "Pencemaran sungai di kawasan perkotaan semakin mengkhawatirkan. Limbah industri yang dibuang tanpa diolah merusak ekosistem sungai. Warga sekitar kesulitan mendapatkan air bersih sehingga harus membeli air isi ulang. Pemerintah daerah berencana memasang instalasi pengolahan limbah dan memperketat pengawasan pabrik.";
      const S2 =
        "Hutan mangrove berfungsi menahan abrasi dan menjadi tempat berkembang biak ikan serta udang. Namun, sebagian besar mangrove di pesisir ditebang untuk dijadikan tambak. Kelompok nelayan setempat kini menanam kembali bibit mangrove setiap akhir pekan dan mengajak sekolah ikut serta.";
      const SM =
        "Pak Budi memiliki sebidang tanah berbentuk persegi panjang dengan panjang $(2x + 4)$ meter dan lebar $(x + 2)$ meter.";
      const MX = { packageId: "demo_mtk", packageName: "Demo Matematika (1 stimulus)" };
      const DEFAULT_DATA = {
        indo: [
          mk(S1, "pg", "Apa penyebab utama rusaknya ekosistem sungai?",
            ["A. Penebangan hutan", "B. Limbah industri tanpa pengolahan", "C. Banjir tahunan", "D. Penangkapan ikan berlebih"],
            1, "Wacana menyebut limbah industri tanpa pengolahan."),
          mk(S1, "pg", "Dampak langsung bagi warga sekitar adalah ...",
            ["A. Harga tanah naik", "B. Pabrik tutup", "C. Sulit mendapat air bersih", "D. Jumlah penduduk turun"],
            2, "Warga kesulitan mendapatkan air bersih."),
          mk(S1, "pg", "Gagasan utama paragraf tersebut adalah ...",
            ["A. Pencemaran sungai merugikan warga dan perlu ditangani", "B. Air isi ulang lebih sehat", "C. Pabrik harus dipindahkan", "D. Sungai kota sangat panjang"],
            0, "Inti teks: pencemaran dan upaya penanganannya."),
          mk(S1, "pgk", "Pilih semua upaya pemerintah daerah yang disebut dalam teks!",
            ["A. Memasang instalasi pengolahan limbah", "B. Memperketat pengawasan pabrik", "C. Memberi subsidi air isi ulang", "D. Menutup seluruh pabrik"],
            [0, 1], "Hanya A dan B yang disebut."),
          mk(S1, "kat", "Tentukan pernyataan berikut benar atau salah berdasarkan teks!",
            ["A. Warga membeli air isi ulang karena air sungai tercemar.", "B. Pemerintah daerah berencana memasang instalasi pengolahan limbah.", "C. Limbah industri sudah diolah sebelum dibuang ke sungai."],
            [0, 0, 1], "A dan B sesuai teks. Pada C, teks menyebut limbah dibuang tanpa diolah.", { cats: ["Benar", "Salah"] }),
          mk(S2, "pg", "Fungsi mangrove menurut teks adalah ...",
            ["A. Menahan abrasi", "B. Menghasilkan garam", "C. Menambah curah hujan", "D. Menjernihkan udara kota"],
            0, "Mangrove menahan abrasi."),
          mk(S2, "pg", "Mengapa mangrove ditebang?",
            ["A. Untuk bahan bakar", "B. Untuk jalan raya", "C. Untuk dijadikan tambak", "D. Untuk lahan wisata"],
            2, "Dijadikan tambak."),
          mk(S2, "pg", 'Kata "abrasi" dalam teks bermakna ...',
            ["A. Pengikisan pantai oleh air laut", "B. Penumpukan pasir", "C. Pasang air laut", "D. Penanaman pohon"],
            0, "Abrasi: pengikisan daratan oleh gelombang."),
          mk(S2, "pgk", "Pilih kegiatan nelayan yang sesuai teks!",
            ["A. Menanam kembali bibit mangrove", "B. Mengajak sekolah ikut serta", "C. Membuka tambak baru", "D. Menjual bibit ke luar negeri"],
            [0, 1], "A dan B sesuai teks."),
          mk(S2, "kat", "Tentukan pernyataan berikut benar atau salah berdasarkan teks!",
            ["A. Mangrove berfungsi menahan abrasi.", "B. Mangrove tidak berpengaruh pada perkembangbiakan ikan.", "C. Nelayan menanam kembali bibit mangrove setiap akhir pekan."],
            [0, 1, 0], "B salah karena mangrove menjadi tempat berkembang biak ikan dan udang.", { cats: ["Benar", "Salah"] }),
        ],
        mtk: [
          mk(SM, "pg", "Jika $x = 5$, berapa keliling tanah Pak Budi?",
            ["A. 42 meter", "B. 36 meter", "C. 28 meter", "D. 21 meter"],
            0, "Panjang = 14 m, lebar = 7 m. Keliling = $2 \\times (14 + 7) = 42$ m.", MX),
          mk(SM, "pgk", "Jika $x = 5$, pilih semua pernyataan yang benar!",
            ["A. Panjang tanah 14 m", "B. Lebar tanah 8 m", "C. Luas tanah $98\\ m^2$", "D. Keliling tanah 40 m"],
            [0, 2], "Panjang = 14, lebar = 7, luas = 98, keliling = 42.", MX),
          mk(SM, "kat", "Tentukan pernyataan berikut benar atau salah!",
            ["A. Luas tanah dapat ditulis $(2x+4)(x+2)$", "B. Luas tanah setelah dijabarkan adalah $2x^2 + 6x + 8$", "C. Jika $x = 5$, luas tanah 100 $m^2$", "D. Keliling tanah dapat ditulis $6x + 12$"],
            [0, 1, 1, 0], "Luas = $2x^2 + 8x + 8$, sehingga B salah. Jika $x=5$ luasnya 98, sehingga C salah.",
            Object.assign({ cats: ["Benar", "Salah"] }, MX)),
        ],
      };

      DEFAULT_DATA.indo[0].clue = "Cari kalimat yang menyebut asal limbah yang merusak sungai.";
      DEFAULT_DATA.indo[1].clue = "Pikirkan hal pertama yang dirasakan warga sehari-hari akibat sungai tercemar.";
      DEFAULT_DATA.indo[2].clue = "Gagasan utama biasanya terletak di kalimat pertama atau terakhir paragraf.";
      DEFAULT_DATA.mtk[0].clue = "Hitung dulu panjang dan lebar dengan mengganti $x = 5$, lalu pakai rumus keliling persegi panjang.";
