# Raja Katsu — Aplikasi Pencatatan Penjualan & Laporan Keuangan

Proyek ABK Capstone (Asah 2026) untuk UMKM Raja Katsu, penjual minuman dan dimsum.

**Masalah yang diselesaikan:** penjualan Raja Katsu sebelumnya dicatat manual, sehingga pemilik
harus menghitung sendiri uang masuk, modal, dan laba. Aplikasi ini membuat pencatatan penjualan
cepat dan bisa dipakai kasir tanpa pelatihan, lalu langsung menghasilkan laporan keuangan
sederhana, wawasan penjualan, prediksi kebutuhan stok, dan asisten AI untuk admin.

## Tim

| Bagian | Anggota | Tanggung jawab |
|---|---|---|
| Full-Stack (FS) | Muhammad Rizky Farizi, Rifqy Firmansyah | Frontend, backend, database, deploy |
| Data Science (DS) | Hariz Hussain, Fadillah Rasyidin Frediant | Analisis data (EDA), wawasan penjualan, model prediksi stok |
| Gen AI / AI Engineer (AE) | Dicka Taksa Rabbani, Muhammad Fariddudin | AI Service FastAPI, asisten AI (Gemini), penyajian model prediksi stok |

## Daftar isi

1. [Struktur folder](#struktur-folder)
2. [Fitur dan peran pengguna](#fitur-dan-peran-pengguna)
3. [Menjalankan di laptop](#menjalankan-di-laptop)
4. [Bagian Full-Stack](#bagian-full-stack)
5. [Bagian Data Science](#bagian-data-science)
6. [Bagian Gen AI](#bagian-gen-ai)
7. [Deploy](#deploy-free-tier)
8. [Sumber data dan pustaka](#sumber-data-dan-pustaka)

## Struktur folder

```
raja-katsu/
├── frontend/      React + Vite + Tailwind CSS + Axios            (FS)
├── backend/       Express + PostgreSQL + Joi, API di /api/v1      (FS)
├── ai-service/    FastAPI + Gemini + ONNX Runtime                 (AE)
│   ├── models/    Model prediksi stok hasil latihan tim DS (.onnx)
│   └── prompts/   Prompt dan konteks asisten AI (dibaca saat berjalan)
└── data-science/  Notebook EDA, notebook pelatihan model, data menu (DS)
```

## Fitur dan peran pengguna

1. **Catat penjualan**: 3 langkah (pilih menu, cek pesanan, simpan), cara bayar Tunai/QRIS/Transfer,
   hitung kembalian, dan layar konfirmasi "Penjualan tersimpan". Admin bisa menyematkan menu yang
   sering dibeli supaya tampil paling depan.
2. **Beranda (ringkasan keuangan)**: uang masuk, rekap per cara bayar, hitungan laba, grafik harian,
   dan menu terlaris, per hari, minggu, atau bulan. Laba bersih dihitung per bulan; hari dan minggu
   menampilkan perkiraan laba kotor (lihat [Modal, laba kotor, dan laba bersih](#modal-laba-kotor-dan-laba-bersih)).
3. **Riwayat**: penjualan (dengan rincian dan pembatalan), pencatatan modal dan pengeluaran, serta laba per hari.
4. **Analisis** (khusus admin): prediksi kebutuhan stok (model DS, disajikan AE), wawasan penjualan
   (hasil analisis DS), dan laba kotor per kategori menu. Beranda untuk pantauan harian, Analisis untuk
   perencanaan; tiap bagian di Analisis punya periodenya sendiri.
5. **Asisten AI** (AE, khusus admin): tanya jawab soal aplikasi dan penjualan.

Pendukung: kelola menu dan harga (dengan foto), kelola pengguna, halaman bantuan, unduh CSV.

| | Admin | Kasir |
|---|---|---|
| Catat penjualan | Ya, boleh memilih tanggal sebelumnya | Ya, waktu otomatis |
| Riwayat | Semua tanggal, lihat siapa pencatatnya | Hari ini saja, dengan rekap tutup kasir |
| Batalkan penjualan | Ya, wajib isi alasan | Tidak, lapor ke admin |
| Beranda, modal, pengeluaran, laba | Ya | Tidak |
| Analisis (prediksi stok, wawasan), asisten AI | Ya | Tidak |
| Menu & Harga, Pengguna, Unduh CSV | Ya | Tidak |

Akun dibuat admin di halaman Pengguna, tidak ada pendaftaran sendiri. Satu akun untuk satu orang.

## Menjalankan di laptop

Butuh Node.js 20+, Python 3.10+, dan PostgreSQL (lokal, atau gratis di https://neon.tech).

**Persiapan (sekali saja):**

```bash
# Backend
cd backend
npm install
cp .env.example .env      # isi DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD (pakai Neon: DATABASE_SSL=true)
npm run db:schema         # membuat tabel
npm run db:seed           # mengisi produk + transaksi dari CSV, dan membuat akun admin
npm run db:contoh         # opsional: contoh modal dan pengeluaran untuk demo

# Frontend
cd ../frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:4000/api/v1

# AI Service
cd ../ai-service
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt     # macOS/Linux: .venv/bin/pip install -r requirements.txt
cp .env.example .env      # isi GEMINI_API_KEY (hanya untuk asisten AI) dan AI_SERVICE_KEY

# Folder utama
cd ..
npm install               # memasang concurrently
```

**Menjalankan ketiganya sekaligus** dari folder utama:

```bash
npm run dev       # Windows
npm run dev:mac   # macOS/Linux
```

| Bagian | Alamat |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:4000/api/v1 (cek: `/api/v1/health`) |
| AI Service | http://127.0.0.1:8001 (cek: `/health` harus `{"ok": true, "stock_model_loaded": true}`) |

Masuk dengan `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dari `backend/.env`. Akun kasir dibuat dari halaman Pengguna.

Prediksi stok tetap jalan tanpa `GEMINI_API_KEY`; kunci Gemini hanya dibutuhkan untuk asisten AI.
Kalau `AI_API_URL` di `backend/.env` dikosongkan, aplikasi tetap jalan dan asisten menampilkan
pesan bahwa layanannya belum tersambung.

`npm run db:schema`, `db:seed`, dan `db:contoh` aman dijalankan ulang. Kalau `schema.sql` berubah,
jalankan `npm run db:schema` lagi. Untuk memakai CSV lain dengan kolom yang sama:
`npm run db:seed -- path/ke/file.csv`.

---

## Bagian Full-Stack

### Arsitektur

```
Frontend (React)  ──HTTP + token──▶  Backend (Express, /api/v1)  ──▶  PostgreSQL (Neon)
                                            │
                                            └──▶  AI Service (FastAPI)  ──▶  Gemini API
                                                    └─ model prediksi stok (ONNX)
```

Frontend tidak pernah memanggil AI Service atau Gemini langsung; semua lewat backend. AI Service
tidak mengakses database; data yang dibutuhkan disiapkan dan dikirim oleh backend.

### Keputusan desain

- Tampilan mengikuti desain Figma "Raja Katsu – UI Design", responsif untuk HP dan desktop, dengan
  bahasa sehari-hari untuk pengguna non-teknis.
- **Penjualan tidak pernah dihapus.** Yang salah catat dibatalkan admin dengan alasan; tetap tersimpan,
  terlihat di Riwayat bagian Dibatalkan, dan tidak dihitung di laporan.
- **Kasir tidak melihat modal dan laba.**
- Foto menu diperkecil di browser (sisi terpanjang 480 px) lalu disimpan di database. Menu tanpa
  foto tampil sebagai kotak berwarna berisi inisialnya.

### Database

Skema ada di `backend/db/schema.sql`: `users`, `products`, `product_photos`, `transactions`,
`expenses` (modal dan pengeluaran), dan `ai_history` (riwayat asisten AI).

### Modal, laba kotor, dan laba bersih

Modal dicatat **per belanja**, bukan per porsi, karena pemilik UMKM umumnya tahu total belanjanya,
bukan modal tiap porsi. Pencatatan ada di Riwayat, tab Pengeluaran:

| Dicatat sebagai | Jenis |
|---|---|
| Modal | Bahan (isi dagangan), Kemasan (gelas, sedotan, kotak), Lainnya. Bisa ditandai untuk kategori menu tertentu |
| Biaya operasional | Gaji, Listrik, Gas, Sewa, Lainnya |

- **Laba kotor** = uang masuk − modal
- **Laba bersih** = laba kotor − biaya operasional

**Laba bersih hanya dihitung per bulan** (tampilan Bulan dan Riwayat tab Laba), dari catatan asli.
Gaji, sewa, listrik, dan gas dibayar bulanan dan tidak ikut naik-turun dengan penjualan, jadi tidak
ditebak per hari; dengan begitu tidak ada hari yang terlihat untung atau rugi karena pembagian biaya
yang dibuat-buat.

Untuk tampilan hari dan minggu, aplikasi hanya menampilkan **perkiraan laba kotor**, karena modal
(bahan, kemasan) memang ikut naik-turun dengan penjualan dan belanja tidak dicatat setiap hari.
Perkiraan modal = uang masuk × (modal ÷ uang masuk pada bulan acuan). Bulan acuan harus sudah selesai,
punya penjualan minimal 7 hari, dan punya catatan modal; dicari mundur dari bulan terakhir yang sudah
selesai, paling jauh 3 bulan. Kalau tidak ada yang memenuhi syarat, perkiraan tidak ditampilkan. Aturan
ini mencegah bulan uji coba atau bulan yang baru berjalan membuat perkiraan melonjak.

Laba per kategori menu dihitung dengan
membagi modal "semua menu" sesuai porsi uang masuk tiap kategori.

Kolom `unit_cost` di tabel produk dan transaksi tetap ada untuk data awal (dataset). Penjualan baru
menyimpan `unit_cost = 0`. `npm run db:contoh` mengubah modal per porsi dari dataset menjadi catatan
modal per bulan dan mengisi contoh pengeluaran untuk 3 bulan terakhir yang penjualannya minimal 7 hari
(ditandai "data contoh"; bulan berjalan tidak diisi).

### Format data transaksi

Transaksi disimpan dan diekspor dengan kolom yang sama persis dengan dataset
`TransaksiCateringData_clean.csv`, sehingga model dan analisis tim DS bisa langsung dipakai untuk
data baru dari aplikasi.

| Kolom CSV | Kolom database | Aturan |
|---|---|---|
| `Transaction_ID` | `transactions.transaction_code` | `TRX-YYYYMMDD-NNNN`, nomor urut per hari, unik |
| `Date` | `transactions.date` | `YYYY-MM-DD` |
| `Product_Name` | `products.name` | unik di antara produk yang belum dihapus |
| `Category` | `products.category` | |
| `Units_Sold` | `transactions.units_sold` | bilangan bulat, minimal 1 |
| `Unit_Price` | `transactions.unit_price` | harga jual saat transaksi |
| `Revenue` | `transactions.revenue` | selalu `Units_Sold × Unit_Price` |
| `Payment_Method` | `transactions.payment_method` | `Cash`, `QRIS`, atau `Transfer` |
| `Unit_Cost` | `transactions.unit_cost` | data awal: modal per porsi dari dataset. Penjualan baru: perkiraan = harga jual × (modal bulan itu ÷ uang masuk bulan itu), atau 0 kalau bulan itu belum ada catatan modal |

- Satu baris = satu menu dalam satu penjualan. Baris dalam satu penjualan memakai `order_code` yang sama.
- Kolom yang tidak ikut diekspor: `order_code`, `sold_time`, `cash_received`, `created_by`,
  `voided_at`, `voided_by`, `void_reason`. Baris yang dibatalkan tidak diekspor.
- Rupiah disimpan sebagai bilangan bulat; di CSV ditulis `8000.0` supaya sama dengan dataset.
- Harga disalin ke transaksi saat disimpan, jadi mengubah harga menu tidak mengubah transaksi lama.

Mengambil data terbaru (untuk DS/AE): `GET /api/v1/transactions/export?from=2026-01-01&to=2026-12-31`
dengan header `Authorization: Bearer <token>` admin. Tanpa `from` dan `to`, semua transaksi diekspor.

### Aturan umum API

- Base URL `/api/v1`. Semua endpoint selain `/health`, `/auth/login`, dan foto menu butuh
  `Authorization: Bearer <token>`.
- Request dan response JSON (kecuali ekspor CSV). Validasi memakai Joi.

```json
{ "status": "success", "message": "opsional", "data": {}, "meta": {} }
```

```json
{ "status": "error", "message": "Data yang dikirim belum sesuai.",
  "errors": [{ "field": "items.0.units_sold", "message": "Jumlah minimal 1." }] }
```

| Kode | Arti |
|---|---|
| 200 / 201 | Berhasil / data dibuat |
| 400 | Data tidak valid (lihat `errors`) |
| 401 | Belum login, sesi habis, atau akun dinonaktifkan |
| 403 | Peran tidak berhak (misalnya kasir membuka laporan) |
| 404 | Data tidak ditemukan |
| 409 | Data bentrok (misalnya nama menu sudah ada) |
| 500 | Kesalahan server |
| 502 / 503 / 504 | Layanan AI error / kena batas pemakaian / terlalu lama (lihat [Asisten AI](#asisten-ai)) |

### Daftar endpoint

**Auth dan pengguna**

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| POST | `/auth/login` | semua | `{ username, password }` → `{ token, user: { id, username, name, role } }` |
| GET | `/auth/me` | semua | Akun yang sedang masuk |
| GET | `/users` | admin | Daftar akun |
| POST | `/users` | admin | `{ name, username, password, role }` |
| PUT | `/users/:id` | admin | `{ name, username, role, is_active, password? }`; kata sandi hanya diganti kalau diisi |

Akun yang dinonaktifkan langsung tidak bisa dipakai, termasuk token yang masih berlaku. Admin tidak
bisa menonaktifkan atau mengubah peran akunnya sendiri.

**Menu**

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/products` | semua | Menu aktif, yang disematkan paling depan (`pinned`). `?all=true` ikut yang nonaktif. Kasir tidak menerima `unit_cost` |
| GET | `/products/:id/photo` | tanpa login | Foto menu; `404` kalau belum ada |
| POST | `/products` | admin | `{ name, category, unit_price, unit_cost?, photo? }` (`unit_cost` opsional, default 0) |
| PUT | `/products/:id` | admin | Body sama, ditambah `is_active` |
| PUT | `/products/:id/pin` | admin | `{ pinned: true/false }` |
| DELETE | `/products/:id` | admin | Menu yang sudah pernah terjual disembunyikan, penjualan lamanya tetap terhitung |

`photo` berisi data URL (`data:image/jpeg;base64,...`, maks. 400 KB); tidak dikirim = tidak diubah,
`null` = dihapus. `photo_version` berubah setiap foto diganti dan dipakai sebagai `?v=` di alamat foto.

**Penjualan**

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/orders` | semua | Filter `from`, `to`, `payment_method`, `status`, `page`, `limit`. Kasir hanya hari ini. `status=batal` (admin) menampilkan yang dibatalkan |
| GET | `/orders/:code` | semua | Rincian satu penjualan. Kasir hanya hari ini |
| POST | `/orders` | semua | Mencatat penjualan (contoh body di bawah) |
| POST | `/orders/:code/void` | admin | Membatalkan penjualan, `{ reason }` wajib |
| GET | `/transactions` | admin | Satu baris per menu. Filter `from`, `to`, `product_id`, `category`, `payment_method`, `page`, `limit` (maks. 100) |
| GET | `/transactions/export` | admin | CSV format dataset, filter `from`, `to` |

```json
{
  "payment_method": "Cash",
  "cash_received": 50000,
  "date": "2026-11-15",
  "time": "12:40",
  "items": [{ "product_id": 1, "units_sold": 2 }, { "product_id": 2, "units_sold": 3 }]
}
```

`cash_received` hanya untuk `Cash` dan tidak boleh kurang dari total. `date` dan `time` hanya
berlaku untuk admin dan tidak boleh melewati hari ini; untuk kasir waktu diisi server (Asia/Jakarta).
Harga dan total dihitung server. `time` kosong untuk data awal karena dataset tidak punya jam.

**Modal dan pengeluaran** (admin)

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/expenses` | `?from&to`. `meta: { modal: { total, by_category }, pengeluaran: { total, by_category } }` |
| POST | `/expenses` | `{ kind, date, category, for_category?, amount, note? }`. `kind`: `modal` (`Bahan`, `Kemasan`, `Lainnya`; `for_category` = kategori menu, kosong = semua menu) atau `pengeluaran` (`Gaji`, `Listrik`, `Gas`, `Sewa`, `Lainnya`). `amount` > 0 |
| PUT | `/expenses/:id` | Body sama dengan POST |
| DELETE | `/expenses/:id` | Menghapus satu catatan |

**Laporan** (semua menerima `from` dan `to` opsional)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/reports/recap-today` | semua | Rekap tutup kasir: `{ date, revenue, orders, by_payment }` |
| GET | `/reports/summary` | admin | `{ revenue, units_sold, transactions, orders, modal, expenses, gross_profit, net_profit, margin_percent, month_in_progress, estimate, by_category }`. `estimate` = perkiraan modal dan laba kotor untuk hari/minggu `{ modal, gross_profit, modal_basis_month }` atau `null` (laba bersih tidak diperkirakan). `by_category` = `[{ category, revenue, modal, gross_profit }]` |
| GET | `/reports/trend` | admin | `?group=day` atau `month` → `[{ period, revenue, units_sold, transactions, orders }]` |
| GET | `/reports/by-category` | admin | Per kategori |
| GET | `/reports/by-payment` | admin | Per cara bayar |
| GET | `/reports/top-products` | admin | `?limit=5`, menu terlaris |
| GET | `/reports/insights` | admin | Wawasan penjualan (lihat [Bagian Data Science](#wawasan-penjualan-di-aplikasi)) |
| GET | `/reports/stock-forecast` | admin | Prediksi stok (lihat [Prediksi stok](#prediksi-kebutuhan-stok)) |

`transactions` = jumlah baris (satu per menu), `orders` = jumlah penjualan.

**Asisten AI** (admin): `GET`, `POST`, dan `DELETE /ai/chat`, dijelaskan di [Asisten AI](#asisten-ai).

---

## Bagian Data Science

Isi folder `data-science/`:

| File | Keterangan |
|---|---|
| `EDA_Transaksi_Catering_Revisi.ipynb` | Notebook analisis: data wrangling, analisis, temuan, dan rekomendasi |
| `RingkasanEDA.xlsx` | Ringkasan hasil analisis dalam tabel, siap dipakai di Excel atau Power BI. Panduan tiap sheet ada di sheet `Cara_Pakai` |
| `menu_data.csv`, `menu_data.json` | Daftar 55 menu Raja Katsu (kategori, varian, ukuran, harga) dari foto menu. Dipakai notebook untuk mencocokkan nama, kategori, dan harga |
| `Stock_Forecasting_Raja_Katsu.ipynb` | Pelatihan dan perbandingan model prediksi stok, lalu ekspor model terbaik ke ONNX |

### Pertanyaan bisnis

Periode data: 1 Januari 2025 – 31 Oktober 2026 (669 hari, 35.242 transaksi, 55 menu).

1. **Menu apa yang paling banyak terjual?** Original Dimsum Besar (3.794 porsi), Thai Tea Cheese (3.654), Pink Lava Original (3.358).
2. **Menu apa yang menghasilkan uang masuk terbesar?** Original Dimsum Kecil Paket Hemat (Rp33.350.000), Thai Tea Cheese (Rp29.232.000), Pink Lava Original (Rp26.864.000).
3. **Berapa rata-rata uang masuk per hari?** Rp965.857. Jumat–Minggu rata-rata 45% lebih tinggi daripada Senin–Kamis.
4. **Menu apa yang menghasilkan laba kotor terbesar?** Thai Tea Cheese, Pink Lava Original, Original Dimsum Kecil Paket Hemat.

Temuan tambahan dan rekomendasi lengkap ada di bagian akhir notebook EDA.

### Isi `RingkasanEDA.xlsx`

| Sheet | Isi | Menjawab |
|---|---|---|
| `Cara_Pakai` | Panduan pemakaian setiap sheet | – |
| `KPI` | Periode, jumlah transaksi, total uang masuk, rata-rata per hari, margin | SQ 3 |
| `Produk` | Per menu: porsi, uang masuk, laba kotor, margin, peringkat | SQ 1, 2, 4 |
| `Omzet_Harian` | Uang masuk per tanggal | SQ 3 |
| `Omzet_Per_Hari` | Rata-rata uang masuk per hari dalam seminggu | SQ 3 |
| `Bulanan` | Per bulan, dipisah pesanan reguler dan pesanan besar (>10 porsi) | Pendukung |
| `Kategori` | Uang masuk, laba kotor, dan porsi per kategori | Pendukung |
| `Pembayaran` | Jumlah transaksi dan uang masuk per cara bayar | Pendukung |

### Menjalankan ulang notebook

```bash
pip install pandas numpy matplotlib openpyxl jupyter
cp backend/data/TransaksiCateringData_clean.csv data-science/   # notebook butuh file ini di folder yang sama
cd data-science
jupyter notebook EDA_Transaksi_Catering_Revisi.ipynb
```

Sel terakhir membuat ulang `RingkasanEDA.xlsx`.

### Wawasan penjualan di aplikasi

Temuan EDA dihitung ulang dari data terbaru oleh backend (`GET /reports/insights`) dan tampil di
halaman Analisis: rata-rata uang masuk per hari dalam seminggu (hari teramai dan tersepi, Jumat–Minggu
dibanding Senin–Kamis), 3 menu dengan uang masuk terendah, pesanan besar (>10 porsi), dan jumlah
menu yang menghasilkan 80% uang masuk. Wawasan ini juga dikirim ke asisten AI sebagai konteks.

### Catatan data

- Data transaksi berasal dari dataset dummy Kaggle, bukan penjualan asli Raja Katsu. Nama dan harga
  menunya sudah disesuaikan dengan 55 menu asli Raja Katsu (`menu_data`).
- Kolom `Unit_Cost` di dataset adalah **asumsi** 45–60% dari harga jual, jadi laba kotor dan margin
  di analisis adalah perkiraan. Sejak Desember 2026 aplikasi mencatat modal per belanja, sehingga
  laba per menu tidak tersedia untuk data baru; yang tersedia laba kotor per kategori dan laba per bulan.
- Pesanan lebih dari 10 porsi dalam satu transaksi dihitung sebagai pesanan besar.

---

## Bagian Gen AI

AI Service (`ai-service/`) adalah REST API FastAPI dengan dua fungsi: **asisten AI** (Gemini) dan
**prediksi kebutuhan stok** (model ONNX). Keduanya hanya dipanggil oleh backend.

| Endpoint AI Service | Fungsi |
|---|---|
| `GET /health` | `{ "ok": true, "stock_model_loaded": true }` |
| `POST /` | Asisten AI |
| `POST /predict-stock` | Prediksi stok |

Kalau `AI_SERVICE_KEY` diisi, setiap request wajib membawa `Authorization: Bearer <AI_SERVICE_KEY>`
(backend mengirimnya dari `AI_API_KEY`).

### Asisten AI

Membantu admin memahami fitur aplikasi dan menjelaskan laporan penjualan. Bukan layanan pelanggan.

```
Frontend (Asisten.jsx) → Backend POST /api/v1/ai/chat → business_context dari laporan
  → AI Service POST / → Gemini → jawaban disimpan di ai_history → tampil di frontend
```

| Lokasi | Fungsi |
|---|---|
| `frontend/src/components/Asisten.jsx` | Panel chat |
| `backend/src/routes/ai.js` | Login admin, riwayat, meneruskan ke AI Service |
| `backend/src/services/ai-business-context.js` | Mendeteksi pertanyaan bisnis, menentukan periode, menyiapkan data laporan |
| `ai-service/app.py`, `config.py` | Endpoint FastAPI, validasi payload, pemanggilan Gemini |
| `ai-service/prompts/system_prompt.txt` | Aturan dan perilaku asisten |
| `ai-service/prompts/raja_katsu_context.md` | Pengetahuan tentang usaha Raja Katsu |
| `ai-service/prompts/application_context.md` | Pengetahuan tentang fitur dan cara pakai aplikasi |

**Endpoint backend (admin):**

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/ai/chat` | `{ connected, messages: [{ id, role, content, source, created_at }] }`, 50 pesan terakhir |
| POST | `/ai/chat` | `{ question }` (2–500 huruf) → 201 `{ connected, messages: [pertanyaan, jawaban] }` |
| DELETE | `/ai/chat` | Menghapus percakapan admin yang sedang masuk |

**Request backend → AI Service (`POST /`):**

```json
{
  "question": "Gimana penjualan minggu ini?",
  "history": [{ "role": "user", "content": "..." }, { "role": "assistant", "content": "..." }],
  "user": { "role": "admin" },
  "business_context": {
    "data_status": "available",
    "has_sales": true,
    "period": { "label": "7 hari terakhir", "from": "2026-11-19", "to": "2026-11-25", "timezone": "Asia/Jakarta" },
    "summary": {
      "revenue": 1194000, "cost": 700000, "gross_profit": 494000,
      "expenses": 150000, "net_profit": 344000,
      "units_sold": 42, "transaction_lines": 20, "orders": 18, "margin_percent": 41.4,
      "estimate": null
    },
    "top_products": [],
    "by_payment": [],
    "insights": {},
    "stock_forecast": {},
    "sources": ["GET /api/v1/reports/summary", "GET /api/v1/reports/top-products", "GET /api/v1/reports/by-payment", "GET /api/v1/reports/insights"]
  }
}
```

- `history` paling banyak 10 pesan terakhir. `summary.cost` = modal yang dicatat pada periode itu.
  `top_products` = 5 menu terlaris, `insights` = wawasan penjualan (periode pendek diganti 90 hari terakhir).
- `business_context` bernilai `null` untuk pertanyaan yang tidak butuh data. `stock_forecast` hanya
  dikirim untuk pertanyaan soal stok atau prediksi.
- Backend tidak mengirim data pelanggan, transaksi mentah, atau kredensial database. Kalau angka
  tidak ada di `business_context`, asisten harus bilang tidak tahu, bukan mengarang.

**Response:** `{ "answer": "...", "source": "sales_data" }`. `answer` wajib (maks. 4000 huruf),
`source` salah satu dari `business_context`, `sales_data`, `analysis`, `unknown`.

**Penanganan error:**

| Kode | Dari | Arti |
|---|---|---|
| 400 | backend | Pertanyaan tidak valid |
| 422 | AI Service | Payload tidak sesuai skema |
| 502 | backend / AI Service | Gemini atau AI Service gagal, atau jawaban kosong |
| 503 | backend | Layanan AI kena batas pemakaian (429) |
| 504 | backend | AI Service lebih lama dari `AI_TIMEOUT_MS` |

Pertanyaan tetap tersimpan walaupun layanan AI gagal. Selama `AI_API_URL` kosong, `connected`
bernilai `false` dan asisten menjawab bahwa layanannya belum tersambung.

### Prediksi kebutuhan stok

Menyarankan berapa porsi tiap menu perlu disiapkan untuk besok, 7 hari, 14 hari, atau rentang
tanggal tertentu (maks. 31 hari).

- **Model** dilatih tim DS di `data-science/Stock_Forecasting_Raja_Katsu.ipynb` dan disimpan di
  `ai-service/models/stock_model.onnx` + `model_metadata.json`.
- **Backend** (`backend/src/services/stock-forecast.js`) mengambil histori penjualan reguler 90 hari
  terakhir (tidak dibatalkan, `units_sold <= 10`, menu aktif), lalu memanggil `POST /predict-stock`.
  Hasil disimpan sementara 5 menit.
- **AI Service** (`ai-service/forecast.py`) menjalankan model dengan `onnxruntime` pada tingkat
  **per kategori × 7 hari** (24 fitur), lalu membaginya ke proyeksi harian dan per menu,
  ditambah cadangan pengaman (*safety stock*).
- **Frontend** (`frontend/src/components/PrediksiStok.jsx`, di halaman Analisis) menampilkan total
  saran stok, hari terpadat, dan grafik harian; rincian per kategori dan per menu dibuka lewat tombol
  "Lihat rincian".

`GET /api/v1/reports/stock-forecast?from&to` mengembalikan
`{ connected, has_history, summary, daily_totals, by_category, by_product, model_info }`.

Istilah di tampilan: **saran stok** = prediksi model ditambah cadangan pengaman; **tanpa cadangan** =
prediksi murni model; **biasanya terjual** = rata-rata penjualan harian 28 hari terakhir; **belum ada
penjualan** = menu tanpa histori, diberi perkiraan dasar dari kategorinya.

**Perbandingan model** (data latih 26 Feb 2025 – 31 Agu 2026, data uji 1 Sep – 31 Okt 2026, target
per kategori × 7 hari, pesanan reguler):

| Model | Jenis | Bisa ONNX | R² uji | Akurasi kategori 7 hari | Akurasi total 7 hari | MAE | RMSE |
|---|---|---|---|---|---|---|---|
| **Ridge (alpha=300)** | Linear | Ya | 0,9256 | 83,96% | 92,64% | 14,41 | 19,95 |
| HuberRegressor (alpha=10) | Linear | Ya | 0,9253 | 84,00% | 92,64% | 14,37 | 19,98 |
| XGBoost (L2) | Gradient boosting | Ya | 0,9173 | 83,54% | 92,83% | 14,79 | 21,02 |
| LightGBM (L2) | Gradient boosting | Ya | 0,9138 | 83,11% | 92,92% | 15,17 | 21,46 |
| ExtraTrees | Tree ensemble | Ya | 0,9127 | 83,29% | 92,02% | 15,01 | 21,60 |
| PyTorch MLP | Deep learning | Ya | 0,9137 | 82,90% | 90,75% | 15,37 | 21,48 |
| PyTorch LSTM | Deep learning | Tidak | 0,9006 | 82,25% | 89,32% | 15,94 | 23,05 |
| Prophet (mingguan) | Time series klasik | Tidak | 0,9275 | 83,69% | 93,90% | 14,66 | 19,69 |
| Holt-Winters | Time series klasik | Tidak | 0,9269 | 83,61% | 93,93% | 14,73 | 19,77 |
| SARIMAX | Time series klasik | Tidak | 0,8989 | 81,13% | 91,80% | 16,95 | 23,24 |
| Rata-rata 4 minggu | Pembanding dasar | Tidak | 0,9287 | 84,42% | 93,66% | 14,00 | 19,53 |

Tabel lengkap (18 model) ada di `ai-service/models/model_metadata.json` (`benchmark_table`).
Model terpilih yang dipakai aplikasi, Ridge (alpha=300), pada evaluasi akhir: R² 0,9218,
R² mingguan 0,9197, akurasi kategori 7 hari 83,59%, akurasi total 7 hari 91,89%, MAE 14,74,
RMSE 20,44. Selisih hasil ONNX dengan model aslinya maksimal 3,05×10⁻⁵.

---

## Deploy (free tier)

| Bagian | Layanan | Catatan |
|---|---|---|
| Database | Neon | Salin connection string ke `DATABASE_URL`, `DATABASE_SSL=true` |
| AI Service | Render (Web Service) | Root `ai-service`, runtime Python, build `pip install -r requirements.txt`, start `uvicorn app:app --host 0.0.0.0 --port $PORT`, health check `/health` (pastikan `stock_model_loaded: true` dan folder `models/` ikut ter-deploy). Isi `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_SERVICE_KEY` |
| Backend | Render (Web Service) | Root `backend`, build `npm install`, start `npm start`, health check `/api/v1/health`. Isi variabel sesuai `backend/.env.example`; `AI_API_URL` = alamat AI Service, `AI_API_KEY` = sama dengan `AI_SERVICE_KEY`, `AI_TIMEOUT_MS=60000` |
| Frontend | Netlify | Base directory `frontend`, build `npm run build`, publish `dist`, `VITE_API_URL` = alamat backend + `/api/v1` |

Setelah frontend punya alamat, isi `CORS_ORIGIN` di backend dengan alamat itu. Layanan gratis Render
tidur setelah sekitar 15 menit tidak dipakai, jadi permintaan pertama bisa butuh sekitar satu menit.

Contoh semua variabel ada di `backend/.env.example`, `frontend/.env.example`, dan
`ai-service/.env.example`. Nilai asli (password database, API key, JWT secret) hanya diisi di
pengaturan layanan hosting, **tidak pernah di repository**.

## Sumber data dan pustaka

**Data**

- Transaksi: "Dataset Penjualan Dummy" (Kaggle),
  https://www.kaggle.com/datasets/hafidzunalimaljazari/dataset-penjualan-dummy, disimpan sebagai
  `backend/data/TransaksiCateringData_clean.csv` (35.242 transaksi, 1 Jan 2025 – 31 Okt 2026). Ini
  **data dummy**, bukan penjualan asli Raja Katsu.
- Menu: 55 menu asli Raja Katsu dari foto menu (`data-science/menu_data.csv`).

**API dan pustaka utama**

- Frontend: React, Vite, Tailwind CSS, Axios, React Router, react-hot-toast
- Backend: Express, node-postgres (`pg`), Joi, jsonwebtoken, bcryptjs, csv-parse
- AI Service: FastAPI, Uvicorn, Pydantic, Google Gen AI SDK (Gemini API), ONNX Runtime, NumPy
- Data Science: pandas, NumPy, Matplotlib, scikit-learn, XGBoost, LightGBM, CatBoost, PyTorch, Prophet, statsmodels, skl2onnx, onnxmltools
