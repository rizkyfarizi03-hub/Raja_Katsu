# Kontrak API & Format Data — Raja Katsu

Dokumen ini jadi pegangan bersama tim Full-Stack, Data Science, dan AI Engineer.
Status: **draft dari tim FS, perlu disepakati tim DS dan AE sebelum pengembangan lanjut.**

## 1. Format data transaksi

Aplikasi menyimpan dan mengekspor transaksi dengan kolom yang sama persis dengan dataset
`TransaksiCateringData_clean.csv`. Model atau analisis yang dibuat dari dataset bisa langsung
dipakai untuk data baru dari aplikasi.

| Kolom CSV | Kolom database | Tipe | Aturan |
|---|---|---|---|
| `Transaction_ID` | `transactions.transaction_code` | teks | `TRX-YYYYMMDD-NNNN`, nomor urut per hari, unik |
| `Date` | `transactions.date` | tanggal | `YYYY-MM-DD` |
| `Product_Name` | `products.name` | teks | unik di antara produk yang belum dihapus |
| `Category` | `products.category` | teks | |
| `Units_Sold` | `transactions.units_sold` | bilangan bulat | minimal 1 |
| `Unit_Price` | `transactions.unit_price` | rupiah | harga jual saat transaksi |
| `Revenue` | `transactions.revenue` | rupiah | selalu `Units_Sold × Unit_Price` |
| `Payment_Method` | `transactions.payment_method` | teks | `Cash`, `QRIS`, atau `Transfer` |
| `Unit_Cost` | `transactions.unit_cost` | rupiah | modal produk saat transaksi |

Catatan:

- Satu baris = satu produk dalam satu penjualan. Penjualan berisi 3 produk menjadi 3 baris.
- Kolom tambahan di database yang tidak ikut diekspor: `order_code` (pengelompok pesanan),
  `sold_time` (jam), `cash_received` (uang diterima), `created_by` (pencatat), serta
  `voided_at`, `voided_by`, `void_reason` (pembatalan). Baris yang dibatalkan tidak diekspor.
- Modal dicatat per belanja di tabel `expenses` (bukan per porsi). Laba kotor = uang masuk − modal,
  laba bersih = laba kotor − biaya operasional; lihat `GET /reports/summary`. `Unit_Cost` di CSV: lihat bagian Modal dan pengeluaran.
- Di database, nilai rupiah disimpan sebagai bilangan bulat. Di CSV ekspor ditulis `8000.0`
  supaya sama dengan dataset.
- Harga dan modal disalin ke transaksi saat disimpan. Mengubah harga produk tidak mengubah
  transaksi lama.
- Data awal di database berasal dari dataset dummy (Kaggle, "Dataset Penjualan Dummy").
  Nama produknya belum menu Raja Katsu.

### Mengambil data terbaru dari aplikasi (untuk DS/AE)

```
GET /api/v1/transactions/export?from=2026-01-01&to=2026-12-31
Authorization: Bearer <token>
```

Hasilnya file CSV dengan header:

```
Transaction_ID,Date,Product_Name,Category,Units_Sold,Unit_Price,Revenue,Payment_Method,Unit_Cost
```

`from` dan `to` opsional. Tanpa keduanya, semua transaksi diekspor.

## 2. Aturan umum API

- Base URL: `/api/v1`
- Semua endpoint selain `/health` dan `/auth/login` butuh header `Authorization: Bearer <token>`.
- Request dan response berformat JSON (kecuali ekspor CSV).

Response berhasil:

```json
{ "status": "success", "message": "opsional", "data": {}, "meta": {} }
```

Response gagal:

```json
{
  "status": "error",
  "message": "Data yang dikirim belum sesuai.",
  "errors": [{ "field": "items.0.units_sold", "message": "Jumlah minimal 1." }]
}
```

| Kode | Arti |
|---|---|
| 200 | Berhasil |
| 201 | Data berhasil dibuat |
| 400 | Data yang dikirim tidak valid (lihat `errors`) |
| 401 | Belum login, sesi habis, atau akun dinonaktifkan |
| 403 | Peran tidak berhak (misalnya kasir membuka laporan) |
| 404 | Data tidak ditemukan |
| 409 | Data bentrok (misalnya nama produk sudah ada) |
| 500 | Kesalahan server |

## 3. Daftar endpoint

