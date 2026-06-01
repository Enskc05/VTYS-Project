import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login.jsx'
import Admin from './pages/Admin.jsx'
import Viewer from './pages/Viewer.jsx'

function Guard({ role, children }) {
  const current = sessionStorage.getItem('role')
  if (!current) return <Navigate to="/" replace />
  if (role && current !== role) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route
        path="/admin"
        element={
          <Guard role="admin">
            <Admin />
          </Guard>
        }
      />
      <Route
        path="/viewer"
        element={
          <Guard>
            <Viewer />
          </Guard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
