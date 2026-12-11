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
- halaman Analisis (khusus admin) berisi prediksi kebutuhan stok, wawasan penjualan, dan laba kotor per kategori; Beranda hanya berisi ringkasan harian
- wawasan penjualan dari hasil analisis tim Data Science
- prediksi kebutuhan stok pesanan reguler (<= 10 porsi) menggunakan model ONNX Per Kategori x 7 Hari yang didisagregasi ke tampilan harian dan per menu, lengkap dengan grafik proyeksi dan filter rentang tanggal (khusus admin)

Modal dicatat per belanja, bukan per porsi, sehingga laba tidak dihitung per menu.
Laba bersih hanya dihitung per bulan, karena gaji, sewa, listrik, dan gas dibayar bulanan.
Untuk hari dan minggu, dashboard hanya menampilkan perkiraan laba kotor: modal diperkirakan dari pola
bulan sebelumnya yang sudah selesai dan punya penjualan minimal 7 hari.

## Riwayat Transaksi

Transaksi yang dibatalkan tidak dihapus.
Admin harus memberikan alasan pembatalan.
