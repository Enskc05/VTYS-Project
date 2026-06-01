import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { logout } from '../api.js'
import SinavlarTab from '../components/SinavlarTab.jsx'
import TanimlarTab from '../components/TanimlarTab.jsx'
import GozetmenYukuTab from '../components/GozetmenYukuTab.jsx'
import CakismaTab from '../components/CakismaTab.jsx'
import LogTab from '../components/LogTab.jsx'
import YedekTab from '../components/YedekTab.jsx'

const TABS = [
  { id: 'sinavlar', label: 'Sınavlar', icon: '📋', el: SinavlarTab },
  { id: 'tanimlar', label: 'Tanımlar', icon: '🏫', el: TanimlarTab },
  { id: 'gozetmen', label: 'Gözetmen Yükü', icon: '👥', el: GozetmenYukuTab },
  { id: 'cakisma', label: 'Çakışma', icon: '⚠️', el: CakismaTab },
  { id: 'loglar', label: 'İşlem Logları', icon: '📜', el: LogTab },
  { id: 'yedek', label: 'Yedekleme', icon: '💾', el: YedekTab },
]

export default function Admin() {
  const [aktif, setAktif] = useState('sinavlar')
  const nav = useNavigate()
  const kullanici = sessionStorage.getItem('kullanici') || 'admin'

  const Aktif = TABS.find((t) => t.id === aktif)

  async function cikis() {
    await logout()
    nav('/')
  }

  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-logo">📅</span>
          <div className="brand-text">
            <strong>Sınav Takvim</strong>
            <small>Yönetim Paneli</small>
          </div>
        </div>
        <nav className="side-nav">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`side-link ${aktif === t.id ? 'active' : ''}`}
              onClick={() => setAktif(t.id)}
            >
              <span className="side-icon">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">YZM 2126 · VTYS</div>
      </aside>

      <div className="admin-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-icon">{Aktif.icon}</span>
            <div>
              <h2>{Aktif.label}</h2>
              <small>Yönetici görünümü</small>
            </div>
          </div>
          <div className="user-area">
            <span className="user-chip">
              <span className="avatar">{kullanici.charAt(0).toUpperCase()}</span>
              {kullanici}
            </span>
            <button className="btn btn-ghost" onClick={cikis}>
              Çıkış
            </button>
          </div>
        </header>

        <main className="content">
          <Aktif.el />
        </main>
      </div>
    </div>
  )
}
