import { useAuth } from '../lib/auth';
import { PageHeader } from '../components/ui';

const UMUM = [
  {
    judul: 'Mencatat penjualan',
    langkah: [
      'Buka Catat Penjualan, lalu tekan Tambah pada menu yang dibeli. Tekan + untuk menambah jumlahnya.',
      'Cek pesanan. Di HP, tekan Lihat pesanan di bagian bawah.',
      'Pilih cara bayar: Tunai, QRIS, atau Transfer.',
      'Kalau Tunai, isi uang yang diterima. Kembalian dihitung otomatis.',
      'Tekan Simpan penjualan. Muncul cap Tersimpan di slip kalau sudah tersimpan.',
    ],
  },
  {
    judul: 'Membetulkan penjualan yang salah catat',
    langkah: [
      'Penjualan tidak bisa dihapus. Yang salah catat dibatalkan oleh admin.',
      'Kasir: laporkan ke admin penjualan mana yang salah (sebutkan jamnya), lalu catat ulang yang benar.',
      'Admin: buka Riwayat, tekan penjualannya, tekan Batalkan penjualan, lalu isi alasannya.',
      'Penjualan yang dibatalkan tidak dihitung di laporan, tapi tetap bisa dilihat di Riwayat bagian Dibatalkan.',
    ],
  },
];

const KASIR = [
  {
    judul: 'Tutup kasir',
    langkah: [
      'Buka Riwayat Hari Ini.',
      'Lihat slip Tutup kasir. Angka Tunai adalah uang yang seharusnya ada di laci.',
      'Angka QRIS dan Transfer adalah uang yang masuk ke rekening.',
    ],
  },
];

const ADMIN = [
  {
    judul: 'Membaca Beranda',
    langkah: [
      'Pilih Hari, Minggu, atau Bulan, lalu pilih tanggalnya.',
      'Uang masuk adalah total penjualan.',
      'Laba kotor adalah uang masuk dikurangi modal (belanja bahan dan kemasan). Laba bersih adalah laba kotor dikurangi biaya operasional (gaji, listrik, gas, sewa).',
      'Laba bersih dihitung per bulan, karena gaji, sewa, listrik, dan gas dibayar bulanan. Pilih Bulan untuk melihatnya dari catatan asli.',
      'Di Hari dan Minggu hanya ada perkiraan laba kotor: modal diperkirakan dari pola bulan sebelumnya yang datanya cukup, karena belanja tidak dicatat setiap hari.',
      'Garis berwarna di bawah uang masuk menunjukkan berapa yang tunai dan berapa yang masuk rekening.',
    ],
  },
  {
    judul: 'Membaca Analisis',
    langkah: [
      'Buka Analisis. Isinya untuk perencanaan, dan tiap bagian punya periodenya sendiri, terpisah dari tanggal di Beranda.',
      'Prediksi kebutuhan stok menyarankan berapa porsi yang perlu disiapkan untuk besok, 7 hari, atau 14 hari ke depan. Angkanya sudah termasuk cadangan. Tekan Lihat rincian untuk melihat per kategori dan per menu.',
      'Wawasan penjualan menunjukkan hari yang paling ramai dan sepi, menu yang kurang laku, dan pesanan besar.',
      'Laba kotor per kategori menunjukkan kategori menu mana yang paling menguntungkan dalam satu bulan.',
    ],
  },
  {
    judul: 'Mencatat pengeluaran',
    langkah: [
      'Buka Riwayat, pilih tab Pengeluaran, lalu tekan Catat pengeluaran.',
      'Isi tanggal, pilih jenisnya, lalu isi jumlahnya.',
      'Bahan dan Kemasan dihitung sebagai modal (mengurangi laba kotor). Gaji, Listrik, Gas, Sewa, dan Lainnya dihitung sebagai biaya operasional (mengurangi laba bersih).',
      'Untuk Bahan dan Kemasan, boleh pilih untuk kategori menu apa (misalnya Minuman), atau biarkan Semua menu.',
      'Belanja boleh dicatat setiap kali belanja. Gaji dan sewa boleh dicatat sekali sebulan dengan totalnya. Salah isi? Tekan barisnya untuk mengubah atau menghapus.',
    ],
  },
  {
    judul: 'Mengatur menu dan harga',
    langkah: [
      'Buka Menu & Harga, tekan Tambah Menu atau Ubah.',
      'Isi nama, kategori, dan harga jual. Modal tidak diisi di sini, tapi dicatat per belanja di Riwayat, tab Pengeluaran.',
      'Menu yang sedang tidak dijual: tekan Ubah, lalu matikan Sedang dijual. Menu yang tidak dijual lagi bisa dihapus.',
      'Mengubah harga atau menghapus menu tidak mengubah penjualan yang sudah tercatat.',
      'Menu yang sering dibeli bisa disematkan: di Catat Penjualan, tekan ikon pin di pojok kiri atas kartu menu. Menu itu tampil paling depan, juga di layar kasir.',
    ],
  },
  {
    judul: 'Mengatur akun kasir',
    langkah: [
      'Buka Pengguna, tekan Tambah Pengguna, lalu pilih peran Kasir.',
      'Beri tahu nama pengguna dan kata sandinya ke kasir.',
      'Kasir lupa kata sandi? Tekan Ubah, lalu isi Kata sandi baru.',
      'Kasir sudah tidak bekerja? Tekan Ubah, lalu matikan Akun aktif.',
    ],
  },
];

export default function Bantuan() {
  const { user } = useAuth();
  const panduan = [...UMUM, ...(user.role === 'admin' ? ADMIN : KASIR)];
  return (
    <>
      <PageHeader title="Bantuan" subtitle="Panduan singkat memakai aplikasi." />
      <div className="grid gap-4 md:grid-cols-2">
        {panduan.map((p) => (
          <section key={p.judul} className="card p-5">
            <h2 className="mb-3 font-display text-lg font-black">{p.judul}</h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
              {p.langkah.map((l) => <li key={l}>{l}</li>)}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
