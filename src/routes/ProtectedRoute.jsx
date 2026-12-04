import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute() {
  const { session, ready } = useAuth(); const loc = useLocation()
  if (!ready) return null
  if (!session) return <Navigate to="/login" state={{ from: loc }} replace />
  if (session.role === 'admin') return <Navigate to="/admin" replace /> // admins use the admin interface
  return <Outlet />
}