Ada dua peran: **admin** (semua fitur) dan **kasir** (catat penjualan dan riwayat hari ini,
tanpa melihat modal dan laba). Kolom "Peran" menunjukkan siapa yang boleh memanggil endpoint.
Permintaan dari peran yang tidak berhak dijawab `403`.

### Auth

| Method | Endpoint | Peran | Body | Hasil |
|---|---|---|---|---|
| POST | `/auth/login` | semua | `{ username, password }` | `{ token, user: { id, username, name, role } }` |
| GET | `/auth/me` | semua | | `{ id, username, name, role }` |

Akun yang dinonaktifkan langsung tidak bisa dipakai, termasuk token yang masih berlaku.

### Pengguna

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/users` | admin | Daftar akun |
| POST | `/users` | admin | `{ name, username, password, role }` |
| PUT | `/users/:id` | admin | `{ name, username, role, is_active, password? }`. Kata sandi hanya diganti kalau `password` diisi |

Tidak ada pendaftaran sendiri. Admin tidak bisa menonaktifkan atau mengubah peran akunnya sendiri.

### Produk (menu)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| PUT | `/products/:id/pin` | admin | Body `{ pinned: true/false }`. Menu yang disematkan tampil paling depan di `GET /products` (field `pinned`) untuk semua pengguna |
| GET | `/products` | semua | Menu aktif. `?all=true` ikut menampilkan yang nonaktif. Untuk kasir, `unit_cost` tidak dikirim |
| GET | `/products/:id/photo` | tanpa login | Gambar foto menu (dipakai tag `<img>`). `404` kalau menu belum punya foto |
| POST | `/products` | admin | `{ name, category, unit_price, unit_cost, photo? }` |
| PUT | `/products/:id` | admin | Body sama, ditambah `is_active` (opsional) |
| DELETE | `/products/:id` | admin | Menghapus menu. Kalau sudah punya penjualan, menunya disembunyikan dan penjualan lamanya tetap terhitung |

Objek produk:

```json
{ "id": 1, "name": "Pink Lava Original", "category": "Pop Ice", "unit_price": 8000, "unit_cost": 3550, "is_active": true, "photo_version": 1794808645 }
```

Foto: `photo` di body berisi data URL (`data:image/jpeg;base64,...`, maksimal 400 KB). Tidak dikirim =
foto tidak diubah, `null` = foto dihapus. `photo_version` kosong (`null`) kalau menu belum punya
foto; nilainya berubah setiap foto diganti dan dipakai sebagai `?v=` di alamat foto.

### Pesanan (penjualan)

Satu pesanan = satu kali penjualan, bisa berisi beberapa menu. Di database tiap menu tetap
satu baris di `transactions` (sama seperti dataset), dan baris-baris satu pesanan memakai
`order_code` yang sama. `order_code` = `Transaction_ID` baris pertamanya.

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/orders` | semua | Filter: `from`, `to`, `payment_method`, `status`, `page`, `limit`. Kasir selalu hanya hari ini. `status=batal` (khusus admin) menampilkan yang dibatalkan |
| GET | `/orders/:code` | semua | Rincian satu pesanan. Kasir hanya pesanan hari ini |
| POST | `/orders` | semua | Mencatat penjualan |
| POST | `/orders/:code/void` | admin | Membatalkan pesanan. Body `{ reason }` wajib diisi |

Body `POST /orders`:

```json
{
  "payment_method": "Cash",
  "cash_received": 50000,
  "date": "2026-11-15",
  "time": "12:40",
  "items": [
    { "product_id": 1, "units_sold": 2 },
    { "product_id": 2, "units_sold": 3 }
  ]
}
```

- `cash_received` opsional, hanya dipakai kalau `payment_method` = `Cash`, dan tidak boleh kurang dari total.
- `date` dan `time` hanya berlaku untuk admin dan tidak boleh melewati hari ini. Untuk kasir,
  waktu selalu diisi server dengan waktu sekarang (Asia/Jakarta).
- Harga, modal, dan total dihitung server dari data menu.

Objek pesanan:

```json
{
  "order_code": "TRX-20261116-0001", "date": "2026-11-16", "time": "12:40",
  "payment_method": "Cash", "cash_received": 50000, "change": 37000,
  "units_sold": 3, "total": 13000,
  "summary": "Mentai Dimsum Kecil ×2, Thai Tea Cheese ×1",
  "created_by": 2, "created_by_name": "Siti",
  "items": [
    { "id": 141008, "transaction_code": "TRX-20261116-0001", "product_id": 2, "product_name": "Mentai Dimsum Kecil",
      "category": "Dimsum", "units_sold": 2, "unit_price": 2500, "revenue": 5000 }
  ]
}
```

