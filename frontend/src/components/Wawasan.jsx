import { useState } from 'react';
import api from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { angka, daysAgo, isoDate, rupiah } from '../lib/format';
import { ErrorState, Segmented, Spinner } from './ui';

// Wawasan penjualan. Cara hitung mengikuti analisis tim DS (folder data-science), angkanya dihitung langsung dari database.
const PERIODE = [
  { value: '30', label: '30 hari', range: () => ({ from: daysAgo(29), to: isoDate() }), teks: '30 hari terakhir' },
  { value: '90', label: '90 hari', range: () => ({ from: daysAgo(89), to: isoDate() }), teks: '90 hari terakhir' },
  { value: 'semua', label: 'Semua', range: () => ({}), teks: 'semua data' },
];

function Bagian({ judul, children }) {
  return (
    <div className="border-t border-garis pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-2 font-bold">{judul}</h3>
      {children}
    </div>
  );
}

function PolaHari({ data }) {
  const max = Math.max(...data.by_weekday.map((d) => d.avg_revenue), 1);
  const { weekend_avg, weekday_avg, diff_percent } = data.weekend_vs_weekday;
  return (
    <div>
      <h3 className="font-bold">Rata-rata uang masuk per hari</h3>
      <p className="mb-4 text-[13px] text-saus-3">Dari hari yang ada penjualannya.</p>
      <ul className="space-y-2.5">
        {data.by_weekday.map((d) => {
          const ramai = data.busiest_day?.day === d.day;
          const sepi = data.quietest_day?.day === d.day;
          return (
            <li key={d.day} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 text-sm sm:text-[15px]">
              <span className={ramai ? 'font-bold' : 'text-saus-2'}>{d.day}</span>
              <span className="h-3 rounded-full bg-garis">
                <span
                  className={`block h-3 rounded-full ${ramai ? 'bg-saus' : 'bg-panko'}`}
                  style={{ width: `${(d.avg_revenue / max) * 100}%` }}
                />
              </span>
              <span className={`text-right ${ramai ? 'font-bold' : 'font-medium'}`}>
                {d.days ? rupiah(d.avg_revenue) : 'Belum ada'}
                {ramai && <span className="ml-2 hidden rounded-full bg-saus px-2 py-0.5 text-xs font-semibold text-nasi sm:inline">Paling ramai</span>}
                {sepi && <span className="ml-2 hidden rounded-full bg-garis px-2 py-0.5 text-xs font-semibold text-saus-2 sm:inline">Paling sepi</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {diff_percent !== null && (
        <p className="mt-4 rounded-xl bg-panko-muda px-4 py-3 text-sm leading-relaxed">
          Jumat–Minggu rata-rata <b>{rupiah(weekend_avg)}</b> per hari,{' '}
          {diff_percent >= 0
            ? <><b>{angka(diff_percent)}% lebih ramai</b> dari Senin–Kamis ({rupiah(weekday_avg)}). Siapkan stok dan tenaga lebih banyak untuk akhir pekan.</>
            : <><b>{angka(-diff_percent)}% lebih sepi</b> dari Senin–Kamis ({rupiah(weekday_avg)}).</>}
        </p>
      )}
    </div>
  );
}

export default function WawasanPenjualan() {
  const [periode, setPeriode] = useState('90');
  const pilihan = PERIODE.find((p) => p.value === periode);

  const wawasan = useFetch(
    () => api.get('/reports/insights', { params: pilihan.range() }).then((r) => r.data.data),
    [periode]
  );
  const d = wawasan.data;

  return (
    <div className="card p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-bold">
            Wawasan penjualan {wawasan.loading && d && <Spinner />}
          </h2>
          <p className="text-[13px] text-saus-3">
            {pilihan.teks.charAt(0).toUpperCase() + pilihan.teks.slice(1)}
            {d?.has_sales ? `, ${angka(d.days_recorded)} hari ada penjualan` : ''}. Cara hitung mengikuti analisis tim data.
          </p>
        </div>
        <Segmented options={PERIODE} value={periode} onChange={setPeriode} />
      </div>

      {wawasan.error ? (
        <ErrorState message={wawasan.error} onRetry={wawasan.reload} />
      ) : !d ? (
        <p className="flex items-center gap-2 py-6 text-sm text-saus-2"><Spinner /> Menghitung wawasan...</p>
      ) : !d.has_sales ? (
        <p className="py-6 text-sm text-saus-2">Belum ada penjualan {pilihan.teks}. Pilih periode lain.</p>
      ) : (
        <div className={`grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10 ${wawasan.loading ? 'opacity-60' : ''}`}>
          <PolaHari data={d} />

          <div className="space-y-4">
            {d.lowest_products.length > 0 && (
              <Bagian judul="Menu kurang laku">
                <ol className="space-y-2">
                  {d.lowest_products.map((m) => (
                    <li key={m.product_name} className="flex items-baseline justify-between gap-3 text-sm sm:text-[15px]">
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-semibold">{m.product_name}</span>
                        <span className="block text-[13px] text-saus-3">{angka(m.units_sold)} porsi</span>
                      </span>
                      <span className="shrink-0 font-bold">{rupiah(m.revenue)}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-[13px] text-saus-2">Uang masuknya paling kecil. Bisa dicoba promo, dijadikan paket, atau dievaluasi.</p>
              </Bagian>
            )}

            <Bagian judul={`Pesanan besar (lebih dari ${d.bulk_orders.min_units - 1} porsi)`}>
              {d.bulk_orders.lines ? (
                <p className="text-sm leading-relaxed sm:text-[15px]">
                  Hanya <b>{angka(d.bulk_orders.share_lines_percent)}%</b> dari penjualan, tapi menyumbang{' '}
                  <b className="text-daun">{angka(d.bulk_orders.share_revenue_percent)}% uang masuk</b> ({rupiah(d.bulk_orders.revenue)}).
                  Paket atau pre-order katering layak disiapkan.
                </p>
              ) : (
                <p className="text-sm text-saus-2">Belum ada pesanan besar pada periode ini.</p>
              )}
            </Bagian>

            <Bagian judul="Menu andalan">
              <p className="text-sm leading-relaxed sm:text-[15px]">
                <b>{angka(d.concentration.products_for_80_percent)} dari {angka(d.concentration.products_sold)} menu</b> yang terjual
                menghasilkan 80% uang masuk.
              </p>
            </Bagian>
          </div>
        </div>
      )}
    </div>
  );
}
