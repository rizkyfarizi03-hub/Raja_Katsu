# Raja Katsu — Aplikasi Pencatatan Penjualan & Laporan Keuangan

Proyek ABK Capstone (Asah 2026), bagian Full-Stack.

```
raja-katsu/
├── frontend/     React + Vite + Tailwind CSS + Axios
├── backend/      Express + PostgreSQL, API di /api/v1
├── ai-service/   FastAPI + ONNX Runtime (prediksi stok) + Gemini (asisten AI)
├── data-science/ Notebook EDA dan pelatihan model prediksi stok ONNX
└── docs/         Kontrak API dan format data (untuk tim DS dan AE)
```

## Fitur

1. **Pencatatan penjualan**: dipandu 3 langkah (pilih menu, cek pesanan, simpan), dengan cara
   bayar, hitung kembalian, dan layar konfirmasi "Penjualan tersimpan".
2. **Ringkasan keuangan (Beranda)**: uang masuk, modal (belanja yang dicatat), laba kotor, pengeluaran,
   laba bersih, laba kotor per kategori, rekap per cara bayar, grafik harian, menu terlaris, dan wawasan penjualan
   dari hasil analisis tim Data Science, per hari, minggu, atau bulan. Laporan bisa diunduh sebagai Excel.
3. **Prediksi kebutuhan stok (AI Prediction, khusus admin)**: tampil di halaman Beranda dengan filter cepat
   (`Besok`, `7 hari`, `14 hari`) dan rentang tanggal kustom (maks. 31 hari), grafik proyeksi harian interaktif
   (otomatis disembunyikan pada mode `Besok`/1 hari), rincian saran stok per kategori (10) dan per menu (55)
   khusus pesanan reguler (`<= 10` porsi), serta terhubung sebagai konteks tambahan untuk asisten AI.

Pendukung: pencatatan modal (belanja bahan dan kemasan) dan pengeluaran (gaji, listrik, gas, sewa), riwayat penjualan dengan rincian dan
pembatalan, kelola menu dan harga, kelola pengguna, halaman bantuan, unduh CSV.

### Peran pengguna

| | Admin | Kasir |
|---|---|---|
| Catat penjualan | Ya, boleh memilih tanggal sebelumnya | Ya, waktu otomatis |
| Riwayat | Semua tanggal, lihat siapa pencatatnya | Hari ini saja, dengan rekap tutup kasir |
| Batalkan penjualan | Ya, wajib isi alasan | Tidak, lapor ke admin |
| Beranda (modal, laba kotor) | Ya | Tidak |
| Prediksi stok (AI Prediction) | Ya | Tidak |
| Menu & Harga, Pengguna, Unduh CSV | Ya | Tidak |

Penjualan tidak pernah dihapus dari database. Yang salah catat dibatalkan admin: tetap tersimpan
dengan alasan dan nama pembatalnya, terlihat di Riwayat bagian Dibatalkan, dan tidak dihitung di
laporan. Tujuannya supaya penjualan yang sudah dicatat tidak bisa dihilangkan diam-diam.

Akun dibuat oleh admin di halaman Pengguna, tidak ada pendaftaran sendiri. Kata sandi kasir
bisa diganti admin lewat tombol Ubah.

Tampilan mengikuti desain Figma "Raja Katsu – UI Design" (gaya v2).

Foto menu diunggah admin dari halaman Menu & Harga. Foto diperkecil di browser (sisi terpanjang
480 px) lalu disimpan di database, jadi tidak perlu layanan penyimpanan lain. Menu yang belum
punya foto tampil sebagai kotak berwarna berisi inisial namanya.

Laba di aplikasi adalah **laba kotor** (pendapatan dikurangi modal produk). Biaya operasional
seperti sewa, gaji, listrik, dan gas tidak dicatat.

## Menjalankan di laptop

