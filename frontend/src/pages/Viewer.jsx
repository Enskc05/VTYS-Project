import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, logout } from '../api.js'

export default function Viewer() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [arama, setArama] = useState('')
  const nav = useNavigate()

  useEffect(() => {
    api('/sinavlar')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false))
  }, [])

  async function cikis() {
    await logout()
    nav('/')
  }

  const filtreli = rows.filter((s) => {
    const q = arama.toLowerCase()
    return (
      s.ders_kodu?.toLowerCase().includes(q) ||
      s.ders_adi?.toLowerCase().includes(q) ||
      s.bolum_adi?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="viewer-page">
      <header className="topbar">
        <div className="topbar-title">
          <span className="topbar-icon">📅</span>
          <div>
            <h2>Sınav Programı</h2>
            <small>Salt okunur görünüm</small>
          </div>
        </div>
        <button className="btn btn-ghost" onClick={cikis}>
          Çıkış
        </button>
      </header>

      <main className="viewer-main">
        <div className="toolbar">
          <input
            className="search"
            placeholder="🔍 Ders, kod veya bölüm ara…"
            value={arama}
            onChange={(e) => setArama(e.target.value)}
          />
          <span className="muted">{filtreli.length} sınav</span>
        </div>

        <div className="card">
          {loading ? (
            <div className="empty">Yükleniyor…</div>
          ) : filtreli.length === 0 ? (
            <div className="empty">Gösterilecek sınav yok.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Kod</th>
                  <th>Ders</th>
                  <th>Bölüm</th>
                  <th>Dönem</th>
                  <th>Tarih</th>
                  <th>Oturum</th>
                  <th>Salonlar</th>
                </tr>
              </thead>
              <tbody>
                {filtreli.map((s) => (
                  <tr key={s.sinav_id}>
                    <td>
                      <span className="badge badge-code">{s.ders_kodu}</span>
                    </td>
                    <td>{s.ders_adi}</td>
                    <td>{s.bolum_adi}</td>
                    <td>{s.yariyil}. Dönem</td>
                    <td>{s.tarih}</td>
                    <td>{s.oturum}</td>
                    <td>{s.salonlar || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  )
}
