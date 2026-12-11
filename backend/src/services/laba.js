import { query } from '../db.js';

// Hitungan laba dengan modal yang dicatat per belanja:
//   laba kotor  = uang masuk - modal (belanja bahan/kemasan)
//   laba bersih = laba kotor - pengeluaran (gaji, listrik, gas, sewa)
// Angka "asli" memakai modal dan pengeluaran yang dicatat pada rentang tanggal itu.
// Karena belanja tidak terjadi tiap hari, untuk hari/minggu disediakan juga "perkiraan" modal dan laba kotor
// memakai rasio modal terhadap uang masuk pada bulan acuan. Modal ikut naik-turun dengan penjualan, jadi
// wajar diperkirakan per hari. Pengeluaran operasional (gaji, sewa, listrik, gas) dibayar bulanan dan tidak
// ikut penjualan, jadi tidak diperkirakan per hari: laba bersih hanya dihitung per bulan.

const kondisiTanggal = (kolom, { from, to }, params) => {
  const cond = [];
  if (from) { params.push(from); cond.push(`${kolom} >= $${params.length}`); }
  if (to) { params.push(to); cond.push(`${kolom} <= $${params.length}`); }
  return cond;
};

const uangMasuk = async (range) => {
  const params = [];
  const cond = ['t.voided_at IS NULL', ...kondisiTanggal('t.date', range, params)];
  const { rows: [r] } = await query(`SELECT COALESCE(SUM(t.revenue), 0) AS revenue FROM transactions t WHERE ${cond.join(' AND ')}`, params);
  return Number(r.revenue);
};

// Uang masuk dan jumlah hari yang ada penjualannya
const penjualanBulan = async (range) => {
  const params = [];
  const cond = ['t.voided_at IS NULL', ...kondisiTanggal('t.date', range, params)];
  const { rows: [r] } = await query(
    `SELECT COALESCE(SUM(t.revenue), 0) AS revenue, COUNT(DISTINCT t.date) AS hari FROM transactions t WHERE ${cond.join(' AND ')}`, params
  );
  return { revenue: Number(r.revenue), hari: Number(r.hari) };
};

export const totalPerJenis = async (range) => {
  const params = [];
  const cond = kondisiTanggal('date', range, params);
  const { rows } = await query(
    `SELECT kind, COALESCE(SUM(amount), 0) AS total FROM expenses ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} GROUP BY kind`, params
  );
  const by = Object.fromEntries(rows.map((r) => [r.kind, Number(r.total)]));
  return { modal: by.modal || 0, pengeluaran: by.pengeluaran || 0 };
};

