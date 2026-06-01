import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../api.js'
import { useToast } from '../toast.jsx'

export default function Login() {
  const [mode, setMode] = useState('admin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const nav = useNavigate()
  const toast = useToast()

  async function girisAdmin(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const d = await login({ type: 'admin', username, password })
      if (d.ok) {
        sessionStorage.setItem('role', 'admin')
        sessionStorage.setItem('token', d.token)
        sessionStorage.setItem('kullanici', d.kullanici || username)
        nav('/admin')
      } else {
        toast.error(d.error || 'Giriş başarısız')
      }
    } catch {
      toast.error('Sunucuya ulaşılamadı')
    } finally {
      setLoading(false)
    }
  }

  async function girisViewer() {
    setLoading(true)
    try {
      const d = await login({ type: 'viewer' })
      if (d.ok) {
        sessionStorage.setItem('role', 'viewer')
        sessionStorage.setItem('token', d.token)
        nav('/viewer')
      } else {
        toast.error(d.error || 'Giriş başarısız')
      }
    } catch {
      toast.error('Sunucuya ulaşılamadı')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo">📅</div>
          <h1>Sınav Takvim Sistemi</h1>
          <p>Sınav programı, salon ve gözetmen yönetimi</p>
        </div>

        <div className="segmented">
          <button
            className={mode === 'admin' ? 'active' : ''}
            onClick={() => setMode('admin')}
          >
            🔑 Yönetici
          </button>
          <button
            className={mode === 'viewer' ? 'active' : ''}
            onClick={() => setMode('viewer')}
          >
            👁️ Gözetmen
          </button>
        </div>

        {mode === 'admin' ? (
          <form className="login-form" onSubmit={girisAdmin}>
            <label className="field">
              <span>Kullanıcı Adı</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
                autoFocus
              />
            </label>
            <label className="field">
              <span>Şifre</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </label>
            <button className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Giriş yapılıyor…' : 'Giriş Yap'}
            </button>
            <p className="login-hint">
              Demo: <code>admin</code> / <code>Admin1234!</code>
            </p>
          </form>
        ) : (
          <div className="login-form">
            <p className="viewer-info">
              Gözetmen görünümü <strong>salt okunurdur</strong>. Yayınlanan sınav
              programını görüntülemek için giriş yapın.
            </p>
            <button
              className="btn btn-success btn-block"
              onClick={girisViewer}
              disabled={loading}
            >
              {loading ? 'Açılıyor…' : 'Programı Görüntüle'}
            </button>
          </div>
        )}
      </div>
      <footer className="login-footer">YZM 2126 — Veritabanı Sistemlerine Giriş</footer>
    </div>
  )
}
