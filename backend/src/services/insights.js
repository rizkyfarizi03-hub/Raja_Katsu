import { query } from '../db.js';
import { buildFilter } from '../routes/transactions.js';

// Wawasan penjualan, mengikuti cara hitung notebook EDA tim DS (data-science/EDA_Transaksi_Catering_Revisi.ipynb):
// - rata-rata uang masuk per hari dihitung dari hari yang punya penjualan
// - Jumat–Minggu dibandingkan dengan Senin–Kamis
// - pesanan besar = satu baris transaksi berisi lebih dari 10 porsi
// - menu andalan = jumlah menu yang bersama-sama menghasilkan 80% uang masuk
export const BULK_MIN = 11;
const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const FROM = 'FROM transactions t JOIN products p ON p.id = t.product_id';
const persen = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const rata = (list) => (list.length ? Math.round(list.reduce((s, v) => s + v, 0) / list.length) : 0);

export const getInsights = async (filter = {}) => {
  const { where, params } = buildFilter(filter);
  const [daily, products, bulk] = await Promise.all([
    query(`SELECT EXTRACT(ISODOW FROM t.date)::int AS dow, SUM(t.revenue) AS revenue ${FROM} ${where} GROUP BY t.date`, params),
    query(
      `SELECT p.name AS product_name, p.category, SUM(t.revenue) AS revenue, SUM(t.units_sold) AS units_sold
       ${FROM} ${where} GROUP BY p.id ORDER BY revenue DESC, units_sold DESC`, params
    ),
    query(
      `SELECT COUNT(*) AS lines, COALESCE(SUM(t.revenue), 0) AS revenue,
              COUNT(*) FILTER (WHERE t.units_sold >= ${BULK_MIN}) AS bulk_lines,
              COALESCE(SUM(t.revenue) FILTER (WHERE t.units_sold >= ${BULK_MIN}), 0) AS bulk_revenue
       ${FROM} ${where}`, params
    ),
  ]);

  const hari = daily.rows.map((r) => ({ dow: r.dow, revenue: Number(r.revenue) }));
  const totalRevenue = hari.reduce((s, d) => s + d.revenue, 0);

  const by_weekday = HARI.map((day, i) => {
    const list = hari.filter((d) => d.dow === i + 1).map((d) => d.revenue);
    return { day, days: list.length, avg_revenue: rata(list), total_revenue: list.reduce((s, v) => s + v, 0) };
  });
  const terisi = by_weekday.filter((d) => d.days > 0);
  const urut = [...terisi].sort((a, b) => b.avg_revenue - a.avg_revenue);
  const akhirPekan = rata(hari.filter((d) => d.dow >= 5).map((d) => d.revenue));
  const hariKerja = rata(hari.filter((d) => d.dow <= 4).map((d) => d.revenue));

  // Menu andalan: jumlah menu teratas yang menghasilkan 80% uang masuk
  const menu = products.rows.map((r) => ({ ...r, revenue: Number(r.revenue), units_sold: Number(r.units_sold) }));
  let jalan = 0;
  let andalan = 0;
  for (const m of menu) {
    if (jalan >= totalRevenue * 0.8) break;
    jalan += m.revenue;
    andalan += 1;
  }

  const b = bulk.rows[0];
  return {
    has_sales: hari.length > 0,
    days_recorded: hari.length,
    avg_daily_revenue: rata(hari.map((d) => d.revenue)),
    by_weekday,
    busiest_day: urut[0] || null,
    quietest_day: urut.length > 1 ? urut[urut.length - 1] : null,
    weekend_vs_weekday: {
      weekend_avg: akhirPekan,
      weekday_avg: hariKerja,
      diff_percent: hariKerja && akhirPekan ? Math.round(((akhirPekan - hariKerja) / hariKerja) * 1000) / 10 : null,
    },
    // Hanya ditampilkan kalau menunya cukup banyak, supaya tidak sama dengan menu terlaris
    lowest_products: menu.length > 5 ? menu.slice(-3).reverse() : [],
    bulk_orders: {
      min_units: BULK_MIN,
      lines: Number(b.bulk_lines),
      share_lines_percent: persen(Number(b.bulk_lines), Number(b.lines)),
      revenue: Number(b.bulk_revenue),
      share_revenue_percent: persen(Number(b.bulk_revenue), Number(b.revenue)),
    },
    concentration: { products_sold: menu.length, products_for_80_percent: andalan },
  };
};
