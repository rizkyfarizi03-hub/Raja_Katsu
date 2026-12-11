# Application Context Raja Katsu

## Role Pengguna

Admin:
- Mengelola produk dan harga.
- Melihat laporan.
- Membatalkan transaksi dengan alasan.
- Mengelola pengguna.

Kasir:
- Mencatat penjualan.
- Tidak dapat melihat laporan bisnis tertentu.

## Pencatatan Penjualan

Alur:
1. Pilih produk.
2. Cek pesanan.
3. Simpan transaksi.
4. Sistem mencatat pembayaran dan transaksi.

## Dashboard

Dashboard menampilkan:
- uang masuk (omzet)
- modal, yaitu belanja bahan dan kemasan yang dicatat di Riwayat, tab Pengeluaran
- laba kotor = uang masuk - modal
- pengeluaran operasional (gaji, listrik, gas, sewa) yang dicatat di Riwayat, tab Pengeluaran
- laba bersih = laba kotor - pengeluaran
- rekap metode pembayaran
- produk terlaris
- wawasan penjualan dari hasil analisis tim Data Science
- prediksi kebutuhan stok pesanan reguler (<= 10 porsi) menggunakan model ONNX Per Kategori x 7 Hari yang didisagregasi ke tampilan harian dan per menu, lengkap dengan grafik proyeksi dan filter rentang tanggal (khusus admin)

Modal dicatat per belanja, bukan per porsi, sehingga laba tidak dihitung per menu.
Laba paling tepat dilihat per bulan. Untuk hari dan minggu, dashboard menampilkan perkiraan laba
memakai rasio modal dan pengeluaran per bulan.
Admin bisa mengunduh laporan Excel dari dashboard.

## Riwayat Transaksi

Transaksi yang dibatalkan tidak dihapus.
Admin harus memberikan alasan pembatalan.
