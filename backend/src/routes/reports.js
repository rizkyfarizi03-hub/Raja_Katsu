import { Router } from 'express';
import { query } from '../db.js';
import { wrap } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { rangeQuery, stockForecastQuery, topQuery, trendQuery } from '../validators/schemas.js';
import { buildFilter } from './transactions.js';
import { jakartaNow } from './orders.js';
import { getInsights } from '../services/insights.js';
import { hitungLaba, labaPerKategori } from '../services/laba.js';
import { buildReportWorkbook } from '../services/laporan-excel.js';
import { getStockForecast } from '../services/stock-forecast.js';

const router = Router();

const FROM = 'FROM transactions t JOIN products p ON p.id = t.product_id';
const SUMS = `
  COALESCE(SUM(t.revenue), 0)                               AS revenue,
  COALESCE(SUM(t.units_sold), 0)                            AS units_sold,
  COUNT(*)                                                  AS transactions,
  COUNT(DISTINCT t.order_code)                              AS orders`;

// Rekap hari ini per cara bayar, untuk tutup kasir. Boleh dibuka kasir, tanpa modal dan laba.
router.get('/recap-today', wrap(async (req, res) => {
  const { date } = await jakartaNow();
  const { rows } = await query(
    `SELECT t.payment_method, SUM(t.revenue) AS revenue, COUNT(DISTINCT t.order_code) AS orders
     FROM transactions t WHERE t.date = $1 AND t.voided_at IS NULL GROUP BY 1`, [date]
  );
  const by = new Map(rows.map((r) => [r.payment_method, r]));
  const by_payment = ['Cash', 'QRIS', 'Transfer'].map((m) => by.get(m) || { payment_method: m, revenue: 0, orders: 0 });
  res.json({
    status: 'success',
    data: {
      date,
      revenue: by_payment.reduce((s, r) => s + r.revenue, 0),
      orders: by_payment.reduce((s, r) => s + r.orders, 0),
      by_payment,
    },
  });
}));

// Semua laporan di bawah ini memuat modal dan laba, jadi khusus admin.
router.use(requireRole('admin'));

// Ringkasan: uang masuk, jumlah terjual, modal (belanja), pengeluaran, laba kotor, laba bersih,
// angka perkiraan untuk periode pendek, dan laba kotor per kategori menu.
router.get('/summary', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  const { where, params } = buildFilter(req.validQuery);
  const { rows: [s] } = await query(
    `SELECT COALESCE(SUM(t.revenue), 0) AS revenue, COALESCE(SUM(t.units_sold), 0) AS units_sold,
            COUNT(*) AS transactions, COUNT(DISTINCT t.order_code) AS orders ${FROM} ${where}`, params
  );
  const { date: hariIni } = await jakartaNow();
  const [laba, by_category] = await Promise.all([hitungLaba(req.validQuery, hariIni), labaPerKategori(req.validQuery)]);
  Object.assign(s, laba);
  s.margin_percent = s.revenue ? Math.round((s.gross_profit / s.revenue) * 1000) / 10 : 0;
  s.by_category = by_category;
  res.json({ status: 'success', data: s });
}));

// Tren per hari atau per bulan (?group=day|month)
router.get('/trend', validate(trendQuery, 'query'), wrap(async (req, res) => {
  const { group, ...filter } = req.validQuery;
  const { where, params } = buildFilter(filter);
  const period = group === 'month' ? `to_char(t.date, 'YYYY-MM')` : `to_char(t.date, 'YYYY-MM-DD')`;
  const { rows } = await query(`SELECT ${period} AS period, ${SUMS} ${FROM} ${where} GROUP BY 1 ORDER BY 1`, params);
  res.json({ status: 'success', data: rows });
}));

router.get('/by-category', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  const { where, params } = buildFilter(req.validQuery);
  const { rows } = await query(`SELECT p.category, ${SUMS} ${FROM} ${where} GROUP BY 1 ORDER BY revenue DESC`, params);
  res.json({ status: 'success', data: rows });
}));

router.get('/by-payment', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  const { where, params } = buildFilter(req.validQuery);
  const { rows } = await query(`SELECT t.payment_method, ${SUMS} ${FROM} ${where} GROUP BY 1 ORDER BY revenue DESC`, params);
  res.json({ status: 'success', data: rows });
}));

router.get('/top-products', validate(topQuery, 'query'), wrap(async (req, res) => {
  const { limit, ...filter } = req.validQuery;
  const { where, params } = buildFilter(filter);
  const { rows } = await query(
    `SELECT p.id AS product_id, p.name AS product_name, p.category,
       (SELECT extract(epoch FROM ph.updated_at)::bigint FROM product_photos ph WHERE ph.product_id = p.id) AS photo_version,
       ${SUMS} ${FROM} ${where}
     GROUP BY p.id ORDER BY units_sold DESC, revenue DESC LIMIT $${params.length + 1}`,
    [...params, limit]
  );
  res.json({ status: 'success', data: rows });
}));

// Wawasan penjualan dari hasil analisis tim DS: pola hari, menu kurang laku, pesanan besar, menu andalan
router.get('/insights', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  res.json({ status: 'success', data: await getInsights(req.validQuery) });
}));

// Prediksi kebutuhan stok harian (pesanan reguler <= 10 porsi) dari model ONNX di ai-service
router.get('/stock-forecast', validate(stockForecastQuery, 'query'), wrap(async (req, res) => {
  res.json({ status: 'success', data: await getStockForecast(req.validQuery) });
}));

// Laporan Excel untuk pemilik: ringkasan, per hari, per menu, per cara bayar, pengeluaran
router.get('/export', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  const { from, to } = req.validQuery;
  const { date: hariIni } = await jakartaNow();
  const buffer = await buildReportWorkbook({ from, to }, hariIni);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="laporan_raja_katsu_${from || 'awal'}_${to || 'akhir'}.xlsx"`);
  res.send(Buffer.from(buffer));
}));

export default router;
