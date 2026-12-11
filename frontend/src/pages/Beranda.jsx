import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { photoUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/useFetch';
import { addDays, angka, bulanTahun, CARA_BAYAR, eachDay, hariTanggal, isoDate, jam, monthRange, namaHari, rupiah, sapaan, singkat, tanggal, tanggalPendek } from '../lib/format';
import { Badge, bukaPilihan, Empty, ErrorState, FotoMenu, Icon, Loading, Segmented } from '../components/ui';
import RincianPesanan from '../components/RincianPesanan';
import { TombolAsisten } from '../components/Asisten';

const MODE = [
  { value: 'hari', label: 'Hari' },
  { value: 'minggu', label: 'Minggu' },
  { value: 'bulan', label: 'Bulan' },
];

// Warna tiap cara bayar, dipakai di batang dan titik keterangan
const WARNA_BAYAR = { Cash: 'bg-saus', QRIS: 'bg-panko', Transfer: 'bg-daun' };

function Grafik({ data, sorot, judul }) {
  const [pilih, setPilih] = useState(null); // batang yang sedang disorot kursor / disentuh
  const max = Math.max(...data.map((d) => d.revenue), 1);
  const total = data.reduce((s, d) => s + d.revenue, 0);
  const rapat = data.length > 10;
  return (
    <div className="card p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 className="text-[17px] font-bold">{judul}</h2>
        <p className="text-sm font-medium text-saus-2">Total {rupiah(total)}</p>
      </div>
      <div
        className={`flex h-48 items-end sm:h-[200px] ${rapat ? 'gap-1' : 'gap-2 sm:gap-3'}`}
        aria-label={`${judul}, total ${rupiah(total)}`}
        onMouseLeave={() => setPilih(null)}
      >
        {data.map((d, i) => {
          const aktif = d.date === sorot;
          const tampil = pilih === i;
          // Kotak info di ujung kiri/kanan menempel ke tepi supaya tidak terpotong
          const posisi = i < 2 ? 'left-0' : i > data.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2';
          return (
            <button
              type="button"
              key={d.date}
              className="flex h-full min-w-0 flex-1 cursor-default flex-col items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saus"
              aria-label={`${tanggal(d.date)}: ${rupiah(d.revenue)}`}
              onMouseEnter={() => setPilih(i)}
              onFocus={() => setPilih(i)}
              onBlur={() => setPilih(null)}
              onClick={() => setPilih(tampil ? null : i)}
            >
              {/* Area batang: label angka menempel di atas batang */}
              <div className="flex w-full flex-1 flex-col items-center justify-end gap-1.5">
                {!rapat && (
                  <span className={`text-[11px] sm:text-xs ${aktif ? 'font-bold text-saus' : 'font-medium text-saus-2'}`}>
                    {d.revenue ? singkat(d.revenue) : 'Kosong'}
                  </span>
                )}
                <div
                  className={`relative w-full ${d.revenue ? 'rounded-[10px]' : 'rounded-full'} ${tampil || (aktif && d.revenue) ? 'bg-saus' : d.revenue ? 'bg-panko' : 'bg-garis'}`}
                  style={{ height: d.revenue ? `max(6px, calc(${(d.revenue / max) * 100}% - 22px))` : 4 }}
                >
                  {tampil && (
                    <span className={`pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-saus px-3 py-1.5 text-left text-nasi shadow-lg ${posisi}`}>
                      <span className="block text-xs">{tanggal(d.date)}</span>
                      <span className="block text-sm font-bold">{d.revenue ? rupiah(d.revenue) : 'Belum ada penjualan'}</span>
                    </span>
                  )}
                </div>
              </div>
              <span className={`truncate text-[11px] sm:text-[13px] ${aktif || tampil ? 'font-bold' : 'font-medium text-saus-2'}`}>
                {rapat ? Number(d.date.slice(8)) : d.date === isoDate() ? 'Hari ini' : namaHari(d.date)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BarisLaba({ label, children }) {
  return (
    <p className="flex items-center justify-between gap-3 py-2 text-[15px]">
      <span>{label}</span>
      <span className="shrink-0 whitespace-nowrap font-display text-lg font-bold">{children}</span>
    </p>
  );
}

// Tampilan Bulan: hitungan lengkap dari catatan asli (uang masuk, modal, laba kotor, biaya operasional, laba bersih).
// Tampilan Hari/Minggu: hanya perkiraan modal dan laba kotor. Modal ikut naik-turun dengan penjualan, jadi wajar
// diperkirakan per hari; gaji, sewa, dan biaya bulanan lain dibayar per bulan, jadi laba bersih hanya dihitung per bulan.
export function HitunganLaba({ s, periode, bulanan, keBulan }) {
  // Rupiah dengan tanda minus di depan, misalnya −Rp9.760.500
  const rp = (n) => (n < 0 ? `−${rupiah(-n)}` : rupiah(n));
  if (!bulanan) {
    const e = s.estimate;
    return (
      <div className="card p-5 sm:p-7">
        <h2 className="mb-2 text-[15px] text-saus-2">Hitungan laba {periode}</h2>
        <BarisLaba label="Uang masuk">{rupiah(s.revenue)}</BarisLaba>
        {e ? (
          <>
            <BarisLaba label={<Link to="/riwayat?tab=pengeluaran" className="tautan">Perkiraan modal (bahan, kemasan)</Link>}>− {rupiah(e.modal)}</BarisLaba>
            <div className="my-2 border-t-2 border-saus" />
            <p className="flex flex-wrap items-center justify-between gap-x-3 py-2">
              <span className={`text-[17px] font-bold ${e.gross_profit < 0 ? 'text-ume' : 'text-daun'}`}>
                {e.gross_profit < 0 ? 'Perkiraan rugi kotor' : 'Perkiraan laba kotor'}
              </span>
              <span className={`font-display text-[36px] font-black leading-none sm:text-[40px] ${e.gross_profit < 0 ? 'text-ume' : 'text-daun'}`}>
                {rupiah(Math.abs(e.gross_profit))}
              </span>
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-saus-2">
              Modal diperkirakan dari pola {bulanTahun(`${e.modal_basis_month}-01`)}, karena belanja tidak dicatat setiap hari.
              {s.modal > 0 && <> Belanja yang dicatat {periode}: {rupiah(s.modal)}.</>}
            </p>
          </>
        ) : (
          <p className="mt-3 rounded-[14px] bg-panko-muda px-4 py-3 text-sm leading-relaxed">
            Perkiraan laba kotor belum bisa dihitung. Perkiraan butuh satu bulan yang sudah selesai dengan penjualan
            minimal 7 hari dan catatan modal.
            {s.modal > 0 && <> Belanja yang dicatat {periode}: {rupiah(s.modal)}.</>}
          </p>
        )}
        <p className="mt-4 rounded-[14px] bg-kubis px-4 py-3 text-sm leading-relaxed">
          Gaji, sewa, listrik, dan gas dibayar per bulan, jadi <b>laba bersih dihitung per bulan</b>.{' '}
          <button className="tautan cursor-pointer" onClick={keBulan}>Lihat laba bulan ini</button>
        </p>
      </div>
    );
  }

  const kosong = !s.modal && !s.expenses;
  const bersih = s.net_profit;
  return (
    <div className="card p-5 sm:p-7">
      <h2 className="mb-2 text-[15px] text-saus-2">Hitungan laba {periode}</h2>
      <BarisLaba label="Uang masuk">{rupiah(s.revenue)}</BarisLaba>
      {kosong ? (
        <p className="mt-3 rounded-[14px] bg-panko-muda px-4 py-3 text-sm leading-relaxed">
          Belum ada modal dan pengeluaran yang dicatat bulan ini.{' '}
          Catat belanja bahan, gaji, listrik, gas, dan sewa di <Link to="/riwayat?tab=pengeluaran" className="tautan">Riwayat, tab Pengeluaran</Link> supaya laba bisa dihitung.
        </p>
      ) : (
        <>
          <BarisLaba label={<Link to="/riwayat?tab=pengeluaran" className="tautan">Modal (bahan, kemasan)</Link>}>− {rupiah(s.modal)}</BarisLaba>
          <div className="my-2 border-t-2 border-saus" />
          <BarisLaba label={<span className={`font-bold ${s.gross_profit < 0 ? 'text-ume' : 'text-daun'}`}>{s.gross_profit < 0 ? 'Rugi kotor' : 'Laba kotor'}</span>}>
            <span className={s.gross_profit < 0 ? 'text-ume' : ''}>{rp(s.gross_profit)}</span>
          </BarisLaba>
          <BarisLaba label={<Link to="/riwayat?tab=pengeluaran" className="tautan">Biaya operasional</Link>}>− {rupiah(s.expenses)}</BarisLaba>
          <div className="my-2 border-t-2 border-saus" />
          <p className="flex flex-wrap items-center justify-between gap-x-3 py-2">
            <span className={`text-[17px] font-bold ${bersih < 0 ? 'text-ume' : 'text-daun'}`}>{bersih < 0 ? 'Rugi bersih' : 'Laba bersih'}</span>
            <span className={`font-display text-[36px] font-black leading-none sm:text-[40px] ${bersih < 0 ? 'text-ume' : 'text-daun'}`}>
              {rupiah(Math.abs(bersih))}
            </span>
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-saus-2">
            Dari belanja dan pengeluaran yang dicatat bulan ini.
            {s.month_in_progress && ' Bulan ini belum selesai: gaji dan sewa sebulan mungkin sudah dicatat, tapi uang masuknya baru sampai hari ini.'}
          </p>
        </>
      )}
    </div>
  );
}

export default function Beranda() {
  const { user } = useAuth();
  const today = isoDate();
  const [mode, setMode] = useState('hari');
  const [date, setDate] = useState(today);
  const [rincian, setRincian] = useState(null);

  const range = mode === 'hari' ? { from: date, to: date } : mode === 'minggu' ? { from: addDays(date, -6), to: date } : monthRange(date);
  const grafikRange = mode === 'bulan' ? range : { from: addDays(date, -6), to: date };

  const dash = useFetch(async () => {
    const get = (url, params) => api.get(url, { params }).then((r) => r.data);
    const [summary, payments, top, trend, orders] = await Promise.all([
      get('/reports/summary', range),
      get('/reports/by-payment', range),
      get('/reports/top-products', { ...range, limit: 4 }),
      get('/reports/trend', { ...grafikRange, group: 'day' }),
      get('/orders', { ...range, limit: 5 }),
    ]);
    const byDay = new Map(trend.data.map((t) => [t.period, t.revenue]));
    const byPay = new Map(payments.data.map((p) => [p.payment_method, p]));
    return {
      summary: summary.data,
      payments: Object.keys(CARA_BAYAR).map((m) => byPay.get(m) || { payment_method: m, revenue: 0, orders: 0 }),
      top: top.data,
      grafik: eachDay(grafikRange.from, grafikRange.to).map((d) => ({ date: d, revenue: byDay.get(d) || 0 })),
      orders: orders.data,
    };
  }, [mode, date]);

  const periode =
    mode === 'hari' ? (date === today ? 'hari ini' : tanggal(date)) : mode === 'minggu' ? '7 hari terakhir' : bulanTahun(date);
  const d = dash.data;

  const pilihTanggal = (
    <div className="chip relative gap-2 px-3.5 focus-within:border-saus">
      <Icon name="calendar" size={18} />
      <span>{tanggalPendek(date)}<span className="hidden sm:inline"> {date.slice(0, 4)}</span></span>
      <Icon name="chevD" size={16} className="hidden text-saus-2 sm:block" />
      <input
        type="date"
        onClick={bukaPilihan}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={date}
        max={today}
        onChange={(e) => e.target.value && setDate(e.target.value)}
        aria-label="Pilih tanggal"
      />
    </div>
  );

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mb-6">
        <div>
          <h1 className="judul text-[28px] leading-tight sm:text-[34px]">{sapaan()}, {user.name.split(' ')[0]}</h1>
          <p className="mt-0.5 text-sm text-saus-2 sm:text-[15px]">{hariTanggal(today)}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Segmented options={MODE} value={mode} onChange={setMode} />
          {pilihTanggal}
          <TombolAsisten className="ml-1 hidden sm:inline-flex" />
          <Link to="/penjualan" className="btn-primary hidden sm:inline-flex">
            <Icon name="cart" /> Catat penjualan
          </Link>
        </div>
      </div>

      {dash.loading && !d ? (
        <Loading text="Menghitung ringkasan..." />
      ) : dash.error ? (
        <ErrorState message={dash.error} onRetry={dash.reload} />
      ) : (
        <div className={`space-y-4 sm:space-y-5 ${dash.loading ? 'opacity-60' : ''}`}>
          <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
            {/* Uang masuk dan pembagiannya per cara bayar */}
            <div className="card p-5 sm:p-8">
              <p className="text-[15px] text-saus-2">Uang masuk {periode}</p>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:mt-6">
                <p className="font-display text-[44px] font-black leading-none sm:text-[64px]">{rupiah(d.summary.revenue)}</p>
                <p className="text-sm text-saus-2 sm:text-[15px]">dari {angka(d.summary.orders)} penjualan, {angka(d.summary.units_sold)} porsi</p>
              </div>
              {d.summary.revenue > 0 && (
                <>
                  <div className="mt-5 flex h-3.5 gap-1.5 sm:mt-7" role="img" aria-label="Pembagian uang masuk per cara bayar">
                    {d.payments.filter((p) => p.revenue > 0).map((p) => (
                      <span key={p.payment_method} className={`rounded-full ${WARNA_BAYAR[p.payment_method]}`} style={{ flexGrow: p.revenue }} />
                    ))}
                  </div>
                  <ul className="mt-4 grid gap-2 sm:grid-cols-3 sm:gap-4">
                    {d.payments.map((p) => (
                      <li key={p.payment_method} className="flex items-center justify-between gap-3 sm:block">
                        <span className="flex items-center gap-2 text-sm">
                          <span className={`h-2.5 w-2.5 rounded-full ${WARNA_BAYAR[p.payment_method]}`} /> {CARA_BAYAR[p.payment_method]}
                        </span>
                        <span className="sm:mt-1.5 sm:block">
                          <span className="font-display text-lg font-bold sm:text-[22px]">{rupiah(p.revenue)}</span>
                          <span className="hidden text-[13px] text-saus-3 sm:block">{angka(p.orders)} penjualan</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Hitungan laba: uang masuk - modal = laba kotor, laba kotor - pengeluaran = laba bersih */}
            <HitunganLaba s={d.summary} periode={periode} bulanan={mode === 'bulan'} keBulan={() => setMode('bulan')} />
          </div>

          <Link to="/penjualan" className="btn-primary w-full sm:hidden">
            <Icon name="cart" /> Catat penjualan
          </Link>

          {d.summary.orders === 0 ? (
            <div className="card">
              <Empty title={`Belum ada penjualan ${periode}`}>
                Pilih tanggal lain di atas, atau tekan Catat penjualan untuk mulai mencatat.
              </Empty>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
                <Grafik data={d.grafik} sorot={date} judul={mode === 'bulan' ? `Uang masuk ${bulanTahun(date)}` : 'Uang masuk 7 hari terakhir'} />
                <div className="card p-5 sm:p-7">
                  <h2 className="mb-4 text-[17px] font-bold">Menu terlaris {periode}</h2>
                  <ol className="space-y-3.5">
                    {d.top.map((m) => (
                      <li key={m.product_id} className="flex items-center gap-3">
                        <FotoMenu name={m.product_name} src={photoUrl(m.product_id, m.photo_version)} className="h-11 w-11 shrink-0 rounded-xl text-sm" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 font-semibold leading-snug">{m.product_name}</span>
                          <span className="block text-[13px] text-saus-3">{angka(m.units_sold)} porsi</span>
                        </span>
                        <span className="font-bold">{rupiah(m.revenue)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="card px-5 py-5 sm:px-7">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h2 className="text-[17px] font-bold">Penjualan terakhir</h2>
                  <Link to="/riwayat" className="tautan flex min-h-11 items-center">
                    Lihat semua<span className="hidden sm:inline">&nbsp;riwayat</span>
                  </Link>
                </div>
                <ul className="divide-y divide-garis border-t border-garis">
                  {d.orders.map((o) => (
                    <li key={o.order_code}>
                      <button
                        className="grid min-h-[60px] w-full cursor-pointer grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-0.5 py-3 text-left hover:bg-kubis/60 sm:grid-cols-[72px_minmax(0,1fr)_140px_90px_auto_auto] sm:gap-x-4"
                        onClick={() => setRincian(o.order_code)}
                      >
                        <span className="font-bold">{o.time ? jam(o.time) : tanggal(o.date).slice(0, 6)}</span>
                        <span className="order-last col-span-3 truncate text-sm sm:order-none sm:col-span-1 sm:text-[15px]">{o.summary}</span>
                        <span className="hidden truncate text-sm text-saus-2 sm:block">Dicatat {o.created_by_name || 'data awal'}</span>
                        <span className="hidden sm:block"><Badge tone="daun">{CARA_BAYAR[o.payment_method]}</Badge></span>
                        <span className="text-right font-bold">{rupiah(o.total)}</span>
                        <Icon name="chevR" size={18} className="text-saus-2" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          <Link to="/analisis" className="card flex min-h-16 items-center gap-3 px-5 py-4 hover:bg-kubis/60 sm:px-7">
            <Icon name="sparkle" className="shrink-0 text-saus-2" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Prediksi stok dan wawasan penjualan</span>
              <span className="block text-sm text-saus-2">Ada di halaman Analisis, untuk menyiapkan stok dan membaca pola penjualan.</span>
            </span>
            <Icon name="chevR" size={18} className="shrink-0 text-saus-2" />
          </Link>
        </div>
      )}

      {rincian && <RincianPesanan code={rincian} onClose={() => setRincian(null)} onDeleted={dash.reload} />}
    </>
  );
}
