import { useState } from 'react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { useIsDesktop } from '../lib/useMedia';
import { Badge, bukaPilihan, ErrorState, Icon, Loading, Modal, PanelForm, PilihBulan, Spinner } from '../components/ui';
import { angka, bulanTahun, hariTanggal, isoDate, monthRange, rupiah, tanggal } from '../lib/format';

// Riwayat pengeluaran (tab di halaman Riwayat, khusus admin). Satu daftar dan satu form untuk semua pengeluaran.
// Jenisnya menentukan cara dihitung: Bahan dan Kemasan = modal (mengurangi laba kotor),
// selain itu = biaya operasional (mengurangi laba bersih).
const JENIS = [
  { value: 'Bahan', kind: 'modal', contoh: 'Isi dagangan: minuman saset (Good Day, Milo, Pop Ice, dll), susu, keju, es batu, daging dan kulit dimsum, minyak, saus' },
  { value: 'Kemasan', kind: 'modal', contoh: 'Wadah untuk pembeli: gelas plastik, tutup gelas, sedotan, kotak dimsum, kantong plastik' },
  { value: 'Gaji', kind: 'pengeluaran', contoh: 'Gaji karyawan' },
  { value: 'Listrik', kind: 'pengeluaran', contoh: 'Token atau tagihan listrik' },
  { value: 'Gas', kind: 'pengeluaran', contoh: 'Isi ulang tabung gas' },
  { value: 'Sewa', kind: 'pengeluaran', contoh: 'Sewa tempat usaha' },
  { value: 'Lainnya', kind: 'pengeluaran', contoh: 'Air, internet, perbaikan, dan lain-lain' },
];
// Kelompokkan catatan per tanggal (data sudah urut dari terbaru)
const perTanggal = (list) => {
  const out = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (last && last.date === e.date) { last.rows.push(e); last.total += e.amount; } else out.push({ date: e.date, rows: [e], total: e.amount });
  }
  return out;
};

const kindDari = (category, asal) => {
  // Catatan lama "Lainnya" yang dulu dicatat sebagai modal tetap modal
  if (category === 'Lainnya' && asal === 'modal') return 'modal';
  return JENIS.find((j) => j.value === category)?.kind || 'pengeluaran';
};

