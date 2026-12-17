from __future__ import annotations

import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort

HARI_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
MODELS_DIR = Path(__file__).parent / "models"


def _pad_hist_cat(hist_cat: np.ndarray, fallback_daily: np.ndarray, min_days: int = 56) -> np.ndarray:
    """Pastikan histori kategori minimal memiliki min_days baris (8 minggu x 7 hari)."""
    if hist_cat.shape[0] >= min_days:
        return hist_cat.astype(np.float32, copy=False)
    pad_len = min_days - hist_cat.shape[0]
    row_avg = hist_cat.mean(axis=0) if hist_cat.shape[0] > 0 else fallback_daily
    pad_vec = np.where(row_avg > 0.0, row_avg, fallback_daily).astype(np.float32)
    return np.vstack([np.tile(pad_vec, (pad_len, 1)), hist_cat]).astype(np.float32)


def _apportion_int(total_int: int, weights: np.ndarray) -> np.ndarray:
    """Bagi bilangan bulat total_int sesuai bobot dengan metode Largest Remainder agar jumlahnya persis sama."""
    n = len(weights)
    if n == 0 or total_int <= 0:
        return np.zeros(n, dtype=np.int32)
    w_sum = float(weights.sum())
    norm_w = (weights / w_sum) if w_sum > 0.0 else np.full(n, 1.0 / n, dtype=np.float64)
    raw = total_int * norm_w
    floors = np.floor(raw).astype(np.int32)
    rem = int(total_int - int(floors.sum()))
    if rem > 0:
        order = np.argsort(-(raw - floors), kind="stable")
        floors[order[:rem]] += 1
    return floors


