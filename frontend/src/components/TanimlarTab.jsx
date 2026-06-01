import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

const UNVANLAR = ['Arş.Gör.', 'Dr.Öğr.Üy.', 'Doç.Dr.', 'Prof.Dr.']
const MAZERET = ['Danismanlik', 'Izinli', 'Gorev']

export default function TanimlarTab() {
  const [bolumler, setBolumler] = useState([])
  const [oturumlar, setOturumlar] = useState([])
  const [personel, setPersonel] = useState([])
  const toast = useToast()

  const [pForm, setPForm] = useState({
    unvan: UNVANLAR[0],
    ad: '',
    soyad: '',
    email: '',
    bolum_id: '',
  })
  const [mForm, setMForm] = useState({
    personel_id: '',
    tarih: '',
    oturum_id: '',
    mazeret_turu: MAZERET[0],
  })

  async function personelYukle() {
    const p = await api('/personel')
    setPersonel(p)
    return p
  }

  useEffect(() => {
    Promise.all([api('/bolumler'), api('/oturumlar'), personelYukle()])
      .then(([b, o, p]) => {
        setBolumler(b)
        setOturumlar(o)
        setPForm((f) => ({ ...f, bolum_id: b[0]?.bolum_id || '' }))
        setMForm((f) => ({ ...f, personel_id: p[0]?.personel_id || '' }))
      })
      .catch((e) => toast.error(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function personelEkle(e) {
    e.preventDefault()
    if (!pForm.ad || !pForm.soyad) return toast.warn('Ad ve soyad zorunlu')
    try {
      const r = await api('/personel', { method: 'POST', body: { ...pForm, bolum_id: +pForm.bolum_id } })
      toast.success(r.mesaj || 'Personel eklendi')
      setPForm({ ...pForm, ad: '', soyad: '', email: '' })
      const p = await personelYukle()
      if (!mForm.personel_id) setMForm((f) => ({ ...f, personel_id: p[0]?.personel_id || '' }))
    } catch (e) {
      toast.error(e.message)
    }
  }

  async function mazeretEkle(e) {
    e.preventDefault()
    if (!mForm.tarih) return toast.warn('Tarih seçin')
    try {
      const r = await api(`/personel/${mForm.personel_id}/mazeret`, {
        method: 'POST',
        body: {
          tarih: mForm.tarih,
          oturum_id: mForm.oturum_id ? +mForm.oturum_id : null,
          mazeret_turu: mForm.mazeret_turu,
        },
      })
      toast.success(r.mesaj || 'Mazeret eklendi')
      setMForm({ ...mForm, tarih: '' })
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <div className="grid-2">
      <section className="card form-card">
        <h3 className="card-title">👥 Personel Ekle</h3>
        <form className="form-stack" onSubmit={personelEkle}>
          <label className="field">
            <span>Ünvan</span>
            <select value={pForm.unvan} onChange={(e) => setPForm({ ...pForm, unvan: e.target.value })}>
              {UNVANLAR.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
          <div className="row-2">
            <label className="field">
              <span>Ad</span>
              <input value={pForm.ad} onChange={(e) => setPForm({ ...pForm, ad: e.target.value })} />
            </label>
            <label className="field">
              <span>Soyad</span>
              <input value={pForm.soyad} onChange={(e) => setPForm({ ...pForm, soyad: e.target.value })} />
            </label>
          </div>
          <label className="field">
            <span>E-posta</span>
            <input value={pForm.email} onChange={(e) => setPForm({ ...pForm, email: e.target.value })} placeholder="ornek@uni.edu" />
          </label>
          <label className="field">
            <span>Bölüm</span>
            <select value={pForm.bolum_id} onChange={(e) => setPForm({ ...pForm, bolum_id: e.target.value })}>
              {bolumler.map((b) => (
                <option key={b.bolum_id} value={b.bolum_id}>
                  {b.ad}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary">+ Personel Ekle</button>
        </form>
      </section>

      <section className="card form-card">
        <h3 className="card-title">🚫 Mazeret / İzin Ekle</h3>
        <form className="form-stack" onSubmit={mazeretEkle}>
          <label className="field">
            <span>Personel</span>
            <select value={mForm.personel_id} onChange={(e) => setMForm({ ...mForm, personel_id: e.target.value })}>
              {personel.map((p) => (
                <option key={p.personel_id} value={p.personel_id}>
                  {p.unvan} {p.ad} {p.soyad}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tarih</span>
            <input type="date" value={mForm.tarih} onChange={(e) => setMForm({ ...mForm, tarih: e.target.value })} />
          </label>
          <label className="field">
            <span>Oturum</span>
            <select value={mForm.oturum_id} onChange={(e) => setMForm({ ...mForm, oturum_id: e.target.value })}>
              <option value="">Tüm Gün</option>
              {oturumlar.map((o) => (
                <option key={o.oturum_id} value={o.oturum_id}>
                  {o.tanim} ({o.baslangic_saat?.slice(0, 5)}–{o.bitis_saat?.slice(0, 5)})
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Mazeret Türü</span>
            <select value={mForm.mazeret_turu} onChange={(e) => setMForm({ ...mForm, mazeret_turu: e.target.value })}>
              {MAZERET.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary">+ Mazeret Ekle</button>
        </form>
      </section>
    </div>
  )
}