Butuh Node.js 20+ dan PostgreSQL (lokal, atau gratis di https://neon.tech).

Setelah langkah persiapan di bawah selesai, ketiga bagian (backend, frontend, ai-service) bisa
dijalankan sekaligus dari folder utama:

```bash
npm install      # sekali saja, memasang concurrently
npm run dev      # Windows
npm run dev:mac  # macOS/Linux
```

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # lalu isi DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD
npm run db:schema         # membuat tabel
npm run db:seed           # mengisi produk + transaksi dari CSV, dan membuat akun admin
npm run dev               # API jalan di http://localhost:4000/api/v1
```

Kalau pakai Neon, isi `DATABASE_SSL=true`.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:4000/api/v1
npm run dev               # buka http://localhost:5173
```

Masuk dengan `ADMIN_USERNAME` dan `ADMIN_PASSWORD` yang diisi di `backend/.env`. Akun ini berperan
admin. Akun kasir dibuat dari halaman Pengguna.

### Asisten AI

Asisten AI tersedia untuk admin. Frontend mengirim pertanyaan ke backend Raja Katsu; backend menyiapkan business context dari laporan dan meneruskannya ke AI Service FastAPI + Gemini di `ai-service/`. AI Service tidak mengakses PostgreSQL secara langsung.

Konfigurasi alamat AI Service di `backend/.env`:

```
AI_API_URL=http://127.0.0.1:8001/
AI_TIMEOUT_MS=20000
AI_API_KEY=          # sama dengan AI_SERVICE_KEY di ai-service/.env
```

Riwayat percakapan disimpan di tabel `ai_history` (jalankan `npm run db:schema` sekali untuk membuat tabelnya). Konfigurasi dan cara menjalankan AI Service dijelaskan di [`docs/chatbot-ai-service.md`](docs/chatbot-ai-service.md); kontrak request/response ada di [`docs/api-contract.md`](docs/api-contract.md#asisten-ai-khusus-admin).

### Prediksi Stok (ONNX)

Fitur **Prediksi kebutuhan stok** (*AI Prediction*) berjalan melalui alur tiga lapis:

- **Frontend (`frontend/src/components/PrediksiStok.jsx`)**: Kartu khusus admin di bagian bawah halaman **Beranda** yang memanggil `GET /api/v1/reports/stock-forecast?from&to`.
- **Backend (`backend/src/services/stock-forecast.js`)**: Mengambil histori transaksi reguler dari PostgreSQL (`voided_at IS NULL AND units_sold <= 10`) lalu memanggil endpoint `POST /predict-stock` di `ai-service`.
- **AI Service (`ai-service/forecast.py`)**: Memuat `ai-service/models/stock_model.onnx` dan `ai-service/models/model_metadata.json` menggunakan `onnxruntime` + `numpy`. Model terpilih (`Ridge (alpha=300.0)`) memprediksi kebutuhan pada tingkat **Per Kategori × 7 Hari** (`R² uji = 0.9218`, `Weekly R² = 0.9197`, akurasi kategori 7 hari `83.59%`, total 7 hari `91.89%`), kemudian didisagregasi secara proporsional ke proyeksi harian dan per menu beserta *safety stock*.

Keterangan istilah pada kartu prediksi di UI:
- **Angka utama (`... porsi`)**: saran stok siap saji (prediksi permintaan ditambah cadangan pengaman / *safety stock*).
- **`dasar`**: prediksi permintaan murni dari model sebelum ditambah cadangan pengaman.
- **`vs 28h`**: selisih persen rata-rata prediksi harian pada periode terpilih dibandingkan rata-rata penjualan harian 28 hari terakhir.

Menjalankan `ai-service` di lokal (prediksi stok ONNX berjalan penuh tanpa perlu `GEMINI_API_KEY`; kunci Gemini hanya dipakai jika ingin mengaktifkan chat asisten):

```bash
cd ai-service
cp .env.example .env      # isi GEMINI_API_KEY hanya jika ingin pakai chatbot AI
.venv/bin/uvicorn app:app --host 127.0.0.1 --port 8001 --reload
```

Pastikan `http://127.0.0.1:8001/health` mengembalikan `{"ok": true, "stock_model_loaded": true}`.

## Database

Skema ada di `backend/db/schema.sql`: tabel `users` (dengan peran), `products`, `product_photos`,
`transactions`, `expenses` (pengeluaran), dan `ai_history`.

Modal dicatat per belanja di Riwayat, tab Pengeluaran, bukan per porsi. Untuk demo, `npm run db:contoh` mengubah modal
per porsi dari dataset contoh menjadi catatan modal per bulan dan mengisi contoh pengeluaran 3 bulan terakhir
(ditandai "data contoh"; bulan berjalan tidak diisi).

`npm run db:schema`, `npm run db:seed`, dan `npm run db:contoh` aman dijalankan ulang. Kalau `schema.sql` berubah,
jalankan `npm run db:schema` lagi untuk memperbarui database yang sudah ada.
Untuk memakai file CSV lain dengan kolom yang sama:

```bash
npm run db:seed -- path/ke/file.csv
```

## Sumber data

Data awal berasal dari dataset dummy "Dataset Penjualan Dummy" (Kaggle):
https://www.kaggle.com/datasets/hafidzunalimaljazari/dataset-penjualan-dummy

File yang dipakai: `backend/data/TransaksiCateringData_clean.csv` (35.242 transaksi,
1 Jan 2025 sampai 31 Okt 2026, 55 produk). Ini **data dummy**, bukan data penjualan asli
Raja Katsu, dan nama produknya belum menu Raja Katsu.

## Deploy (free tier)

| Bagian | Layanan | Catatan |
|---|---|---|
| Database | Neon | Salin connection string ke `DATABASE_URL`, `DATABASE_SSL=true` |
| AI Service | Render (Web Service) | Root `ai-service`, runtime Python, build `pip install -r requirements.txt`, start `uvicorn app:app --host 0.0.0.0 --port $PORT`, health check `/health` (pastikan `stock_model_loaded: true` dan `ai-service/models/` ikut ter-deploy). Isi `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_SERVICE_KEY` |
| Backend | Render (Web Service) | Root `backend`, build `npm install`, start `npm start`, health check `/api/v1/health`. Isi variabel sesuai `backend/.env.example`; `AI_API_URL` = alamat AI Service, `AI_API_KEY` = sama dengan `AI_SERVICE_KEY`, `AI_TIMEOUT_MS=60000` |
| Frontend | Netlify | Base directory `frontend`, build `npm run build`, publish `dist`, isi `VITE_API_URL` dengan alamat backend + `/api/v1` |

Setelah frontend punya alamat, isi `CORS_ORIGIN` di backend dengan alamat itu.
Layanan gratis Render tidur setelah sekitar 15 menit tidak dipakai, jadi permintaan pertama bisa butuh sekitar satu menit.

Contoh semua variabel ada di `backend/.env.example`, `frontend/.env.example`, dan `ai-service/.env.example`.
Nilai asli (password database, API key, JWT secret) hanya diisi di pengaturan layanan hosting, tidak pernah di repository.

## Dokumentasi API

Lihat `docs/api-contract.md`.
