import { useMemo, useState } from 'react';
import api from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { addDays, angka, isoDate, namaHari, tanggal, tanggalPendek } from '../lib/format';
import { Badge, bukaPilihan, ErrorState, Icon, InfoBanner, Segmented, Spinner } from './ui';

const PRESET = [
  { value: '1', label: 'Besok', days: 1 },
  { value: '7', label: '7 hari', days: 7 },
  { value: '14', label: '14 hari', days: 14 },
];

const MAX_DAYS = 31;

function IkonBintangAI() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="gemini-sparkle-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        fill="url(#gemini-sparkle-grad)"
        d="M12 2C12.7 7.6 16.4 11.3 22 12C16.4 12.7 12.7 16.4 12 22C11.3 16.4 7.6 12.7 2 12C7.6 11.3 11.3 7.6 12 2Z"
      />
    </svg>
  );
}

const diffDays = (from, to) => {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
};

function GrafikProyeksi({ data, kategoriAktif, onResetKategori }) {
  const [pilih, setPilih] = useState(null);
  const items = useMemo(() => {
    return data.map((d) => {
      if (!kategoriAktif) return d;
      const cat = d.by_category?.find((c) => c.category === kategoriAktif);
      return {
        ...d,
        predicted_units: cat ? cat.predicted_units : 0,
        recommended_stock: cat ? cat.recommended_stock : 0,
      };
    });
  }, [data, kategoriAktif]);

  const max = Math.max(...items.map((d) => d.recommended_stock), 1);
  const peakVal = Math.max(...items.map((d) => d.recommended_stock), 0);
  const totalRec = items.reduce((s, d) => s + d.recommended_stock, 0);
  const rapat = items.length > 10;

  return (
    <div className="rounded-2xl bg-kubis/55 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold">
            Proyeksi stok {items.length} hari {kategoriAktif ? `· ${kategoriAktif}` : ''}
          </h3>
          <p className="text-xs text-saus-3">Saran stok aman harian (pesanan reguler ≤10 porsi)</p>
        </div>
        <div className="flex items-center gap-2">
          {kategoriAktif && (
            <button type="button" className="tautan text-xs" onClick={onResetKategori}>
              Semua kategori
            </button>
          )}
          <span className="text-sm font-semibold text-saus-2">Total {angka(totalRec)} porsi</span>
        </div>
      </div>

      <div
        className={`flex h-44 items-end sm:h-48 ${rapat ? 'gap-1' : 'gap-2 sm:gap-3'}`}
        aria-label={`Grafik proyeksi stok ${items.length} hari`}
        onMouseLeave={() => setPilih(null)}
      >
        {items.map((d, i) => {
          const isPeak = d.recommended_stock > 0 && d.recommended_stock === peakVal;
          const tampil = pilih === i;
          const posisi = i < 2 ? 'left-0' : i > items.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2';
          return (
            <button
              type="button"
              key={d.date}
              className="flex h-full min-w-0 flex-1 cursor-default flex-col items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saus"
              aria-label={`${tanggal(d.date)}: saran ${angka(d.recommended_stock)} porsi`}
              onMouseEnter={() => setPilih(i)}
              onFocus={() => setPilih(i)}
              onBlur={() => setPilih(null)}
              onClick={() => setPilih(tampil ? null : i)}
            >
              <div className="flex w-full flex-1 flex-col items-center justify-end gap-1">
                {!rapat && (
                  <span className={`text-[11px] sm:text-xs ${isPeak ? 'font-bold text-saus' : 'font-medium text-saus-2'}`}>
                    {angka(d.recommended_stock)}
                  </span>
                )}
                <div
                  className={`relative w-full ${d.recommended_stock ? 'rounded-[10px]' : 'rounded-full'} ${
                    tampil || isPeak ? 'bg-saus' : d.recommended_stock ? 'bg-panko' : 'bg-garis'
                  }`}
                  style={{ height: d.recommended_stock ? `max(8px, calc(${(d.recommended_stock / max) * 100}% - 22px))` : 4 }}
                >
                  {tampil && (
                    <span className={`pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-saus px-3 py-1.5 text-left text-nasi shadow-lg ${posisi}`}>
                      <span className="block text-xs">{d.day_name}, {tanggalPendek(d.date)}</span>
                      <span className="block text-sm font-bold">Saran stok: {angka(d.recommended_stock)} porsi</span>
                      <span className="block text-[11px] text-garis">Prediksi dasar: {angka(Math.round(d.predicted_units))} porsi</span>
                    </span>
                  )}
                </div>
              </div>
              <span className={`truncate text-[11px] sm:text-xs ${isPeak || tampil ? 'font-bold text-saus' : 'font-medium text-saus-2'}`}>
                {rapat ? Number(d.date.slice(8)) : `${namaHari(d.date)} ${Number(d.date.slice(8))}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PilihRentang({ label, value, onChange, min, max }) {
  return (
    <div className="chip relative h-11 min-h-11 gap-2 px-3 text-sm focus-within:border-saus">
      <Icon name="calendar" size={16} />
      <span className="text-saus-3">{label}:</span>
      <span className="font-bold">{tanggalPendek(value)}</span>
      <input
        type="date"
        onClick={bukaPilihan}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={value}
        min={min}
        max={max}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label={`${label} tanggal prediksi`}
      />
    </div>
  );
}

export default function PrediksiStok() {
  const besok = addDays(isoDate(), 1);
  const [preset, setPreset] = useState('7');
  const [from, setFrom] = useState(besok);
  const [to, setTo] = useState(addDays(besok, 6));
  const [kategoriAktif, setKategoriAktif] = useState('');
  const [cari, setCari] = useState('');
  const [tampilSemua, setTampilSemua] = useState(false);

  const pilihPreset = (val) => {
    const p = PRESET.find((x) => x.value === val);
    if (!p) return;
    setPreset(val);
    setFrom(besok);
    setTo(addDays(besok, p.days - 1));
  };

  const ubahFrom = (newFrom) => {
    setPreset('custom');
    setFrom(newFrom);
    if (newFrom > to) {
      setTo(newFrom);
    } else if (diffDays(newFrom, to) + 1 > MAX_DAYS) {
      setTo(addDays(newFrom, MAX_DAYS - 1));
    }
  };

  const ubahTo = (newTo) => {
    setPreset('custom');
    if (newTo < from) {
      setFrom(newTo);
      setTo(newTo);
    } else if (diffDays(from, newTo) + 1 > MAX_DAYS) {
      setTo(addDays(from, MAX_DAYS - 1));
    } else {
      setTo(newTo);
    }
  };

  const forecast = useFetch(
    () => api.get('/reports/stock-forecast', { params: { from, to } }).then((r) => r.data.data),
    [from, to]
  );
  const d = forecast.data;

  const menuTersaring = useMemo(() => {
    if (!d?.by_product) return [];
    const q = cari.trim().toLowerCase();
    return d.by_product.filter((p) => {
      if (kategoriAktif && p.category !== kategoriAktif) return false;
      if (q && !p.product_name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [d, kategoriAktif, cari]);

  const menuTampil = tampilSemua ? menuTersaring : menuTersaring.slice(0, 12);
  const maxCat = Math.max(...(d?.by_category?.map((c) => c.total_recommended_stock) || [1]), 1);

  return (
    <div className="card p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              Prediksi kebutuhan stok {forecast.loading && d && <Spinner />}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-linear-to-r from-blue-50 via-purple-50 to-rose-50 px-2.5 py-0.5 text-lg font-semibold text-indigo-700">
              <IkonBintangAI className="size-8" /> {/* atau w-6 h-6 */}
              AI prediction
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={PRESET} value={preset} onChange={pilihPreset} />
          <PilihRentang label="Dari" value={from} onChange={ubahFrom} />
          <PilihRentang label="Sampai" value={to} onChange={ubahTo} min={from} max={addDays(from, MAX_DAYS - 1)} />
        </div>
      </div>

      {forecast.error ? (
        <ErrorState message={forecast.error} onRetry={forecast.reload} />
      ) : !d ? (
        <p className="flex items-center gap-2 py-6 text-sm text-saus-2"><Spinner /> Menghitung prediksi stok...</p>
      ) : !d.connected ? (
        <InfoBanner>{d.message || 'Layanan prediksi stok belum tersambung ke layanan AI.'}</InfoBanner>
      ) : !d.has_history ? (
        <InfoBanner>{d.message || 'Belum ada histori transaksi reguler yang cukup untuk prediksi.'}</InfoBanner>
      ) : (
        <div className={`space-y-5 ${forecast.loading ? 'opacity-60' : ''}`}>
          {/* 3 kartu ringkasan */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-panko-muda px-4 py-3.5">
              <p className="text-xs font-semibold text-saus-2">Total saran stok ({d.summary.days} hari)</p>
              <p className="mt-1 font-display text-2xl font-black text-saus">{angka(d.summary.total_recommended_stock)} porsi</p>
              <p className="mt-0.5 text-xs text-saus-2">
                Prediksi dasar {angka(Math.round(d.summary.total_predicted_units))} porsi · rata-rata {angka(d.summary.avg_daily_recommended)}/hari
              </p>
            </div>
            <div className="rounded-2xl bg-kubis px-4 py-3.5">
              <p className="text-xs font-semibold text-saus-2">Hari terpadat</p>
              <p className="mt-1 font-display text-2xl font-black text-saus">
                {d.summary.peak_day.day_name}, {tanggalPendek(d.summary.peak_day.date)}
              </p>
              <p className="mt-0.5 text-xs text-saus-2">
                Saran {angka(d.summary.peak_day.recommended_stock)} porsi (prediksi {angka(Math.round(d.summary.peak_day.predicted_units))})
              </p>
            </div>
            <div className="rounded-2xl bg-daun-muda px-4 py-3.5">
              <p className="text-xs font-semibold text-saus-2">Kategori tertinggi</p>
              <p className="mt-1 font-display text-2xl font-black text-saus">{d.summary.top_category.category}</p>
              <p className="mt-0.5 text-xs text-saus-2">
                {angka(d.summary.top_category.total_recommended_stock)} porsi · {d.summary.top_product.product_name} teratas
              </p>
            </div>
          </div>

          {/* Grafik proyeksi harian (disembunyikan saat filter Besok / rentang 1 hari) */}
          {preset !== '1' && d.daily_totals.length > 1 && (
            <GrafikProyeksi
              data={d.daily_totals}
              kategoriAktif={kategoriAktif}
              onResetKategori={() => setKategoriAktif('')}
            />
          )}

          {/* Rincian per kategori dan per menu */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-8">
            {/* Per kategori */}
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-bold">Per kategori ({d.by_category.length})</h3>
                {kategoriAktif && (
                  <button type="button" className="tautan text-xs" onClick={() => setKategoriAktif('')}>
                    Reset filter
                  </button>
                )}
              </div>
              <ul className="space-y-2">
                {d.by_category.map((c) => {
                  const aktif = kategoriAktif === c.category;
                  return (
                    <li key={c.category}>
                      <button
                        type="button"
                        onClick={() => setKategoriAktif(aktif ? '' : c.category)}
                        className={`w-full cursor-pointer rounded-2xl border-[1.5px] px-3.5 py-2.5 text-left transition ${
                          aktif ? 'border-saus bg-panko-muda/70' : 'border-garis/70 bg-nasi hover:bg-kubis/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-bold">{c.category}</span>
                          <Badge tone="daun">{angka(c.total_recommended_stock)} Porsi</Badge>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-garis">
                          <div
                            className={`h-2 rounded-full ${aktif ? 'bg-saus' : 'bg-panko'}`}
                            style={{ width: `${Math.max(4, (c.total_recommended_stock / maxCat) * 100)}%` }}
                          />
                        </div>
                        <p className="mt-1 flex justify-between text-xs text-saus-3">
                          <span>{c.product_count} menu · rata-rata {angka(c.avg_daily_recommended)}/hari</span>
                          <span>
                            Klik untuk melihat detail produk
                          </span>
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Per menu */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">
                  Per menu ({menuTersaring.length})
                  {kategoriAktif && <span className="ml-1.5 text-sm font-medium text-saus-3">· {kategoriAktif}</span>}
                </h3>
                <div className="relative w-full sm:w-56">
                  <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-saus-3" />
                  <input
                    type="search"
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                    placeholder="Cari nama menu..."
                    className="min-h-10 w-full rounded-xl border-[1.5px] border-garis bg-nasi pl-9 pr-3 text-sm outline-none focus:border-saus"
                    aria-label="Cari menu di prediksi stok"
                  />
                </div>
              </div>

              {menuTersaring.length === 0 ? (
                <p className="rounded-2xl bg-kubis px-4 py-6 text-center text-sm text-saus-2">
                  Tidak ada menu yang cocok dengan pencarian.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-garis border-y border-garis">
                    {menuTampil.map((m) => (
                      <li key={m.product_id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold leading-snug">{m.product_name}</span>
                            {m.is_fallback && <Badge tone="panko">Menu baru</Badge>}
                          </div>
                          <p className="text-xs text-saus-3">
                            {m.category} · hist {angka(m.recent_daily_avg)}/hari · prediksi {angka(Math.round(m.total_predicted_units))} porsi
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <Badge tone="daun">{angka(m.total_recommended_stock)} porsi</Badge>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {menuTersaring.length > 12 && (
                    <button
                      type="button"
                      className="btn-ghost mt-3 w-full"
                      onClick={() => setTampilSemua((v) => !v)}
                    >
                      {tampilSemua ? 'Tampilkan ringkas (12 menu)' : `Tampilkan semua (${menuTersaring.length} menu)`}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
