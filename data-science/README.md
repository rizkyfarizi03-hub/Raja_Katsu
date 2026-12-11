# Data Science – Analisis Penjualan Raja Katsu

Hasil analisis data (EDA) oleh tim Data Science ABK Capstone:

- **Hariz Hussain** (DS)
- **Fadillah Rasyidin Frediant** (DS)

## Isi folder

| File | Keterangan |
|---|---|
| `EDA_Transaksi_Catering_Revisi.ipynb` | Notebook analisis: data wrangling, analisis, temuan, dan rekomendasi |
| `RingkasanEDA.xlsx` | Ringkasan hasil analisis dalam bentuk tabel, siap dipakai di Excel atau Power BI. Panduan tiap sheet ada di sheet `Cara_Pakai` |
| `menu_data.csv`, `menu_data.json` | Daftar 55 menu Raja Katsu (kategori, varian, ukuran, harga) dari foto menu. Dipakai notebook untuk mencocokkan nama, kategori, dan harga di data transaksi |
| `Stock_Forecasting_Raja_Katsu.ipynb` | Notebook pelatihan, benchmark lintas keluarga model (Classical TS, Linear/Ridge, Tree Ensemble, Deep Learning), dan ekspor model terbaik ke ONNX untuk prediksi stok Per Kategori × 7 Hari |

## Pertanyaan bisnis (smart question)

Periode data: 1 Januari 2025 – 31 Oktober 2026 (669 hari, 35.242 transaksi, 55 produk).

1. **Produk apa yang paling banyak terjual?** Original Dimsum Besar (3.794 porsi), Thai Tea Cheese (3.654), Pink Lava Original (3.358).
2. **Produk apa yang menghasilkan omzet terbesar?** Original Dimsum Kecil Paket Hemat (Rp33.350.000), Thai Tea Cheese (Rp29.232.000), Pink Lava Original (Rp26.864.000).
3. **Berapa rata-rata omzet per hari?** Rp965.857. Jumat–Minggu rata-rata 45% lebih tinggi daripada Senin–Kamis.
4. **Produk apa yang menghasilkan laba kotor terbesar?** Thai Tea Cheese, Pink Lava Original, Original Dimsum Kecil Paket Hemat.

Temuan tambahan dan rekomendasi lengkap ada di bagian akhir notebook.

## Isi `RingkasanEDA.xlsx`

| Sheet | Isi | Menjawab |
|---|---|---|
| `Cara_Pakai` | Panduan pemakaian setiap sheet | – |
| `KPI` | Angka utama: periode, jumlah transaksi, total omzet, rata-rata omzet per hari, margin | SQ 3 |
| `Produk` | Per produk: porsi, omzet, laba kotor, margin, peringkat | SQ 1, 2, 4 |
| `Omzet_Harian` | Omzet per tanggal | SQ 3 |
| `Omzet_Per_Hari` | Rata-rata omzet per hari dalam seminggu | SQ 3 |
| `Bulanan` | Omzet per bulan, dipisah pesanan reguler dan pesanan besar (>10 porsi) | Pendukung |
| `Kategori` | Omzet, laba kotor, dan porsi per kategori | Pendukung |
| `Pembayaran` | Jumlah transaksi dan omzet per cara bayar | Pendukung |

## Cara menjalankan ulang notebook

1. Siapkan Python 3 beserta paket berikut:

   ```bash
   pip install pandas numpy matplotlib openpyxl jupyter
   ```

2. Notebook membutuhkan dua file data di folder yang sama dengan notebook:
   - `TransaksiCateringData_clean.csv` – salin dari `backend/data/TransaksiCateringData_clean.csv`
   - `menu_data.csv` – sudah ada di folder ini

3. Buka notebook lalu jalankan semua sel:

   ```bash
   cd data-science
   jupyter notebook EDA_Transaksi_Catering_Revisi.ipynb
   ```

   Sel terakhir akan membuat ulang file `RingkasanEDA.xlsx`.

## Model Prediksi Stok (ONNX)

Notebook `Stock_Forecasting_Raja_Katsu.ipynb` melatih model prediksi kebutuhan stok khusus pesanan reguler (`Units_Sold <= 10`) pada target **Per Kategori × 7 Hari** menggunakan 24 fitur (`category_7d_24`) tanpa kebocoran fitur:

- **Periode data**: latih `2025-02-26..2026-08-31`, uji `2026-09-01..2026-10-31`.
- **Pemenang ONNX**: `Ridge (alpha=300.0)` dengan metrik uji `Test R² = 0.9218`, `Weekly R² = 0.9197`, `Cat 7d Acc = 83.59%`, `Total 7d Acc = 91.89%`, `MAE = 14.74`, `RMSE = 20.44`, dan selisih konversi ONNX `onnx_max_abs_diff = 3.052e-05`.
- **Artefak untuk produksi**: hasil ekspor `stock_model.onnx` dan `model_metadata.json` disimpan ke `ai-service/models/` untuk dijalankan oleh `ai-service/forecast.py` (disagregasi ke proyeksi harian dan per menu).

## Catatan

- Data transaksi berasal dari dataset dummy Kaggle ([dataset-penjualan-dummy](https://www.kaggle.com/datasets/hafidzunalimaljazari/dataset-penjualan-dummy)), bukan data penjualan asli Raja Katsu. 
- Kolom `Unit_Cost` (modal per produk) adalah **asumsi** sebesar 45–60% dari harga jual, sehingga angka laba kotor dan margin merupakan perkiraan. Peringkat laba kotor perlu dicek ulang setelah modal asli dari Raja Katsu tersedia.
- Pesanan dengan lebih dari 10 porsi dalam satu transaksi dihitung sebagai pesanan besar.
- Analisis ini memakai dataset 1 Jan 2025 – 31 Okt 2026 dengan Unit_Cost asumsi (45–60% harga jual). Sejak Desember 2026 aplikasi mencatat modal per belanja, bukan per porsi, sehingga laba per produk tidak tersedia untuk data baru. Untuk data baru, aplikasi menghitung laba kotor per kategori menu dan laba total per bulan.