const awalBulan = (s) => `${s.slice(0, 7)}-01`;
const akhirBulan = (s) => {
  const [y, m] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const bulanSebelumnya = (s) => {
  const [y, m] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
};

// Syarat bulan acuan untuk perkiraan
export const MIN_HARI_ACUAN = 7; // minimal hari yang ada penjualannya
const MAKS_MUNDUR = 3; // paling jauh 3 bulan ke belakang

// Rasio modal terhadap uang masuk pada bulan acuan.
// Bulan acuan harus sudah selesai dan datanya cukup (minimal MIN_HARI_ACUAN hari ada penjualan),
// supaya bulan yang baru berjalan, bulan uji coba, atau bulan dengan sedikit penjualan tidak membuat
// perkiraan melonjak (misalnya belanja sebulan dibagi ke uang masuk beberapa hari saja).
// Dicari mulai dari bulan tanggal acuan (kalau sudah selesai) atau bulan sebelumnya, mundur paling jauh MAKS_MUNDUR bulan.
const rasioModal = async (tanggalAcuan, hariIni) => {
  const bulanBerjalan = hariIni && tanggalAcuan.slice(0, 7) >= hariIni.slice(0, 7);
  let bulan = bulanBerjalan ? bulanSebelumnya(awalBulan(hariIni)) : awalBulan(tanggalAcuan);
  for (let i = 0; i < MAKS_MUNDUR; i += 1, bulan = bulanSebelumnya(bulan)) {
    const range = { from: bulan, to: akhirBulan(bulan) };
    const [{ revenue, hari }, total] = await Promise.all([penjualanBulan(range), totalPerJenis(range)]);
    if (!revenue || hari < MIN_HARI_ACUAN || !total.modal) continue;
    return { ratio: total.modal / revenue, month: bulan.slice(0, 7) };
  }
  return null;
};

// Laba kotor per kategori menu: modal yang ditandai untuk kategori tertentu masuk ke kategori itu,
// modal "untuk semua menu" dibagi ke tiap kategori sesuai porsi uang masuknya.
export const labaPerKategori = async (range) => {
  const p1 = [];
  const c1 = ['t.voided_at IS NULL', ...kondisiTanggal('t.date', range, p1)];
  const p2 = [];
  const c2 = ["kind = 'modal'", ...kondisiTanggal('date', range, p2)];
  const [jual, modal] = await Promise.all([
    query(`SELECT p.category, COALESCE(SUM(t.revenue), 0) AS revenue
           FROM transactions t JOIN products p ON p.id = t.product_id WHERE ${c1.join(' AND ')} GROUP BY 1`, p1),
    query(`SELECT NULLIF(for_category, '') AS for_category, SUM(amount) AS amount FROM expenses WHERE ${c2.join(' AND ')} GROUP BY 1`, p2),
  ]);
  const total = jual.rows.reduce((n, r) => n + Number(r.revenue), 0);
  const umum = Number(modal.rows.find((r) => r.for_category === null)?.amount || 0);
  const khusus = new Map(modal.rows.filter((r) => r.for_category !== null).map((r) => [r.for_category, Number(r.amount)]));
  const kategori = new Map(jual.rows.map((r) => [r.category, Number(r.revenue)]));
  for (const k of khusus.keys()) if (!kategori.has(k)) kategori.set(k, 0);

  return [...kategori].map(([category, revenue]) => {
    const modalKategori = Math.round((khusus.get(category) || 0) + (total ? umum * (revenue / total) : 0));
    return { category, revenue, modal: modalKategori, gross_profit: revenue - modalKategori };
  }).sort((a, b) => b.gross_profit - a.gross_profit);
};

export const hitungLaba = async ({ from, to } = {}, hariIni) => {
  const range = { from, to };
  const [revenue, total] = await Promise.all([uangMasuk(range), totalPerJenis(range)]);
  const gross = revenue - total.modal;

  const rasio = await rasioModal(to || hariIni, hariIni);
  const modalPerkiraan = rasio ? Math.round(revenue * rasio.ratio) : 0;
  const perkiraan = rasio
    ? { modal_basis_month: rasio.month, modal: modalPerkiraan, gross_profit: revenue - modalPerkiraan }
    : null;

  return {
    month_in_progress: Boolean(hariIni && from && to && from.slice(0, 7) === hariIni.slice(0, 7) && to >= hariIni),
    modal: total.modal,
    expenses: total.pengeluaran,
    gross_profit: gross,
    net_profit: gross - total.pengeluaran,
    estimate: perkiraan,
  };
};

// Perkiraan modal per porsi untuk penjualan yang tidak punya modal per porsi (kolom Unit_Cost di CSV untuk tim DS):
// harga jual x rasio modal bulan penjualan itu.
export const rasioModalPerBulan = async () => {
  const [jual, modal] = await Promise.all([
    query(`SELECT to_char(date, 'YYYY-MM') AS bulan, SUM(revenue) AS revenue FROM transactions WHERE voided_at IS NULL GROUP BY 1`),
    query(`SELECT to_char(date, 'YYYY-MM') AS bulan, SUM(amount) AS amount FROM expenses WHERE kind = 'modal' GROUP BY 1`),
  ]);
  const uang = new Map(jual.rows.map((r) => [r.bulan, Number(r.revenue)]));
  return new Map(modal.rows.filter((r) => uang.get(r.bulan)).map((r) => [r.bulan, Number(r.amount) / uang.get(r.bulan)]));
};
