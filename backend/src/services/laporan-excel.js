import ExcelJS from 'exceljs';
import { query } from '../db.js';
import { buildFilter } from '../routes/transactions.js';
import { listExpenses } from '../routes/expenses.js';

// Laporan penjualan dan keuangan dalam satu file Excel, untuk diunduh pemilik usaha.
const FROM = 'FROM transactions t JOIN products p ON p.id = t.product_id';
const SUMS = `COALESCE(SUM(t.revenue), 0) AS revenue,
  COALESCE(SUM(t.units_sold * t.unit_cost), 0) AS cost,
  COALESCE(SUM(t.revenue - t.units_sold * t.unit_cost), 0) AS profit,
  COALESCE(SUM(t.units_sold), 0) AS units_sold,
  COUNT(DISTINCT t.order_code) AS orders`;
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const CARA_BAYAR = { Cash: 'Tunai', QRIS: 'QRIS', Transfer: 'Transfer' };
const RP = '"Rp"#,##0;[Red]-"Rp"#,##0';
const WARNA_JUDUL = 'FF2B1A12';

const tanggal = (s) => { const [y, m, d] = s.split('-'); return `${Number(d)} ${BULAN[m - 1]} ${y}`; };
const namaHari = (s) => HARI[new Date(`${s}T00:00:00Z`).getUTCDay()];

// Membuat sheet berisi tabel dengan judul kolom berwarna, lebar kolom, dan format rupiah
const tabel = (wb, nama, kolom, baris, total) => {
  const ws = wb.addWorksheet(nama, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = kolom.map(({ header, key, width }) => ({ header, key, width }));
  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFEF9' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA_JUDUL } };
    c.alignment = { vertical: 'middle' };
  });
  ws.getRow(1).height = 22;
  baris.forEach((b) => ws.addRow(b));
  if (total) {
    const r = ws.addRow(total);
    r.font = { bold: true };
    r.eachCell((c) => { c.border = { top: { style: 'thin' } }; });
  }
  kolom.forEach(({ key, rupiah }, i) => { if (rupiah) ws.getColumn(i + 1).numFmt = RP; });
  return ws;
};