class StockForecaster:
    """Prediktor kebutuhan stok reguler berbasis model ONNX Per Kategori x 7 Hari."""

    def __init__(
        self,
        onnx_path: Path = MODELS_DIR / "stock_model.onnx",
        meta_path: Path = MODELS_DIR / "model_metadata.json",
    ) -> None:
        if not onnx_path.exists() or not meta_path.exists():
            raise FileNotFoundError("File model ONNX atau metadata tidak ditemukan.")
        self.meta: dict[str, Any] = json.loads(meta_path.read_text(encoding="utf-8"))
        sess_options = ort.SessionOptions()
        sess_options.intra_op_num_threads = 1
        sess_options.inter_op_num_threads = 1
        sess_options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        self.session = ort.InferenceSession(
            str(onnx_path),
            sess_options=sess_options,
            providers=["CPUExecutionProvider"],
        )
        self.input_name: str = self.meta.get("onnx_input_name") or self.session.get_inputs()[0].name
        self.output_name: str = self.meta.get("onnx_output_name") or self.session.get_outputs()[0].name
        self.safety_z: float = float(self.meta.get("safety_z", 0.5))
        self.cat_res_std_7d: dict[str, float] = {
            k: float(v) for k, v in self.meta.get("category_7d_residual_std", {}).items()
        }
        self.global_res_std_7d: float = float(self.meta.get("global_7d_residual_std", 19.6))
        self.cat_fallback_7d: dict[str, float] = {
            k: float(v) for k, v in self.meta.get("category_fallback_7d", {}).items()
        }
        self.global_fallback_7d: float = float(self.meta.get("global_fallback_7d", 87.2))
        self.bulk_max_units: int = int(self.meta.get("bulk_max_units", 10))
        raw_dow = np.asarray(self.meta.get("store_dow_weights", [1.0 / 7.0] * 7), dtype=np.float64)
        if raw_dow.shape != (7,) or float(raw_dow.sum()) <= 0.0:
            raw_dow = np.full(7, 1.0 / 7.0, dtype=np.float64)
        self.store_dow_weights: np.ndarray = raw_dow / float(raw_dow.sum())

    def _recommended_cat_day(self, pred_day: float, category: str) -> int:
        if pred_day <= 0.0:
            return 0
        cstd_day = self.cat_res_std_7d.get(category, self.global_res_std_7d) / math.sqrt(7.0)
        buf_day = self.safety_z * min(cstd_day, max(0.35, 0.45 * pred_day))
        return int(math.ceil(max(0.0, pred_day + buf_day)))

    def _build_cat_7d_features(self, hist_cat: np.ndarray, start_dt: date) -> np.ndarray:
        """Susun tepat 24 fitur Per Kategori x 7 Hari sesuai urutan model_metadata.json."""
        n_cats = hist_cat.shape[1]
        mon = float(start_dt.month)
        month_sin = math.sin(2.0 * math.pi * (mon - 1.0) / 12.0)
        month_cos = math.cos(2.0 * math.pi * (mon - 1.0) / 12.0)
        dom = float(start_dt.day)
        has_month_start = 1.0 if any((start_dt + timedelta(days=k)).day <= 5 for k in range(7)) else 0.0
        has_month_end = 1.0 if any((start_dt + timedelta(days=k)).day >= 25 for k in range(7)) else 0.0

        w_lags = [
            hist_cat[-7 * k : (-7 * (k - 1)) if k > 1 else None].sum(axis=0).astype(np.float32)
            for k in range(1, 9)
        ]
        w4_mat = np.stack(w_lags[:4], axis=0)
        w8_mat = np.stack(w_lags, axis=0)

        w_mean_4 = np.mean(w4_mat, axis=0)
        w_std_4 = np.std(w4_mat, axis=0, ddof=0)
        w_mean_8 = np.mean(w8_mat, axis=0)
        w_std_8 = np.std(w8_mat, axis=0, ddof=0)

        w_ewm_4 = w_lags[7].copy()
        for lag_vec in reversed(w_lags[:7]):
            w_ewm_4 = 0.35 * lag_vec + 0.65 * w_ewm_4

        w_trend_ratio = (w_mean_4 + 1.0) / (w_mean_8 + 1.0)
        w_recent_slope = 0.5 * (w_lags[0] + w_lags[1]) - 0.5 * (w_lags[2] + w_lags[3])

        store_w_mean_4 = float(w_mean_4.sum())
        store_w_mean_8 = float(w_mean_8.sum())
        cat_share_store_4 = (w_mean_4 + 0.1) / (store_w_mean_4 + 0.1)

        cols = [
            np.full(n_cats, mon, dtype=np.float32),
            np.full(n_cats, month_sin, dtype=np.float32),
            np.full(n_cats, month_cos, dtype=np.float32),
            np.full(n_cats, dom, dtype=np.float32),
            np.full(n_cats, has_month_start, dtype=np.float32),
            np.full(n_cats, has_month_end, dtype=np.float32),
            *w_lags,
            w_mean_4,
            w_std_4,
            w_mean_8,
            w_std_8,
            w_ewm_4,
            w_trend_ratio,
            w_recent_slope,
            np.full(n_cats, store_w_mean_4, dtype=np.float32),
            np.full(n_cats, store_w_mean_8, dtype=np.float32),
            cat_share_store_4,
        ]
        return np.column_stack(cols).astype(np.float32)

    def _compute_cat_dow_weights(
        self,
        raw_hist_cat: np.ndarray,
        hist_dates: list[date],
    ) -> np.ndarray:
        """Hitung bobot proporsi harian Senin..Minggu per kategori dengan smoothing ke profil toko."""
        n_cats = raw_hist_cat.shape[1]
        dow_totals = np.zeros((n_cats, 7), dtype=np.float64)
        for idx, dt in enumerate(hist_dates):
            dow_totals[:, dt.weekday()] += raw_hist_cat[idx].astype(np.float64)

        prior_strength = np.maximum(14.0, 0.25 * dow_totals.sum(axis=1, keepdims=True))
        smoothed = dow_totals + prior_strength * self.store_dow_weights.reshape(1, 7)
        row_sums = smoothed.sum(axis=1, keepdims=True)
        return np.divide(smoothed, row_sums, out=np.tile(self.store_dow_weights, (n_cats, 1)), where=row_sums > 0.0)

    def _compute_product_shares(
        self,
        raw_prod_mat: np.ndarray,
        cat_to_cols: dict[str, list[int]],
        categories: list[str],
        is_fallback: list[bool],
    ) -> np.ndarray:
        """Hitung pangsa tiap menu dalam kategorinya agar jumlah menu selalu cocok dengan total kategori."""
        recent_slice = raw_prod_mat[-min(56, raw_prod_mat.shape[0]) :]
        recent_totals = recent_slice.sum(axis=0).astype(np.float64)
        full_totals = raw_prod_mat.sum(axis=0).astype(np.float64)

        shares = np.zeros(raw_prod_mat.shape[1], dtype=np.float64)
        for cat in categories:
            cols = cat_to_cols[cat]
            cat_vec = recent_totals[cols].copy()
            if float(cat_vec.sum()) <= 0.0:
                cat_vec = full_totals[cols].copy()

            known_vals = [cat_vec[idx] for idx, col_j in enumerate(cols) if not is_fallback[col_j] and cat_vec[idx] > 0.0]
            if not known_vals:
                shares[cols] = 1.0 / len(cols)
                continue

            # Beri porsi baseline wajar untuk menu baru (tanpa histori) sebelum normalisasi kategori
            fallback_weight = max(1.0, 0.5 * float(np.mean(known_vals)))
            for idx, col_j in enumerate(cols):
                if is_fallback[col_j]:
                    cat_vec[idx] = fallback_weight
            shares[cols] = cat_vec / float(cat_vec.sum())
        return shares

    def predict(
        self,
        from_str: str,
        to_str: str,
        products: list[dict[str, Any]],
        daily_history: list[dict[str, Any]],
    ) -> dict[str, Any]:
        from_dt = date.fromisoformat(from_str)
        to_dt = date.fromisoformat(to_str)
        if to_dt < from_dt:
            raise ValueError("Tanggal akhir tidak boleh sebelum tanggal mulai.")
        horizon = (to_dt - from_dt).days + 1
        if horizon > 31:
            raise ValueError("Rentang prediksi maksimal 31 hari.")
        if not products:
            raise ValueError("Daftar menu aktif kosong.")

        prod_ids = [int(p["id"]) for p in products]
        prod_names = [str(p["name"]) for p in products]
        prod_cats = [str(p["category"]) for p in products]
        pid_to_col = {pid: idx for idx, pid in enumerate(prod_ids)}
        categories = sorted(set(prod_cats))
        cat_to_idx = {c: idx for idx, c in enumerate(categories)}
        cat_to_cols = {c: [i for i, cat in enumerate(prod_cats) if cat == c] for c in categories}
        n_prods = len(products)
        n_cats = len(categories)

        hist_by_dp: dict[tuple[date, int], float] = {}
        prods_with_history: set[int] = set()
        hist_dates_set: set[date] = set()
        for row in daily_history:
            pid = int(row["product_id"])
            if pid not in pid_to_col:
                continue
            dt = date.fromisoformat(str(row["date"]))
            units = max(0.0, float(row["units_sold"]))
            hist_by_dp[(dt, pid)] = hist_by_dp.get((dt, pid), 0.0) + units
            prods_with_history.add(pid)
            hist_dates_set.add(dt)

        if not hist_dates_set:
            raise ValueError("Belum ada histori transaksi reguler untuk prediksi.")

        last_hist_dt = max(hist_dates_set)
        first_hist_dt = min(hist_dates_set)
        history_days_used = (last_hist_dt - first_hist_dt).days + 1
        span_days = min(90, history_days_used)
        start_hist_dt = last_hist_dt - timedelta(days=span_days - 1)
        hist_dates = [start_hist_dt + timedelta(days=i) for i in range(span_days)]

        raw_prod_mat = np.zeros((span_days, n_prods), dtype=np.float32)
        for day_i, cur_dt in enumerate(hist_dates):
            for col_j, pid in enumerate(prod_ids):
                raw_prod_mat[day_i, col_j] = hist_by_dp.get((cur_dt, pid), 0.0)

        is_fallback = [pid not in prods_with_history for pid in prod_ids]
        raw_hist_cat = np.column_stack([raw_prod_mat[:, cat_to_cols[c]].sum(axis=1) for c in categories]).astype(np.float32)
        fallback_daily_cat = np.array(
            [self.cat_fallback_7d.get(c, self.global_fallback_7d) / 7.0 for c in categories],
            dtype=np.float32,
        )

        # Jika ada kategori baru yang seluruh menunya belum punya histori sama sekali, pakai rata-rata fallback
        for c_idx in range(n_cats):
            if float(raw_hist_cat[:, c_idx].sum()) <= 0.0:
                raw_hist_cat[:, c_idx] = fallback_daily_cat[c_idx]

        cat_dow_weights = self._compute_cat_dow_weights(raw_hist_cat, hist_dates)
        prod_shares = self._compute_product_shares(raw_prod_mat, cat_to_cols, categories, is_fallback)

        # Hitung rata-rata harian historis terbaru (28 hari terakhir) untuk kolom info tren di UI
        recent_slice = raw_prod_mat[-min(28, raw_prod_mat.shape[0]) :]
        recent_avg_28 = recent_slice.mean(axis=0).astype(np.float64)
        for c in categories:
            c_idx = cat_to_idx[c]
            cat_recent_avg = float(raw_hist_cat[-min(28, raw_hist_cat.shape[0]) :, c_idx].mean())
            for col_j in cat_to_cols[c]:
                if is_fallback[col_j]:
                    recent_avg_28[col_j] = cat_recent_avg * prod_shares[col_j]

        history_gap_days = max(0, (from_dt - last_hist_dt).days - 1)
        target_dates = [from_dt + timedelta(days=k) for k in range(horizon)]

        # Siapkan buffer kategori 56+ hari sebelum rolling blok 7 harian
        if from_dt <= last_hist_dt:
            days_before_from = (last_hist_dt - from_dt).days + 1
            if raw_hist_cat.shape[0] - days_before_from >= 1:
                buf_cat = _pad_hist_cat(raw_hist_cat[: raw_hist_cat.shape[0] - days_before_from], fallback_daily_cat)
            else:
                buf_cat = _pad_hist_cat(raw_hist_cat, fallback_daily_cat)
            roll_start_dt = from_dt
        elif from_dt <= last_hist_dt + timedelta(days=7):
            buf_cat = _pad_hist_cat(raw_hist_cat, fallback_daily_cat)
            roll_start_dt = last_hist_dt + timedelta(days=1)
        else:
            # Untuk gap > 7 hari, jangkarkan ke histori terbaru & jalankan kalender blok target
            buf_cat = _pad_hist_cat(raw_hist_cat, fallback_daily_cat)
            roll_start_dt = from_dt

        cat_pred_matrix = np.zeros((horizon, n_cats), dtype=np.float32)
        cur_block_dt = roll_start_dt
        while cur_block_dt <= to_dt:
            X_block = self._build_cat_7d_features(buf_cat, cur_block_dt)
            y_7d = np.asarray(
                self.session.run([self.output_name], {self.input_name: X_block})[0],
                dtype=np.float32,
            ).reshape(-1)
            y_7d = np.clip(y_7d, 0.0, None)

            block_daily = np.zeros((7, n_cats), dtype=np.float32)
            for offset in range(7):
                day_dt = cur_block_dt + timedelta(days=offset)
                dow = day_dt.weekday()
                day_vals = (y_7d * cat_dow_weights[:, dow].astype(np.float32)).astype(np.float32)
                block_daily[offset] = day_vals
                if from_dt <= day_dt <= to_dt:
                    cat_pred_matrix[(day_dt - from_dt).days] = day_vals

            buf_cat = np.vstack([buf_cat, block_daily]).astype(np.float32)
            cur_block_dt += timedelta(days=7)

        # Disagregasi kategori -> menu + alokasi bilangan bulat konsisten 100%
        prod_pred_matrix = np.zeros((horizon, n_prods), dtype=np.float32)
        prod_rec_matrix = np.zeros((horizon, n_prods), dtype=np.int32)
        cat_rec_matrix = np.zeros((horizon, n_cats), dtype=np.int32)

        for idx in range(horizon):
            for c_idx, cat in enumerate(categories):
                cols = cat_to_cols[cat]
                cat_pred_day = float(cat_pred_matrix[idx, c_idx])
                cat_rec_day = self._recommended_cat_day(cat_pred_day, cat)
                cat_rec_matrix[idx, c_idx] = cat_rec_day

                cat_shares = prod_shares[cols]
                prod_pred_matrix[idx, cols] = (cat_pred_day * cat_shares).astype(np.float32)
                prod_rec_matrix[idx, cols] = _apportion_int(cat_rec_day, cat_shares)

        daily_totals: list[dict[str, Any]] = []
        for idx, cur_dt in enumerate(target_dates):
            cat_rows = [
                {
                    "category": categories[c_idx],
                    "predicted_units": round(float(cat_pred_matrix[idx, c_idx]), 1),
                    "recommended_stock": int(cat_rec_matrix[idx, c_idx]),
                }
                for c_idx in range(n_cats)
            ]
            daily_totals.append({
                "date": cur_dt.isoformat(),
                "day_name": HARI_ID[cur_dt.weekday()],
                "predicted_units": round(float(cat_pred_matrix[idx].sum()), 1),
                "recommended_stock": int(cat_rec_matrix[idx].sum()),
                "by_category": cat_rows,
            })

        by_category: list[dict[str, Any]] = []
        for c_idx, cat in enumerate(categories):
            tot_pred = round(float(cat_pred_matrix[:, c_idx].sum()), 1)
            tot_rec = int(cat_rec_matrix[:, c_idx].sum())
            by_category.append({
                "category": cat,
                "product_count": len(cat_to_cols[cat]),
                "total_predicted_units": tot_pred,
                "total_recommended_stock": tot_rec,
                "avg_daily_recommended": round(tot_rec / horizon, 1),
                "daily": [
                    {
                        "date": target_dates[idx].isoformat(),
                        "predicted_units": round(float(cat_pred_matrix[idx, c_idx]), 1),
                        "recommended_stock": int(cat_rec_matrix[idx, c_idx]),
                    }
                    for idx in range(horizon)
                ],
            })
        by_category.sort(key=lambda r: (-r["total_recommended_stock"], -r["total_predicted_units"], r["category"]))

        by_product: list[dict[str, Any]] = []
        for col_j in range(n_prods):
            tot_pred = round(float(prod_pred_matrix[:, col_j].sum()), 1)
            tot_rec = int(prod_rec_matrix[:, col_j].sum())
            avg_pred_day = float(prod_pred_matrix[:, col_j].mean())
            hist_avg = float(recent_avg_28[col_j])
            trend_pct = round(((avg_pred_day - hist_avg) / hist_avg) * 100.0, 1) if hist_avg > 0.05 else 0.0
            by_product.append({
                "product_id": prod_ids[col_j],
                "product_name": prod_names[col_j],
                "category": prod_cats[col_j],
                "total_predicted_units": tot_pred,
                "total_recommended_stock": tot_rec,
                "avg_daily_recommended": round(tot_rec / horizon, 1),
                "recent_daily_avg": round(hist_avg, 2),
                "trend_percent": trend_pct,
                "is_fallback": is_fallback[col_j],
                "daily": [
                    {
                        "date": target_dates[idx].isoformat(),
                        "predicted_units": round(float(prod_pred_matrix[idx, col_j]), 1),
                        "recommended_stock": int(prod_rec_matrix[idx, col_j]),
                    }
                    for idx in range(horizon)
                ],
            })
        by_product.sort(key=lambda r: (-r["total_recommended_stock"], -r["total_predicted_units"], r["product_name"]))

        total_pred_all = round(float(cat_pred_matrix.sum()), 1)
        total_rec_all = int(cat_rec_matrix.sum())
        peak_day_raw = max(daily_totals, key=lambda d: (d["recommended_stock"], d["predicted_units"]))
        top_cat = by_category[0]
        top_prod = by_product[0]
        metrics = self.meta.get("metrics", {})

        return {
            "connected": True,
            "has_history": True,
            "summary": {
                "from": from_str,
                "to": to_str,
                "days": horizon,
                "total_predicted_units": total_pred_all,
                "total_recommended_stock": total_rec_all,
                "avg_daily_recommended": round(total_rec_all / horizon, 1),
                "peak_day": {
                    "date": peak_day_raw["date"],
                    "day_name": peak_day_raw["day_name"],
                    "predicted_units": peak_day_raw["predicted_units"],
                    "recommended_stock": peak_day_raw["recommended_stock"],
                },
                "top_category": {
                    "category": top_cat["category"],
                    "total_recommended_stock": top_cat["total_recommended_stock"],
                    "total_predicted_units": top_cat["total_predicted_units"],
                },
                "top_product": {
                    "product_id": top_prod["product_id"],
                    "product_name": top_prod["product_name"],
                    "category": top_prod["category"],
                    "total_recommended_stock": top_prod["total_recommended_stock"],
                    "total_predicted_units": top_prod["total_predicted_units"],
                },
            },
            "daily_totals": daily_totals,
            "by_category": by_category,
            "by_product": by_product,
            "model_info": {
                "model_name": str(self.meta.get("model_name", "Ridge (alpha=300.0)")),
                "model_family": str(self.meta.get("model_family", "sklearn_linear")),
                "granularity": str(self.meta.get("granularity", "Per Kategori x 7 Hari")),
                "format": "ONNX",
                "regular_max_units": self.bulk_max_units,
                "r2_score": float(metrics.get("R2", 0.0)),
                "weekly_r2_score": float(metrics.get("Weekly_R2", metrics.get("R2", 0.0))),
                "cat_7d_accuracy_pct": float(metrics.get("Cat_7d_Acc(%)", 0.0)),
                "total_7d_accuracy_pct": float(metrics.get("Total_7d_Acc(%)", 0.0)),
                "cat_7d_mae": float(metrics.get("MAE", 0.0)),
                "cat_7d_rmse": float(metrics.get("RMSE", 0.0)),
                "last_history_date": last_hist_dt.isoformat(),
                "history_days_used": history_days_used,
                "history_gap_days": history_gap_days,
            },
        }