Tidak ada endpoint hapus. Pesanan yang salah catat **dibatalkan** oleh admin: barisnya tetap
tersimpan dengan `voided_at`, `voided_by_name`, dan `void_reason`, tapi tidak ikut dihitung di
daftar biasa, di laporan, maupun di ekspor CSV. Ini supaya selalu ada jejak dan kasir tidak bisa
menghilangkan penjualan yang sudah dicatat.

`time` kosong (`null`) untuk data awal dari dataset, karena dataset tidak punya jam.
`items` hanya ada di rincian dan hasil `POST`, tidak di daftar.

### Transaksi per baris (format dataset)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/transactions` | admin | Satu baris per menu. Filter: `from`, `to`, `product_id`, `category`, `payment_method`, `page`, `limit` (maks 100) |
| GET | `/transactions/export` | admin | CSV format dataset. Filter: `from`, `to` |

### Laporan

Semua menerima `from` dan `to` (opsional).

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/reports/recap-today` | semua | Rekap hari ini untuk tutup kasir: `{ date, revenue, orders, by_payment: [{ payment_method, revenue, orders }] }` |
| GET | `/reports/summary` | admin | `{ revenue, units_sold, transactions, orders, modal, expenses, gross_profit, net_profit, margin_percent, month_in_progress, estimate, by_category }`. `modal` = belanja yang dicatat, `gross_profit = revenue - modal`, `net_profit = gross_profit - expenses`. `estimate` = perkiraan memakai rasio modal/pengeluaran per bulan (untuk hari/minggu): `{ modal, expenses, gross_profit, net_profit, modal_basis_month, expenses_basis_month }` atau `null`. `by_category` = laba kotor per kategori menu `[{ category, revenue, modal, gross_profit }]` |
| GET | `/reports/export` | admin | `?from&to`. File Excel (.xlsx) berisi sheet Ringkasan, Per hari, Per menu, Per cara bayar, Pengeluaran |
| GET | `/reports/trend` | admin | `?group=day` atau `month`. Daftar `{ period, revenue, units_sold, transactions, orders }` |
| GET | `/reports/by-category` | admin | Per kategori |
| GET | `/reports/by-payment` | admin | Per cara bayar |
| GET | `/reports/top-products` | admin | `?limit=5`. Menu terlaris menurut jumlah terjual |
| GET | `/reports/insights` | admin | `?from&to`. Wawasan penjualan dari analisis tim DS: rata-rata uang masuk per hari dalam seminggu (`by_weekday`, `busiest_day`, `quietest_day`, `weekend_vs_weekday` Jumat–Minggu vs Senin–Kamis), 3 menu uang masuk terendah (`lowest_products`), pesanan besar >10 porsi (`bulk_orders`), jumlah menu penghasil 80% uang masuk (`concentration`). Ikut dikirim ke asisten AI sebagai `business_context.insights` |
| GET | `/reports/stock-forecast` | admin | `?from&to` (opsional, default besok s.d. +6 hari, maks 31 hari). Prediksi kebutuhan stok pesanan reguler (`<= 10` porsi) menggunakan model ONNX Per Kategori × 7 Hari di `ai-service` (`POST /predict-stock`), lalu didisagregasi ke proyeksi harian dan per menu; mengembalikan `{ connected, has_history, summary, daily_totals, by_category, by_product, model_info }` |

`transactions` = jumlah baris (satu per menu), `orders` = jumlah pesanan.

### Modal dan pengeluaran (khusus admin)

Modal dicatat per belanja (bukan per porsi). Kolom `unit_cost` di transaksi baru diisi 0.

| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/expenses` | admin | `?from&to`. Daftar catatan terbaru dulu. `meta: { modal: { total, by_category }, pengeluaran: { total, by_category } }` |
| POST | `/expenses` | admin | Body `{ kind, date, category, for_category?, amount, note? }`. `kind`: `modal` (category `Bahan`, `Kemasan`, `Lainnya`; `for_category` = kategori menu, kosong = semua menu) atau `pengeluaran` (category `Gaji`, `Listrik`, `Gas`, `Sewa`, `Lainnya`). `amount` > 0 |
| PUT | `/expenses/:id` | admin | Body sama dengan POST |
| DELETE | `/expenses/:id` | admin | Menghapus satu catatan |

