// Mengubah modal per porsi dari data contoh (dataset dummy) menjadi catatan Modal per bulan,
// lalu mengisi contoh pengeluaran (gaji, sewa, listrik, gas) untuk 3 bulan terakhir yang penjualannya cukup
// (minimal 7 hari ada penjualan), supaya bulan uji coba tidak ikut diberi gaji dan sewa sebulan penuh.
// Hanya untuk data contoh/demo. Bulan berjalan tidak diisi supaya tidak bercampur dengan catatan asli.
// Aman dijalankan ulang: bulan yang sudah punya modal/pengeluaran dilewati.
//   npm run db:contoh
import { pool } from '../src/db.js';

const CONTOH_PENGELUARAN = [
  ['Gaji', 3000000, 'Data contoh: gaji 2 karyawan'],
  ['Sewa', 1500000, 'Data contoh: sewa tempat'],
  ['Listrik', 400000, 'Data contoh'],
  ['Gas', 300000, 'Data contoh'],
];

const client = await pool.connect();
try {
  await client.query('BEGIN');
  const { rows: [{ bulan_ini }] } = await client.query(
    "SELECT to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS bulan_ini"
  );

  // 1. Modal per bulan dari modal per porsi data contoh
  const { rows: modal } = await client.query(
    `SELECT to_char(t.date, 'YYYY-MM') AS bulan, SUM(t.units_sold * t.unit_cost) AS modal
     FROM transactions t
     WHERE t.voided_at IS NULL AND t.unit_cost > 0
       AND to_char(t.date, 'YYYY-MM') < $1
       AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.kind = 'modal' AND to_char(e.date, 'YYYY-MM') = to_char(t.date, 'YYYY-MM'))
     GROUP BY 1 ORDER BY 1`, [bulan_ini]
  );
  for (const m of modal) {
    await client.query(
      `INSERT INTO expenses (date, kind, category, amount, note) VALUES ($1, 'modal', 'Bahan', $2, $3)`,
      [`${m.bulan}-01`, Number(m.modal), 'Perkiraan dari data contoh (total modal per porsi sebulan)']
    );
  }
  console.log(`${modal.length} bulan diberi catatan modal.`);

  // 2. Contoh pengeluaran untuk 3 bulan terakhir yang penjualannya cukup (minimal 7 hari ada penjualan)
  const { rows: bulan } = await client.query(
    `SELECT to_char(date, 'YYYY-MM') AS bulan FROM transactions
     WHERE voided_at IS NULL AND to_char(date, 'YYYY-MM') < $1
     GROUP BY 1 HAVING COUNT(DISTINCT date) >= 7 ORDER BY 1 DESC LIMIT 3`, [bulan_ini]
  );
  let diisi = 0;
  for (const { bulan: b } of bulan) {
    const { rows: ada } = await client.query(
      "SELECT 1 FROM expenses WHERE kind = 'pengeluaran' AND to_char(date, 'YYYY-MM') = $1 LIMIT 1", [b]
    );
    if (ada.length) continue;
    for (const [category, amount, note] of CONTOH_PENGELUARAN) {
      await client.query(
        `INSERT INTO expenses (date, kind, category, amount, note) VALUES ($1, 'pengeluaran', $2, $3, $4)`,
        [`${b}-01`, category, amount, note]
      );
    }
    diisi += 1;
  }
  console.log(`${diisi} bulan diberi contoh pengeluaran.`);

  await client.query('COMMIT');
} catch (err) {
  await client.query('ROLLBACK');
  console.error('Gagal, tidak ada data yang berubah:', err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
