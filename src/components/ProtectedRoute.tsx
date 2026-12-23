import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import Spinner from './Spinner'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner label="Cargando…" />
  if (!session) return <Navigate to="/acceso" replace state={{ from: location }} />
  // Las familias no tienen nada que hacer en la gestión interna.
  if (profile?.rol === 'familia') return <Navigate to="/inscripciones/familias" replace />
  return <>{children}</>
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth()

  if (loading) return <Spinner label="Cargando…" />
  if (!session) return <Navigate to="/acceso" replace />
  if (profile?.rol !== 'admin' || !profile.activo) return <Navigate to="/gestion" replace />
  return <>{children}</>
}
