import { useState } from 'react';
import api from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { bulanTahun, hariTanggal, isoDate, monthRange, rupiah } from '../lib/format';
import { ErrorState, Icon, Loading, PilihBulan } from './ui';
import { HitunganLaba } from '../pages/Beranda';

// Riwayat laba (tab di halaman Riwayat, khusus admin): hitungan laba bulan terpilih,
// lalu rincian per hari dari penjualan, modal, dan biaya operasional yang dicatat hari itu.
const geserBulan = (s, n) => {
  const [y, m] = s.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const rp = (n) => (n < 0 ? `−${rupiah(-n)}` : rupiah(n));

function Angka({ label, nilai, kurang, tebal }) {
  const warna = tebal ? (nilai < 0 ? 'text-ume' : 'text-daun') : '';
  return (
    <div className="flex items-baseline justify-between gap-3 sm:block">
      <p className="text-[13px] text-saus-2">{label}</p>
      <p className={`font-bold ${tebal ? 'text-[17px]' : ''} ${warna}`}>{kurang && nilai ? `− ${rupiah(nilai)}` : rp(nilai)}</p>
    </div>
  );
}

export default function RiwayatLaba() {
  const today = isoDate();
  const [bulan, setBulan] = useState(`${today.slice(0, 7)}-01`);
  const range = monthRange(bulan);
  const bulanIni = bulan.slice(0, 7) === today.slice(0, 7);

  const data = useFetch(async () => {
    const get = (url, params) => api.get(url, { params }).then((r) => r.data);
    const [summary, trend, catatan] = await Promise.all([
      get('/reports/summary', range),
      get('/reports/trend', { ...range, group: 'day' }),
      get('/expenses', range),
    ]);
    // Gabungkan per tanggal: uang masuk dari penjualan, modal dan biaya dari catatan pengeluaran
    const hari = new Map();
    const ambil = (d) => hari.get(d) || hari.set(d, { date: d, revenue: 0, modal: 0, biaya: 0 }).get(d);
    for (const t of trend.data) ambil(t.period).revenue = t.revenue;
    for (const e of catatan.data) ambil(e.date)[e.kind === 'modal' ? 'modal' : 'biaya'] += e.amount;
    const rows = [...hari.values()]
      .map((h) => ({ ...h, kotor: h.revenue - h.modal, bersih: h.revenue - h.modal - h.biaya }))
      .sort((a, b) => b.date.localeCompare(a.date));
    return { summary: summary.data, rows };
  }, [bulan]);
  const d = data.data;

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, -1))} aria-label="Bulan sebelumnya"><Icon name="chevL" /></button>
        <PilihBulan value={bulan} onChange={setBulan} max={today.slice(0, 7)} />
        <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, 1))} disabled={bulanIni} aria-label="Bulan berikutnya"><Icon name="chevR" /></button>
      </div>

      {data.loading && !d ? (
        <Loading text="Menghitung laba..." />
      ) : data.error ? (
        <ErrorState message={data.error} onRetry={data.reload} />
      ) : (
        <div className={`grid gap-4 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-5 ${data.loading ? 'opacity-60' : ''}`}>
          <div className="lg:sticky lg:top-[124px]">
            <HitunganLaba s={d.summary} periode={bulanTahun(bulan)} bulanan keBulan={() => {}} />
          </div>

          {d.rows.length === 0 ? (
            <div className="card px-6 py-10 text-center">
              <p className="font-bold">Belum ada penjualan atau pengeluaran di {bulanTahun(bulan)}</p>
            </div>
          ) : (
            <div className="card px-4 pb-2 pt-4 sm:px-7 sm:pt-6">
              <h2 className="text-[17px] font-bold">Laba per hari</h2>
              <p className="mb-3 text-[13px] text-saus-3">
                Dari yang dicatat pada hari itu. Hari belanja besar atau bayar gaji bisa terlihat rugi; hitungan sebulan penuh adalah gambaran yang paling tepat.
              </p>
              {d.rows.map((h) => (
                <section key={h.date} className="border-t-[1.5px] border-garis py-3">
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="font-bold">{hariTanggal(h.date)}</h3>
                    <p className={`text-sm font-bold ${h.bersih < 0 ? 'text-ume' : 'text-daun'}`}>{h.bersih < 0 ? 'Rugi' : 'Laba'} bersih {rupiah(Math.abs(h.bersih))}</p>
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-5 sm:gap-4">
                    <Angka label="Uang masuk" nilai={h.revenue} />
                    <Angka label="Modal" nilai={h.modal} kurang />
                    <Angka label="Laba kotor" nilai={h.kotor} tebal />
                    <Angka label="Biaya operasional" nilai={h.biaya} kurang />
                    <Angka label="Laba bersih" nilai={h.bersih} tebal />
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
