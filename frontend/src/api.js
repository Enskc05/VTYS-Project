const BASE = '/api'

function authHeaders() {
  const token = sessionStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Genel API çağrısı — hata durumunda Error fırlatır (mesaj backend'den gelir)
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  })
  let data = {}
  try {
    data = await res.json()
  } catch {
    /* boş gövde */
  }
  if (!res.ok) {
    throw new Error(temizleHata(data.error) || `HTTP ${res.status}`)
  }
  return data
}

// Giriş — ok bayrağı ile döner (401'de throw etmeyiz)
export async function login(payload) {
  const res = await fetch(BASE + '/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok && data.ok, ...data }
}

export async function logout() {
  try {
    await fetch(BASE + '/logout', { method: 'POST', headers: { ...authHeaders() } })
  } catch {
    /* yoksay */
  }
  sessionStorage.clear()
}

// PostgreSQL RAISE EXCEPTION mesajlarını sadeleştir ("ERROR:  ... \nCONTEXT: ...")
function temizleHata(msg) {
  if (!msg) return ''
  return String(msg)
    .replace(/^ERROR:\s*/i, '')
    .split('\nCONTEXT:')[0]
    .split('\nDETAIL:')[0]
    .trim()
}
