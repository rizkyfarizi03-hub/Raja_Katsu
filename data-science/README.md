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

## Catatan

- Data transaksi berasal dari dataset dummy Kaggle ([dataset-penjualan-dummy](https://www.kaggle.com/datasets/hafidzunalimaljazari/dataset-penjualan-dummy)), bukan data penjualan asli Raja Katsu. 
- Kolom `Unit_Cost` (modal per produk) adalah **asumsi** sebesar 45–60% dari harga jual, sehingga angka laba kotor dan margin merupakan perkiraan. Peringkat laba kotor perlu dicek ulang setelah modal asli dari Raja Katsu tersedia.
- Pesanan dengan lebih dari 10 porsi dalam satu transaksi dihitung sebagai pesanan besar.
- Analisis ini memakai dataset 1 Jan 2025 – 31 Okt 2026 dengan Unit_Cost asumsi (45–60% harga jual). Sejak Desember 2026 aplikasi mencatat modal per belanja, bukan per porsi, sehingga laba per produk tidak tersedia untuk data baru. Untuk data baru, aplikasi menghitung laba kotor per kategori menu dan laba total per bulan.
