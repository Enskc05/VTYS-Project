import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'
import GozetmenModal from './GozetmenModal.jsx'

export default function SinavlarTab() {
  const [dersler, setDersler] = useState([])
  const [oturumlar, setOturumlar] = useState([])
  const [sinavlar, setSinavlar] = useState([])
  const [form, setForm] = useState({ ders_id: '', tarih: '', oturum_id: '' })
  const [modalSinav, setModalSinav] = useState(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function sinavlariYukle() {
    try {
      setSinavlar(await api('/sinavlar'))
    } catch (e) {
      toast.error(e.message)
    }
  }

  useEffect(() => {
    Promise.all([api('/dersler'), api('/oturumlar')])
      .then(([d, o]) => {
        setDersler(d)
        setOturumlar(o)
        setForm((f) => ({ ...f, ders_id: d[0]?.ders_id || '', oturum_id: o[0]?.oturum_id || '' }))
      })
      .catch((e) => toast.error(e.message))
    sinavlariYukle()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function olustur(e) {
    e.preventDefault()
    if (!form.tarih) return toast.warn('Lütfen tarih seçin')
    setBusy(true)
    try {
      const r = await api('/sinavlar', {
        method: 'POST',
        body: {
          ders_id: +form.ders_id,
          tarih: form.tarih,
          oturum_id: +form.oturum_id,
        },
      })
      if (r.mesaj && r.mesaj.includes('UYARI')) toast.warn(r.mesaj)
      else toast.success(r.mesaj || 'Sınav oluşturuldu')
      sinavlariYukle()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function salonAta(id) {
    try {
      const r = await api(`/sinavlar/${id}/salon-ata`, { method: 'POST' })
      toast.success(r.mesaj || 'Salon atandı')
      sinavlariYukle()
    } catch (e) {
      toast.error(e.message)
    }
  }

  async function sil(id) {
    if (!confirm(`Sınav #${id} silinsin mi?`)) return
    try {
      const r = await api(`/sinavlar/${id}`, { method: 'DELETE' })
      toast.success(r.mesaj || 'Silindi')
      sinavlariYukle()
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <div>
      <section className="card form-card">
        <h3 className="card-title">Yeni Sınav Oluştur</h3>
        <form className="form-grid" onSubmit={olustur}>
          <label className="field">
            <span>Ders</span>
            <select
              value={form.ders_id}
              onChange={(e) => setForm({ ...form, ders_id: e.target.value })}
            >
              {dersler.map((d) => (
                <option key={d.ders_id} value={d.ders_id}>
                  {d.ders_kodu} — {d.ad} ({d.ogrenci_sayisi} kişi)
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tarih</span>
            <input
              type="date"
              value={form.tarih}
              onChange={(e) => setForm({ ...form, tarih: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Oturum</span>
            <select
              value={form.oturum_id}
              onChange={(e) => setForm({ ...form, oturum_id: e.target.value })}
            >
              {oturumlar.map((o) => (
                <option key={o.oturum_id} value={o.oturum_id}>
                  {o.tanim} ({o.baslangic_saat?.slice(0, 5)}–{o.bitis_saat?.slice(0, 5)})
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" disabled={busy}>
            + Oluştur
          </button>
        </form>
      </section>

      <section className="card">
        <h3 className="card-title">Sınav Programı</h3>
        {sinavlar.length === 0 ? (
          <div className="empty">Henüz sınav oluşturulmadı.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ders</th>
                <th>Bölüm</th>
                <th>Dönem</th>
                <th>Tarih</th>
                <th>Oturum</th>
                <th>Salonlar</th>
                <th>Kapasite</th>
                <th className="ta-right">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {sinavlar.map((s) => {
                const ok = s.toplam_kapasite >= s.ogrenci_sayisi
                return (
                  <tr key={s.sinav_id}>
                    <td>
                      <span className="badge badge-code">{s.ders_kodu}</span> {s.ders_adi}
                    </td>
                    <td>{s.bolum_adi}</td>
                    <td>{s.yariyil}. Dönem</td>
                    <td>{s.tarih}</td>
                    <td>{s.oturum}</td>
                    <td>{s.salonlar || '—'}</td>
                    <td>
                      <span className={`badge ${ok ? 'badge-ok' : 'badge-warn'}`}>
                        {s.toplam_kapasite} / {s.ogrenci_sayisi}
                      </span>
                    </td>
                    <td className="ta-right actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => salonAta(s.sinav_id)} title="Salon ata">
                        🏫 Salon
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setModalSinav(s.sinav_id)} title="Gözetmen ata">
                        👤 Gözetmen
                      </button>
                      <button className="btn btn-danger btn-sm" onClick={() => sil(s.sinav_id)} title="Sil">
                        🗑️
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      {modalSinav && (
        <GozetmenModal
          sinavId={modalSinav}
          onClose={() => setModalSinav(null)}
          onChanged={sinavlariYukle}
        />
      )}
    </div>
  )
}
