import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { bulanTahun, isoDate, monthRange, rupiah } from '../lib/format';
import { ErrorState, Icon, PageHeader, PilihBulan, Spinner } from '../components/ui';
import PrediksiStok from '../components/PrediksiStok';
import WawasanPenjualan from '../components/Wawasan';

// Halaman Analisis (khusus admin): bahan perencanaan. Beranda untuk pantauan harian,
// halaman ini untuk menyiapkan stok, membaca pola penjualan, dan melihat laba per kategori.

const geserBulan = (s, n) => {
  const [y, m] = s.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const RINGKAS = 5;

// Laba kotor per kategori menu untuk satu bulan
function LabaKategori() {
  const today = isoDate();
  const [bulan, setBulan] = useState(`${today.slice(0, 7)}-01`);
  const [semua, setSemua] = useState(false);
  const bulanIni = bulan.slice(0, 7) === today.slice(0, 7);

  const data = useFetch(() => api.get('/reports/summary', { params: monthRange(bulan) }).then((r) => r.data.data), [bulan]);
  const s = data.data;
  const rows = s?.by_category || [];
  const tampil = semua ? rows : rows.slice(0, RINGKAS);
  const max = Math.max(...rows.map((r) => Math.abs(r.gross_profit)), 1);

  return (
    <div className="card p-5 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold">Laba kotor per kategori {data.loading && s && <Spinner />}</h2>
          <p className="text-[13px] text-saus-3">Modal untuk semua menu dibagi sesuai uang masuk tiap kategori.</p>
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, -1))} aria-label="Bulan sebelumnya"><Icon name="chevL" /></button>
          <PilihBulan value={bulan} onChange={setBulan} max={today.slice(0, 7)} />
          <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, 1))} disabled={bulanIni} aria-label="Bulan berikutnya"><Icon name="chevR" /></button>
        </div>
      </div>

      {data.error ? (
        <ErrorState message={data.error} onRetry={data.reload} />
      ) : !s ? (
        <p className="flex items-center gap-2 py-6 text-sm text-saus-2"><Spinner /> Menghitung laba...</p>
      ) : !s.revenue ? (
        <p className="rounded-[14px] bg-kubis px-4 py-4 text-sm">Belum ada penjualan di {bulanTahun(bulan)}.</p>
      ) : !s.modal ? (
        <p className="rounded-[14px] bg-panko-muda px-4 py-3 text-sm leading-relaxed">
          Belum ada modal yang dicatat di {bulanTahun(bulan)}. Catat belanja bahan dan kemasan di{' '}
          <Link to="/riwayat?tab=pengeluaran" className="tautan">Riwayat, tab Pengeluaran</Link> supaya laba per kategori bisa dihitung.
        </p>
      ) : (
        <div className={data.loading ? 'opacity-60' : ''}>
          <ul className="space-y-3">
            {tampil.map((r) => (
              <li key={r.category} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
                <span className="font-semibold">{r.category}</span>
                <span className={`text-right font-bold ${r.gross_profit < 0 ? 'text-ume' : 'text-daun'}`}>{rupiah(r.gross_profit)}</span>
                <span className="col-span-2 h-2 rounded-full bg-garis">
                  <span className={`block h-2 rounded-full ${r.gross_profit < 0 ? 'bg-ume' : 'bg-daun'}`} style={{ width: `${(Math.abs(r.gross_profit) / max) * 100}%` }} />
                </span>
                <span className="col-span-2 text-[13px] text-saus-3">Uang masuk {rupiah(r.revenue)}, modal {rupiah(r.modal)}</span>
              </li>
            ))}
          </ul>
          {rows.length > RINGKAS && (
            <button type="button" className="btn-ghost mt-4 w-full" onClick={() => setSemua((v) => !v)}>
              {semua ? `Tampilkan ${RINGKAS} teratas` : `Tampilkan semua (${rows.length} kategori)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function Analisis() {
  return (
    <>
      <PageHeader
        title="Analisis"
        subtitle="Untuk merencanakan stok dan membaca pola penjualan. Setiap bagian punya periodenya sendiri."
      />
      <div className="space-y-4 sm:space-y-5">
        <PrediksiStok />
        <WawasanPenjualan />
        <LabaKategori />
      </div>
    </>
  );
}