`GET /transactions/export`: kolom `Unit_Cost` berisi modal per porsi kalau tercatat (data awal). Untuk penjualan baru diisi perkiraan = harga jual x (modal bulan itu / uang masuk bulan itu), atau 0 kalau bulan itu belum ada catatan modal.

### Asisten AI (khusus admin)

Frontend tidak memanggil layanan AI langsung. Semua lewat backend aplikasi, dan setiap pesan disimpan
di tabel `ai_history` (kolom `user_id`, `role` = `user`/`assistant`, `content`, `source`, `created_at`).

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/ai/chat` | admin | `{ connected, messages: [{ id, role, content, source, created_at }] }`, 50 pesan terakhir |
| POST | `/ai/chat` | admin | Body `{ question }` (2–500 huruf). Response 201: `{ connected, messages: [pertanyaan, jawaban] }` |
| DELETE | `/ai/chat` | admin | Menghapus percakapan admin yang sedang masuk |

`connected` bernilai `false` selama `AI_API_URL` di `backend/.env` kosong. Saat itu asisten menjawab
bahwa layanannya belum tersambung, supaya tampilan tetap bisa dicoba.

Kode error untuk frontend: `400` pertanyaan tidak valid, `502` layanan AI error atau jawabannya kosong,
`503` layanan AI kena batas pemakaian (status 429 dari layanan AI), `504` layanan AI lebih lama dari `AI_TIMEOUT_MS`.
Pertanyaan tetap tersimpan walaupun layanan AI gagal menjawab.

#### Yang harus disediakan tim AE (layanan FastAPI/Flask)

Backend aplikasi mengirim `POST` ke alamat di `AI_API_URL`, dengan header `Authorization: Bearer <AI_API_KEY>`
kalau `AI_API_KEY` diisi.

Request:

```json
{
  "question": "Gimana penjualan minggu ini?",
  "history": [
    { "role": "user", "content": "pertanyaan sebelumnya" },
    { "role": "assistant", "content": "jawaban sebelumnya" }
  ],
  "user": { "role": "admin" },
  "business_context": {
    "data_status": "available",
    "has_sales": true,
    "period": {
      "label": "7 hari terakhir",
      "from": "2026-11-19",
      "to": "2026-11-25",
      "timezone": "Asia/Jakarta"
    },
    "summary": {
      "revenue": 1194000,
      "cost": 700000,
      "gross_profit": 494000,
      "units_sold": 42,
      "transaction_lines": 20,
      "orders": 18,
      "margin_percent": 41.4
    },
    "top_products": [],
    "by_payment": [],
    "sources": ["GET /api/v1/reports/summary"]
  }
}
```

`history` berisi paling banyak 10 pesan terakhir, urut dari yang lama.
`business_context` berisi agregat laporan yang disiapkan backend untuk pertanyaan bisnis; nilainya `null`
untuk pertanyaan yang tidak meminta data aktual. Backend tidak mengirim data pelanggan atau transaksi mentah.
AI Service hanya memakai context yang dikirim dan tidak mengakses database atau endpoint backend.

Response yang diharapkan (status 200):

```json
{ "answer": "Omzet 7 hari terakhir adalah Rp1.194.000 ...", "source": "sales_data" }
```

`answer` wajib diisi (teks biasa, maksimal 4000 huruf). `source` berisi salah satu nilai `business_context`, `sales_data`, `analysis`, atau `unknown`. Kalau sedang kena batas
pemakaian API, balas dengan status `429`. Backend Raja Katsu menyiapkan agregat dari laporan dan mengirimkannya
melalui `business_context`; AI Service tidak mengambil data dari CSV, endpoint backend, atau database.

## 4. Hal yang masih perlu disepakati dengan DS dan AE

Bagian ini mencatat kebutuhan lintas tim yang masih perlu dibahas:

| Kebutuhan | Usulan | Pertanyaan untuk tim |
|---|---|---|
| Hasil DS tampil di aplikasi | `GET /api/v1/insights/...` (backend meneruskan ke layanan DS) | Bentuknya dasbor, prediksi, atau rekomendasi? Format response-nya apa? |
| Riwayat Gen AI | Sudah ada tabel `ai_history` | Perlu kolom tambahan (misalnya nama model atau lama menjawab)? |
| Nama produk | Ganti ke menu Raja Katsu atau tetap data dummy | Siapa yang menyiapkan daftar menu, harga, dan modalnya? |
