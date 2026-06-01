import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

export default function CakismaTab() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const toast = useToast()

  useEffect(() => {
    api('/cakisma-raporu')
      .then(setRows)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="card">
      <h3 className="card-title">Dönem Çakışma Raporu</h3>
      {loading ? (
        <div className="empty">Yükleniyor…</div>
      ) : rows.length === 0 ? (
        <div className="empty empty-ok">✅ Çakışma tespit edilmedi.</div>
      ) : (
        <div className="alert-list">
          {rows.map((c, i) => (
            <div className="alert" key={i}>
              <div className="alert-icon">⚠️</div>
              <div>
                <strong>
                  {c.tarih} · {c.oturum} · {c.yariyil}. Dönem
                </strong>
                <p>{c.cakisan_dersler}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
