      // ===== 2. Pola soal & data contoh =====
      // (Pengaturan pola soal: ubah di sini)
      // >>> BISA DIGANTI: PER_STIMULUS = jumlah soal per stimulus Bahasa Indonesia, MTK_PER_STIMULUS = untuk Matematika
      // >>> BISA DIGANTI: INDO_PATTERN = urutan jenis soal tiap stimulus Bahasa Indonesia. Pilihan jenis: pg, pgk, bs, kat (jumlah isinya harus sama dengan PER_STIMULUS)
      const PER_STIMULUS = 5;
      const MTK_PER_STIMULUS = 3;
      const INDO_PATTERN = ["pg", "pg", "pg", "pgk", "kat"]; // 3 PG, 1 PG kompleks, 1 PG kompleks kategori
      // >>> BISA DIGANTI: TYPE_LABEL = kalimat petunjuk di atas pertanyaan, TYPE_SHORT = nama pendek jenis soal
      const TYPE_LABEL = {
        pg: "Pilihan Ganda: pilih satu jawaban",
        pgk: "Pilihan Ganda Kompleks: pilih lebih dari satu jawaban",
        bs: "Benar / Salah: tentukan pernyataan benar atau salah",
        kat: "PG Kompleks Kategori: tentukan kategori untuk setiap pernyataan",
        short: "Isian Singkat: ketik jawaban (1–3 kata)",
      };
      const TYPE_SHORT = { pg: "Pilihan Ganda", pgk: "PG Kompleks", bs: "Benar/Salah", kat: "PG Kategori", short: "Isian Singkat" };