const geserBulan = (s, n) => {
  const [y, m] = s.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

export default function RiwayatPengeluaran() {
  const desktop = useIsDesktop();
  const today = isoDate();
  const [bulan, setBulan] = useState(`${today.slice(0, 7)}-01`);
  const range = monthRange(bulan);
  const data = useFetch(() => api.get('/expenses', { params: range }).then((r) => r.data), [bulan]);
  // Kategori menu untuk pilihan "Untuk menu" pada bahan dan kemasan
  const menu = useFetch(() => api.get('/products').then((r) => r.data.data));
  const kategoriMenu = [...new Set((menu.data || []).map((p) => p.category))].sort();

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [hapus, setHapus] = useState(false);
  const [error, setError] = useState('');

  const bulanIni = bulan.slice(0, 7) === today.slice(0, 7);
  const open = (e) => {
    setError('');
    setHapus(false);
    setForm(e
      ? { ...e, asal: e.kind, note: e.note || '', for_category: e.for_category || '' }
      : { date: bulanIni ? today : range.from, category: '', for_category: '', amount: '', note: '' });
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const tutupForm = () => !saving && setForm(null);
  const kind = form ? kindDari(form.category, form.asal) : null;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.category) return setError('Pilih jenisnya dulu.');
    setError('');
    setSaving(true);
    try {
      const body = { kind, date: form.date, category: form.category, amount: Number(form.amount), note: form.note };
      if (kind === 'modal') body.for_category = form.for_category;
      const res = form.id ? await api.put(`/expenses/${form.id}`, body) : await api.post('/expenses', body);
      toast.success(form.id ? 'Pengeluaran diperbarui.' : 'Pengeluaran disimpan.');
      setForm(null);
      // Pindah ke bulan catatan yang baru disimpan supaya langsung terlihat
      if (form.date.slice(0, 7) !== bulan.slice(0, 7)) setBulan(`${form.date.slice(0, 7)}-01`);
      else data.reload();
      return res;
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const hapusCatatan = async () => {
    setSaving(true);
    try {
      await api.delete(`/expenses/${form.id}`);
      toast.success('Pengeluaran dihapus.');
      setForm(null);
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const judulForm = form?.id ? 'Ubah pengeluaran' : 'Catat pengeluaran';
  const isiForm = form && (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="etanggal">Tanggal</label>
        <input id="etanggal" type="date" className="input" value={form.date} onClick={bukaPilihan} onChange={set('date')} required />
      </div>
      <fieldset>
        <legend className="label">Jenis</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {JENIS.map((j) => (
            <button
              type="button"
              key={j.value}
              onClick={() => setForm({ ...form, category: j.value })}
              aria-pressed={form.category === j.value}
              className={`chip justify-center ${form.category === j.value ? 'chip-aktif' : ''}`}
            >
              {j.value}
            </button>
          ))}
        </div>
        {form.category && (
          <p className="mt-1.5 text-xs text-saus-2">
            {JENIS.find((j) => j.value === form.category)?.contoh}.{' '}
            {kind === 'modal' ? 'Dihitung sebagai modal (mengurangi laba kotor).' : 'Dihitung sebagai biaya operasional (mengurangi laba bersih).'}
          </p>
        )}
      </fieldset>
      {kind === 'modal' && (
        <div>
          <label className="label" htmlFor="euntuk">Untuk menu</label>
          <select id="euntuk" className="input" value={form.for_category} onChange={set('for_category')}>
            <option value="">Semua menu</option>
            {kategoriMenu.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <p className="mt-1.5 text-xs text-saus-2">Boleh dibiarkan Semua menu. Kalau dipilih, laba kotor per kategori di Beranda jadi lebih tepat.</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="ejumlah">Jumlah</label>
        <input id="ejumlah" type="number" min="1" step="1" inputMode="numeric" className="input" placeholder="Rp" value={form.amount} onChange={set('amount')} required />
        {Number(form.amount) > 0 && <p className="mt-1.5 text-xs font-semibold text-saus-2">{rupiah(form.amount)}</p>}
      </div>
      <div>
        <label className="label" htmlFor="ecatatan">Catatan (boleh kosong)</label>
        <input id="ecatatan" className="input" value={form.note} onChange={set('note')} maxLength={200} placeholder="Misalnya: daging 5 kg" />
      </div>
      <p className="rounded-[14px] bg-panko-muda px-3.5 py-3 text-[13px] leading-5">
        Belanja boleh dicatat setiap kali belanja. Gaji dan sewa boleh dicatat sekali sebulan dengan totalnya.
      </p>
      {error && <p className="rounded-[14px] bg-ume-muda px-3.5 py-3 text-sm font-semibold text-ume" role="alert">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" className="btn-ghost" disabled={saving} onClick={() => setForm(null)}>Batal</button>
        <button className="btn-primary flex-1" disabled={saving}>
          {saving && !hapus && <Spinner />} {saving && !hapus ? 'Menyimpan...' : form.id ? 'Simpan perubahan' : 'Simpan pengeluaran'}
        </button>
      </div>
      {form.id && (
        <div className="border-t border-garis pt-4">
          {hapus ? (
            <div className="space-y-2">
              <p className="text-sm">Hapus {form.category} {rupiah(form.amount)}? Laba akan dihitung ulang.</p>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost flex-1" disabled={saving} onClick={() => setHapus(false)}>Tidak jadi</button>
                <button type="button" className="btn-ume flex-1" disabled={saving} onClick={hapusCatatan}>{saving && <Spinner />} Ya, hapus</button>
              </div>
            </div>
          ) : (
            <button type="button" className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ume" onClick={() => setHapus(true)}>
              <Icon name="trash" size={18} /> Hapus catatan ini
            </button>
          )}
        </div>
      )}
    </form>
  );

  const list = data.data?.data || [];
  const meta = data.data?.meta;
  const perJenis = meta ? [...meta.modal.by_category, ...meta.pengeluaran.by_category] : [];

  return (
    <div className={`grid gap-6 ${form && desktop ? 'lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-5' : ''}`}>
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, -1))} aria-label="Bulan sebelumnya"><Icon name="chevL" /></button>
            <PilihBulan value={bulan} onChange={setBulan} max={today.slice(0, 7)} />
            <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, 1))} disabled={bulanIni} aria-label="Bulan berikutnya"><Icon name="chevR" /></button>
          </div>
          <button className="btn-primary" onClick={() => open(null)}><Icon name="plus" /> Catat pengeluaran</button>
        </div>

        {data.loading && !data.data ? (
          <Loading />
        ) : data.error ? (
          <ErrorState message={data.error} onRetry={data.reload} />
        ) : (
          <div className={`space-y-4 ${data.loading ? 'opacity-60' : ''}`}>
            <div className="card p-5 sm:p-6">
              <p className="text-[15px] text-saus-2">Total pengeluaran {bulanTahun(bulan)}</p>
              <p className="mt-1 font-display text-[36px] font-black leading-tight text-ume sm:text-[44px]">{rupiah(meta.modal.total + meta.pengeluaran.total)}</p>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <p className="flex items-center justify-between gap-3 rounded-xl bg-kubis px-3.5 py-2.5">
                  <span><span className="font-semibold">Modal</span> <span className="text-saus-3">(bahan, kemasan)</span></span>
                  <span className="font-bold">{rupiah(meta.modal.total)}</span>
                </p>
                <p className="flex items-center justify-between gap-3 rounded-xl bg-kubis px-3.5 py-2.5">
                  <span><span className="font-semibold">Operasional</span> <span className="text-saus-3">(gaji, sewa, dll)</span></span>
                  <span className="font-bold">{rupiah(meta.pengeluaran.total)}</span>
                </p>
              </div>
              {perJenis.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {perJenis.map((c, i) => (
                    <li key={`${c.category}-${i}`} className="rounded-full border border-garis px-3 py-1.5 text-[13px]">
                      <span className="font-semibold">{c.category}</span> {rupiah(c.amount)}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {list.length === 0 ? (
              <div className="card px-6 py-10 text-center">
                <p className="font-bold">Belum ada pengeluaran di {bulanTahun(bulan)}</p>
                <p className="mt-1 text-sm text-saus-2">Tekan Catat pengeluaran untuk memasukkan belanja bahan, gaji, listrik, gas, sewa, atau biaya lain.</p>
              </div>
            ) : (
              <div className="card px-4 pb-2 pt-4 sm:px-7 sm:pt-6">
                {perTanggal(list).map((k) => (
                  <section key={k.date} className="mb-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b-[1.5px] border-garis pb-2">
                      <h2 className="font-bold">{hariTanggal(k.date)}</h2>
                      <p className="text-[13px] text-saus-2">{angka(k.rows.length)} pengeluaran, {rupiah(k.total)}</p>
                    </div>
                    <ul className="divide-y divide-garis">
                      {k.rows.map((e) => (
                        <li key={e.id}>
                          <button
                            className={`grid w-full cursor-pointer grid-cols-[auto_1fr_auto_auto] items-center gap-x-3 gap-y-1 py-3 text-left hover:bg-kubis/60 sm:grid-cols-[96px_minmax(0,1fr)_140px_120px_120px_auto] sm:gap-x-4 ${form?.id === e.id ? 'bg-panko-muda' : ''}`}
                            onClick={() => open(e)}
                            aria-label={`Ubah pengeluaran ${e.category} ${tanggal(e.date)}`}
                          >
                            <span className="font-bold">{e.category}</span>
                            <span className="col-span-3 row-start-2 min-w-0 text-sm sm:col-span-1 sm:row-start-auto sm:text-[15px]">
                              <span className="block truncate">
                                {e.note || (e.kind === 'modal' ? 'Belanja' : 'Biaya operasional')}
                                {e.kind === 'modal' && e.for_category ? `, untuk ${e.for_category}` : ''}
                              </span>
                              <span className="block text-[13px] text-saus-2 sm:hidden">Dicatat {e.created_by_name || 'data contoh'}</span>
                            </span>
                            <span className="hidden truncate text-sm text-saus-2 sm:block">Dicatat {e.created_by_name || 'data contoh'}</span>
                            <span className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto">
                              <Badge tone={e.kind === 'modal' ? 'panko' : 'ume'}>{e.kind === 'modal' ? 'Modal' : 'Operasional'}</Badge>
                            </span>
                            <span className="text-right font-bold">{rupiah(e.amount)}</span>
                            <Icon name="chevR" size={18} className="text-saus-2" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
                <p className="pb-2 pt-1 text-[13px] text-saus-3">{angka(list.length)} catatan. Tekan satu baris untuk mengubah atau menghapus.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {form && desktop && <PanelForm title={judulForm} onClose={tutupForm}>{isiForm}</PanelForm>}
      {form && !desktop && <Modal title={judulForm} onClose={tutupForm}>{isiForm}</Modal>}
    </div>
  );
}
