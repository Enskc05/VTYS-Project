import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

const RENK = {
  UPDATE: 'badge-soft',
  DELETE: 'badge-warn',
  UYARI: 'badge-warn',
  BACKUP: 'badge-ok',
  INSERT: 'badge-ok',
}

export default function LogTab() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const toast = useToast()

  function yukle() {
    setLoading(true)
    api('/loglar')
      .then(setRows)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    yukle()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="card">
      <div className="card-head">
        <h3 className="card-title">İşlem Logları</h3>
        <button className="btn btn-ghost btn-sm" onClick={yukle}>
          ↻ Yenile
        </button>
      </div>
      {loading ? (
        <div className="empty">Yükleniyor…</div>
      ) : rows.length === 0 ? (
        <div className="empty">Log kaydı yok.</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Tablo</th>
              <th>İşlem</th>
              <th>Eski</th>
              <th>Yeni</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.log_id}>
                <td className="mono">{l.log_tarihi?.slice(0, 19)}</td>
                <td>{l.tablo}</td>
                <td>
                  <span className={`badge ${RENK[l.islem_turu] || 'badge-soft'}`}>{l.islem_turu}</span>
                </td>
                <td className="muted">{l.eski_deger || '—'}</td>
                <td className="muted">{l.yeni_deger || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
