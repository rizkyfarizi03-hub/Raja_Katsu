import { Router } from 'express';
import { query } from '../db.js';
import { AppError, wrap } from '../middleware/error.js';
import { validate } from '../middleware/validate.js';
import { expenseSchema, idParam, rangeQuery } from '../validators/schemas.js';

// Pengeluaran usaha (gaji, listrik, gas, sewa, dll). Khusus admin, dipasang di app.js.
const router = Router();
const SELECT = `SELECT e.id, e.date, e.category, e.amount, e.note, u.name AS created_by_name
  FROM expenses e LEFT JOIN users u ON u.id = e.created_by`;

// Total pengeluaran pada rentang tanggal (dipakai laporan dan laba bersih)
export const totalExpenses = async ({ from, to } = {}) => {
  const cond = [];
  const params = [];
  if (from) { params.push(from); cond.push(`date >= $${params.length}`); }
  if (to) { params.push(to); cond.push(`date <= $${params.length}`); }
  const { rows: [r] } = await query(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM expenses ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}`, params
  );
  return Number(r.total);
};

export const listExpenses = async ({ from, to } = {}) => {
  const cond = [];
  const params = [];
  if (from) { params.push(from); cond.push(`e.date >= $${params.length}`); }
  if (to) { params.push(to); cond.push(`e.date <= $${params.length}`); }
  const { rows } = await query(
    `${SELECT} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY e.date DESC, e.id DESC`, params
  );
  return rows;
};

router.get('/', validate(rangeQuery, 'query'), wrap(async (req, res) => {
  const rows = await listExpenses(req.validQuery);
  const by = new Map();
  for (const r of rows) by.set(r.category, (by.get(r.category) || 0) + r.amount);
  res.json({
    status: 'success',
    data: rows,
    meta: {
      total: rows.reduce((s, r) => s + r.amount, 0),
      by_category: [...by].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    },
  });
}));

router.post('/', validate(expenseSchema), wrap(async (req, res) => {
  const { date, category, amount, note } = req.body;
  const { rows: [r] } = await query(
    'INSERT INTO expenses (date, category, amount, note, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [date, category, amount, note || null, req.user.id]
  );
  const { rows: [data] } = await query(`${SELECT} WHERE e.id = $1`, [r.id]);
  res.status(201).json({ status: 'success', message: 'Pengeluaran disimpan.', data });
}));

router.put('/:id', validate(idParam, 'params'), validate(expenseSchema), wrap(async (req, res) => {
  const { date, category, amount, note } = req.body;
  const { rows: [r] } = await query(
    `UPDATE expenses SET date = $1, category = $2, amount = $3, note = $4, updated_at = now() WHERE id = $5 RETURNING id`,
    [date, category, amount, note || null, req.params.id]
  );
  if (!r) throw new AppError(404, 'Pengeluaran tidak ditemukan.');
  const { rows: [data] } = await query(`${SELECT} WHERE e.id = $1`, [r.id]);
  res.json({ status: 'success', message: 'Pengeluaran diperbarui.', data });
}));

router.delete('/:id', validate(idParam, 'params'), wrap(async (req, res) => {
  const { rowCount } = await query('DELETE FROM expenses WHERE id = $1', [req.params.id]);
  if (!rowCount) throw new AppError(404, 'Pengeluaran tidak ditemukan.');
  res.json({ status: 'success', message: 'Pengeluaran dihapus.', data: { id: Number(req.params.id) } });
}));

export default router;
