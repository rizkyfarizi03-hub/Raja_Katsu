import { useState } from 'react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../lib/api';
import { useFetch } from '../lib/useFetch';
import { useIsDesktop } from '../lib/useMedia';
import { bukaPilihan, ErrorState, Icon, Loading, Modal, PageHeader, PanelForm, Spinner } from '../components/ui';
import { angka, bulanTahun, isoDate, monthRange, rupiah, tanggal, tanggalPendek } from '../lib/format';

// Pengeluaran di luar modal menu. Bisa dicatat tiap kali bayar, atau sekali sebulan berupa total.
const JENIS = [
  { value: 'Gaji', contoh: 'Gaji karyawan' },
  { value: 'Listrik', contoh: 'Token atau tagihan listrik' },
  { value: 'Gas', contoh: 'Isi ulang tabung gas' },
  { value: 'Sewa', contoh: 'Sewa tempat usaha' },
  { value: 'Bahan', contoh: 'Kemasan, minyak, bumbu, dan bahan lain di luar modal menu' },
  { value: 'Lainnya', contoh: 'Air, internet, perbaikan, dan lain-lain' },
];

const geserBulan = (s, n) => {
  const [y, m] = s.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

export default function Pengeluaran() {
  const desktop = useIsDesktop();
  const today = isoDate();
  const [bulan, setBulan] = useState(`${today.slice(0, 7)}-01`);
  const range = monthRange(bulan);
  const data = useFetch(() => api.get('/expenses', { params: range }).then((r) => r.data), [bulan]);

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [hapus, setHapus] = useState(false);
  const [error, setError] = useState('');

  const bulanIni = bulan.slice(0, 7) === today.slice(0, 7);
  const open = (e) => {
    setError('');
    setHapus(false);
    setForm(e ? { ...e, note: e.note || '' } : { date: bulanIni ? today : range.from, category: '', amount: '', note: '' });
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const tutupForm = () => !saving && setForm(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.category) return setError('Pilih jenis pengeluaran dulu.');
    setError('');
    setSaving(true);
    try {
      const body = { date: form.date, category: form.category, amount: Number(form.amount), note: form.note };
      const res = form.id ? await api.put(`/expenses/${form.id}`, body) : await api.post('/expenses', body);
      toast.success(res.data.message);
      setForm(null);
      // Pindah ke bulan pengeluaran yang baru disimpan supaya langsung terlihat
      if (form.date.slice(0, 7) !== bulan.slice(0, 7)) setBulan(`${form.date.slice(0, 7)}-01`);
      else data.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const hapusPengeluaran = async () => {
    setSaving(true);
    try {
      const res = await api.delete(`/expenses/${form.id}`);
      toast.success(res.data.message);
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
        <label className="label" htmlFor="etanggal">Tanggal bayar</label>
        <input id="etanggal" type="date" className="input" value={form.date} onClick={bukaPilihan} onChange={set('date')} required />
      </div>
      <fieldset>
        <legend className="label">Jenis</legend>
        <div className="grid grid-cols-3 gap-2">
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
        {form.category && <p className="mt-1.5 text-xs text-saus-2">{JENIS.find((j) => j.value === form.category)?.contoh}</p>}
      </fieldset>
      <div>
        <label className="label" htmlFor="ejumlah">Jumlah</label>
        <input id="ejumlah" type="number" min="1" step="1" inputMode="numeric" className="input" placeholder="Rp" value={form.amount} onChange={set('amount')} required />
        {Number(form.amount) > 0 && <p className="mt-1.5 text-xs font-semibold text-saus-2">{rupiah(form.amount)}</p>}
      </div>
      <div>
        <label className="label" htmlFor="ecatatan">Catatan (boleh kosong)</label>
        <input id="ecatatan" className="input" value={form.note} onChange={set('note')} maxLength={200} placeholder="Misalnya: gaji Desember untuk 2 orang" />
      </div>
      <p className="rounded-[14px] bg-panko-muda px-3.5 py-3 text-[13px] leading-5">
        Biaya bulanan seperti gaji dan sewa boleh dicatat sekali dengan total sebulan. Biaya lain boleh dicatat tiap kali bayar.
      </p>
      {error && <p className="rounded-[14px] bg-ume-muda px-3.5 py-3 text-sm font-semibold text-ume" role="alert">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" className="btn-ghost" disabled={saving} onClick={() => setForm(null)}>Batal</button>
        <button className="btn-primary flex-1" disabled={saving}>{saving && !hapus && <Spinner />} {saving && !hapus ? 'Menyimpan...' : form.id ? 'Simpan perubahan' : 'Simpan pengeluaran'}</button>
      </div>
      {form.id && (
        <div className="border-t border-garis pt-4">
          {hapus ? (
            <div className="space-y-2">
              <p className="text-sm">Hapus pengeluaran {form.category} {rupiah(form.amount)}? Laba bersih akan dihitung ulang.</p>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost flex-1" disabled={saving} onClick={() => setHapus(false)}>Tidak jadi</button>
                <button type="button" className="btn-ume flex-1" disabled={saving} onClick={hapusPengeluaran}>{saving && <Spinner />} Ya, hapus</button>
              </div>
            </div>
          ) : (
            <button type="button" className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ume" onClick={() => setHapus(true)}>
              <Icon name="trash" size={18} /> Hapus pengeluaran ini
            </button>
          )}
        </div>
      )}
    </form>
  );

  const list = data.data?.data || [];
  const meta = data.data?.meta;

  return (
    <div className={`grid gap-6 ${form && desktop ? 'lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-5' : ''}`}>
      <div className="min-w-0">
        <PageHeader title="Pengeluaran" subtitle="Biaya di luar modal menu, seperti gaji, listrik, gas, dan sewa. Dipakai untuk menghitung laba bersih di Beranda.">
          <button className="btn-primary" onClick={() => open(null)}><Icon name="plus" /> <span>Catat<span className="max-sm:hidden"> pengeluaran</span></span></button>
        </PageHeader>

        <div className="mb-4 flex items-center gap-2">
          <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, -1))} aria-label="Bulan sebelumnya"><Icon name="chevL" /></button>
          <p className="min-w-40 text-center font-display text-xl font-black">{bulanTahun(bulan)}</p>
          <button className="btn-ikon" onClick={() => setBulan(geserBulan(bulan, 1))} disabled={bulanIni} aria-label="Bulan berikutnya"><Icon name="chevR" /></button>
        </div>

        {data.loading && !data.data ? (
          <Loading />
        ) : data.error ? (
          <ErrorState message={data.error} onRetry={data.reload} />
        ) : (
          <div className={`space-y-4 ${data.loading ? 'opacity-60' : ''}`}>
            <div className="card p-5 sm:p-6">
              <p className="text-[15px] text-saus-2">Total pengeluaran {bulanTahun(bulan)}</p>
              <p className="mt-1 font-display text-[36px] font-black leading-tight text-ume sm:text-[44px]">{rupiah(meta.total)}</p>
              {meta.by_category.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {meta.by_category.map((c) => (
                    <li key={c.category} className="rounded-full bg-kubis px-3 py-1.5 text-[13px]">
                      <span className="font-semibold">{c.category}</span> {rupiah(c.amount)}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {list.length === 0 ? (
              <div className="card px-6 py-10 text-center">
                <p className="font-bold">Belum ada pengeluaran di {bulanTahun(bulan)}</p>
                <p className="mt-1 text-sm text-saus-2">Tekan Catat pengeluaran untuk memasukkan gaji, listrik, gas, sewa, atau biaya lain.</p>
              </div>
            ) : (
              <div className="card px-3 py-1.5 sm:px-4">
                <ul className="divide-y divide-garis">
                  {list.map((e) => (
                    <li key={e.id}>
                      <button
                        className={`grid min-h-[60px] w-full cursor-pointer grid-cols-[56px_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-kubis/60 ${form?.id === e.id ? 'bg-panko-muda' : ''}`}
                        onClick={() => open(e)}
                        aria-label={`Ubah pengeluaran ${e.category} ${tanggal(e.date)}`}
                      >
                        <span className="text-sm font-bold">{tanggalPendek(e.date)}</span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{e.category}</span>
                          {e.note && <span className="block truncate text-[13px] text-saus-3">{e.note}</span>}
                        </span>
                        <span className="text-right font-bold">{rupiah(e.amount)}</span>
                        <Icon name="chevR" size={18} className="text-saus-2" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="px-2 pb-2 pt-1 text-[13px] text-saus-3">{angka(list.length)} catatan. Tekan satu baris untuk mengubah atau menghapus.</p>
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
