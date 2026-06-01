import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

export default function GozetmenModal({ sinavId, onClose, onChanged }) {
  const [liste, setListe] = useState([])
  const [loading, setLoading] = useState(true)
  const toast = useToast()

  async function yukle() {
    setLoading(true)
    try {
      const d = await api(`/sinavlar/${sinavId}/musait-gozetmenler`)
      setListe(d)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    yukle()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinavId])

  async function ata(personelId) {
    try {
      const r = await api(`/sinavlar/${sinavId}/gozetmen-ata`, {
        method: 'POST',
        body: { personel_id: personelId },
      })
      toast.success(r.mesaj || 'Atandı')
      onChanged?.()
      yukle()
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Gözetmen Ata — Sınav #{sinavId}</h3>
          <button className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="muted" style={{ marginBottom: 12 }}>
          Müsait personel, görev sayısına göre (en az yüklü önce) sıralanır.
        </p>
        {loading ? (
          <div className="empty">Yükleniyor…</div>
        ) : liste.length === 0 ? (
          <div className="empty">Bu slot için müsait gözetmen yok.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ad Soyad</th>
                <th>Bölüm</th>
                <th>Görev</th>
                <th>Ardışık</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {liste.map((g) => (
                <tr key={g.personel_id}>
                  <td>{g.tam_ad}</td>
                  <td>{g.bolum}</td>
                  <td>
                    <span className="badge badge-soft">{g.toplam_gorev}</span>
                  </td>
                  <td>{g.ardisik}</td>
                  <td>
                    <button className="btn btn-primary btn-sm" onClick={() => ata(g.personel_id)}>
                      Ata
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose}>
            Kapat
          </button>
        </div>
      </div>
    </div>
  )
}
