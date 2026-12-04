import { Router } from 'express';
import { query } from '../db.js';
import { AppError, wrap } from '../middleware/error.js';
import { validate } from '../middleware/validate.js';
import { expenseSchema, idParam, rangeQuery } from '../validators/schemas.js';

// Modal (belanja bahan/kemasan) dan pengeluaran (gaji, listrik, gas, sewa). Khusus admin, dipasang di app.js.
const router = Router();
const SELECT = `SELECT e.id, e.date, e.kind, e.category, e.for_category, e.amount, e.note, u.name AS created_by_name
  FROM expenses e LEFT JOIN users u ON u.id = e.created_by`;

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
  const ringkas = (kind) => {
    const list = rows.filter((r) => r.kind === kind);
    const by = new Map();
    for (const r of list) by.set(r.category, (by.get(r.category) || 0) + r.amount);
    return {
      total: list.reduce((s, r) => s + r.amount, 0),
      by_category: [...by].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    };
  };
  res.json({ status: 'success', data: rows, meta: { modal: ringkas('modal'), pengeluaran: ringkas('pengeluaran') } });
}));

const isi = ({ kind, date, category, for_category, amount, note }) =>
  [date, kind, category, kind === 'modal' ? for_category || null : null, amount, note || null];

router.post('/', validate(expenseSchema), wrap(async (req, res) => {
  const { rows: [r] } = await query(
    `INSERT INTO expenses (date, kind, category, for_category, amount, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [...isi(req.body), req.user.id]
  );
  const { rows: [data] } = await query(`${SELECT} WHERE e.id = $1`, [r.id]);
  res.status(201).json({ status: 'success', message: req.body.kind === 'modal' ? 'Modal disimpan.' : 'Pengeluaran disimpan.', data });
}));

router.put('/:id', validate(idParam, 'params'), validate(expenseSchema), wrap(async (req, res) => {
  const { rows: [r] } = await query(
    `UPDATE expenses SET date = $1, kind = $2, category = $3, for_category = $4, amount = $5, note = $6, updated_at = now()
     WHERE id = $7 RETURNING id`,
    [...isi(req.body), req.params.id]
  );
  if (!r) throw new AppError(404, 'Catatan tidak ditemukan.');
  const { rows: [data] } = await query(`${SELECT} WHERE e.id = $1`, [r.id]);
  res.json({ status: 'success', message: 'Catatan diperbarui.', data });
}));

router.delete('/:id', validate(idParam, 'params'), wrap(async (req, res) => {
  const { rowCount } = await query('DELETE FROM expenses WHERE id = $1', [req.params.id]);
  if (!rowCount) throw new AppError(404, 'Catatan tidak ditemukan.');
  res.json({ status: 'success', message: 'Catatan dihapus.', data: { id: Number(req.params.id) } });
}));

export default router;
