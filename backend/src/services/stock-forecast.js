import { query } from '../db.js';
import { AppError } from '../middleware/error.js';
import { jakartaNow } from '../routes/orders.js';

const BULK_MAX = 10;
const MAX_FORECAST_DAYS = 31;
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

export const shiftDate = (date, days) => {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
};

export const diffDays = (from, to) => {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
};

export const predictStockEndpoint = (aiApiUrl) => `${String(aiApiUrl || '').trim().replace(/\/+$/, '')}/predict-stock`;

export const resolveForecastRange = ({ from, to } = {}, today) => {
  const fromDate = from || shiftDate(today, 1);
  const toDate = to || (from ? shiftDate(from, 6) : shiftDate(today, 7));
  if (fromDate > toDate) {
    throw new AppError(400, 'Tanggal mulai tidak boleh melewati tanggal akhir.');
  }
  const days = diffDays(fromDate, toDate) + 1;
  if (days > MAX_FORECAST_DAYS) {
    throw new AppError(400, `Rentang prediksi maksimal ${MAX_FORECAST_DAYS} hari.`);
  }
  return { from: fromDate, to: toDate, days };
};

export const getStockForecast = async (params = {}) => {
  const { date: today } = await jakartaNow();
  const { from, to, days } = resolveForecastRange(params, today);

  if (!process.env.AI_API_URL) {
    return {
      connected: false,
      has_history: false,
      summary: { from, to, days },
      message: 'Layanan prediksi stok belum tersambung (AI_API_URL belum diisi).',
    };
  }

  const [prodRes, lastRes] = await Promise.all([
    query(
      `SELECT id, name, category
       FROM products
       WHERE deleted_at IS NULL AND is_active = TRUE
       ORDER BY category, name`
    ),
    query(
      `SELECT MAX(date) AS last_date
       FROM transactions
       WHERE voided_at IS NULL AND units_sold <= $1`,
      [BULK_MAX]
    ),
  ]);

  const products = prodRes.rows;
  const lastDate = lastRes.rows[0]?.last_date;
  if (!products.length || !lastDate) {
    return {
      connected: true,
      has_history: false,
      summary: { from, to, days },
      message: `Belum ada histori penjualan reguler (1-${BULK_MAX} porsi) untuk membuat prediksi.`,
    };
  }

  const histFrom = shiftDate(lastDate, -89);
  const { rows: dailyHistory } = await query(
    `SELECT t.date, t.product_id, SUM(t.units_sold) AS units_sold
     FROM transactions t
     JOIN products p ON p.id = t.product_id
     WHERE t.voided_at IS NULL
       AND t.units_sold <= $1
       AND t.date >= $2
       AND t.date <= $3
       AND p.deleted_at IS NULL
       AND p.is_active = TRUE
     GROUP BY t.date, t.product_id
     ORDER BY t.date, t.product_id`,
    [BULK_MAX, histFrom, lastDate]
  );

  if (!dailyHistory.length) {
    return {
      connected: true,
      has_history: false,
      summary: { from, to, days },
      message: 'Belum ada histori penjualan reguler pada produk aktif.',
    };
  }

  const totalUnits90d = dailyHistory.reduce((s, r) => s + Number(r.units_sold || 0), 0);
  const cacheKey = `${from}|${to}|${lastDate}|${totalUnits90d}|${products.length}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return hit.data;
  }

  const timeout = Number(process.env.AI_TIMEOUT_MS) || 20000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(predictStockEndpoint(process.env.AI_API_URL), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.AI_API_KEY ? { Authorization: `Bearer ${process.env.AI_API_KEY}` } : {}),
      },
      body: JSON.stringify({ from, to, products, daily_history: dailyHistory }),
      signal: ctrl.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AppError(504, 'Layanan prediksi stok terlalu lama merespons. Coba lagi sebentar.');
    }
    throw new AppError(502, 'Layanan prediksi stok sedang tidak dapat dihubungi.');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 503) {
    throw new AppError(503, 'Model prediksi stok di layanan AI belum siap.');
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new AppError(res.status === 400 ? 400 : 502, errBody?.detail || 'Gagal menghitung prediksi stok.');
  }

  const data = await res.json().catch(() => null);
  if (!data || !data.summary) {
    throw new AppError(502, 'Layanan prediksi stok mengirim respons tidak valid.');
  }

  if (cache.size >= 50) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(cacheKey, { ts: Date.now(), data });
  return data;
};