export const buildReportWorkbook = async ({ from, to } = {}) => {
  const { where, params } = buildFilter({ from, to });
  const [sum, perHari, perMenu, perBayar, pengeluaran] = await Promise.all([
    query(`SELECT ${SUMS} ${FROM} ${where}`, params),
    query(`SELECT t.date, ${SUMS} ${FROM} ${where} GROUP BY t.date ORDER BY t.date`, params),
    query(`SELECT p.name, p.category, ${SUMS} ${FROM} ${where} GROUP BY p.id ORDER BY revenue DESC`, params),
    query(`SELECT t.payment_method, ${SUMS} ${FROM} ${where} GROUP BY 1 ORDER BY revenue DESC`, params),
    listExpenses({ from, to }),
  ]);
  const s = sum.rows[0];
  const biaya = pengeluaran.reduce((n, e) => n + e.amount, 0);
  const periode = from || to ? `${from ? tanggal(from) : 'Awal'} sampai ${to ? tanggal(to) : 'sekarang'}` : 'Semua data';

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Raja Katsu';
  wb.created = new Date();

  // 1. Ringkasan
  const ws = wb.addWorksheet('Ringkasan');
  ws.columns = [{ width: 34 }, { width: 22 }];
  ws.addRow(['Laporan Penjualan dan Keuangan Raja Katsu']).font = { bold: true, size: 14 };
  ws.addRow([`Periode: ${periode}`]);
  ws.addRow([`Dibuat: ${tanggal(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10))}`]).font = { color: { argb: 'FF7A6556' } };
  ws.addRow([]);
  const isi = [
    ['Jumlah penjualan', Number(s.orders), false],
    ['Porsi terjual', Number(s.units_sold), false],
    ['Uang masuk', Number(s.revenue), true],
    ['Modal menu terjual', Number(s.cost), true],
    ['Laba kotor', Number(s.profit), true],
    ['Pengeluaran (gaji, listrik, gas, sewa, dll)', biaya, true],
    ['Laba bersih', Number(s.profit) - biaya, true],
  ];
  for (const [label, nilai, rupiah] of isi) {
    const r = ws.addRow([label, nilai]);
    if (rupiah) r.getCell(2).numFmt = RP;
    else r.getCell(2).numFmt = '#,##0';
    if (label.startsWith('Laba')) r.font = { bold: true, color: { argb: 'FF3A682C' } };
  }
  ws.addRow([]);
  ws.addRow(['Laba kotor = uang masuk dikurangi modal menu. Laba bersih = laba kotor dikurangi pengeluaran.']).font = { italic: true, color: { argb: 'FF7A6556' } };
  ws.addRow(['Penjualan yang dibatalkan tidak dihitung.']).font = { italic: true, color: { argb: 'FF7A6556' } };

  // 2. Per hari
  const hari = perHari.rows;
  tabel(wb, 'Per hari', [
    { header: 'Tanggal', key: 'tanggal', width: 20 },
    { header: 'Hari', key: 'hari', width: 10 },
    { header: 'Penjualan', key: 'orders', width: 11 },
    { header: 'Porsi', key: 'units', width: 9 },
    { header: 'Uang masuk', key: 'revenue', width: 16, rupiah: true },
    { header: 'Modal', key: 'cost', width: 16, rupiah: true },
    { header: 'Laba kotor', key: 'profit', width: 16, rupiah: true },
  ], hari.map((r) => ({
    tanggal: tanggal(r.date), hari: namaHari(r.date), orders: Number(r.orders), units: Number(r.units_sold),
    revenue: Number(r.revenue), cost: Number(r.cost), profit: Number(r.profit),
  })), {
    tanggal: 'Total', orders: Number(s.orders), units: Number(s.units_sold),
    revenue: Number(s.revenue), cost: Number(s.cost), profit: Number(s.profit),
  });

  // 3. Per menu
  tabel(wb, 'Per menu', [
    { header: 'Menu', key: 'name', width: 34 },
    { header: 'Kategori', key: 'category', width: 14 },
    { header: 'Porsi', key: 'units', width: 9 },
    { header: 'Uang masuk', key: 'revenue', width: 16, rupiah: true },
    { header: 'Modal', key: 'cost', width: 16, rupiah: true },
    { header: 'Laba kotor', key: 'profit', width: 16, rupiah: true },
  ], perMenu.rows.map((r) => ({
    name: r.name, category: r.category, units: Number(r.units_sold),
    revenue: Number(r.revenue), cost: Number(r.cost), profit: Number(r.profit),
  })));

  // 4. Per cara bayar
  tabel(wb, 'Per cara bayar', [
    { header: 'Cara bayar', key: 'cara', width: 14 },
    { header: 'Penjualan', key: 'orders', width: 11 },
    { header: 'Uang masuk', key: 'revenue', width: 16, rupiah: true },
  ], perBayar.rows.map((r) => ({ cara: CARA_BAYAR[r.payment_method] || r.payment_method, orders: Number(r.orders), revenue: Number(r.revenue) })),
  { cara: 'Total', orders: Number(s.orders), revenue: Number(s.revenue) });

  // 5. Pengeluaran
  tabel(wb, 'Pengeluaran', [
    { header: 'Tanggal', key: 'tanggal', width: 20 },
    { header: 'Jenis', key: 'category', width: 12 },
    { header: 'Jumlah', key: 'amount', width: 16, rupiah: true },
    { header: 'Catatan', key: 'note', width: 36 },
    { header: 'Dicatat oleh', key: 'oleh', width: 16 },
  ], [...pengeluaran].reverse().map((e) => ({
    tanggal: tanggal(e.date), category: e.category, amount: e.amount, note: e.note || '', oleh: e.created_by_name || '',
  })), { tanggal: 'Total', amount: biaya });

  return wb.xlsx.writeBuffer();
};
