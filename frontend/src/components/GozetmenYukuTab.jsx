import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

export default function GozetmenYukuTab() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const toast = useToast()

  useEffect(() => {
    api('/gozetmen-yuku')
      .then(setRows)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const maxGorev = Math.max(1, ...rows.map((r) => r.toplam_gorev))

  return (
    <section className="card">
      <h3 className="card-title">Gözetmen Görev Yükü</h3>
      {loading ? (
        <div className="empty">Yükleniyor…</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Ad Soyad</th>
              <th>Bölüm</th>
              <th>Görev</th>
              <th>Toplam Saat</th>
              <th>Dağılım</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.personel_id}>
                <td>{g.tam_ad}</td>
                <td>{g.bolum}</td>
                <td>
                  <span className="badge badge-soft">{g.toplam_gorev}</span>
                </td>
                <td>{g.toplam_saat} sa</td>
                <td style={{ width: 200 }}>
                  <div className="bar">
                    <div
                      className="bar-fill"
                      style={{ width: `${(g.toplam_gorev / maxGorev) * 100}%` }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
