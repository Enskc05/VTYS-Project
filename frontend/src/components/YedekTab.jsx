import { useState } from 'react'
import { api } from '../api.js'
import { useToast } from '../toast.jsx'

export default function YedekTab() {
  const [busy, setBusy] = useState(false)
  const [sonuc, setSonuc] = useState('')
  const toast = useToast()

  async function yedekAl() {
    setBusy(true)
    try {
      const r = await api('/yedek-al', { method: 'POST' })
      setSonuc(r.mesaj || '')
      toast.success('Yedek alındı')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card form-card">
      <h3 className="card-title">💾 Veritabanı Yedeği</h3>
      <p className="muted" style={{ marginBottom: 16 }}>
        <code>pg_dump</code> ile alınan yedek, Docker volume içindeki{' '}
        <code>/backups/</code> klasörüne <code>.sql</code> olarak kaydedilir ve log
        tablosuna işlenir.
      </p>
      <button className="btn btn-primary" onClick={yedekAl} disabled={busy}>
        {busy ? 'Yedek alınıyor…' : '💾 Yedek Al'}
      </button>
      {sonuc && (
        <div className="empty empty-ok" style={{ marginTop: 16 }}>
          {sonuc}
        </div>
      )}
    </section>
  )
}
