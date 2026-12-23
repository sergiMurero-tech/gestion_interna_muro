import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, createIsolatedClient } from '../lib/supabase'
import { dniToEmail, dniToPassword, normalizeDni } from '../lib/dni'
import type { Profile } from '../types/db'

interface AuthValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  signInWithDni: (dni: string) => Promise<{ error: string | null }>
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>
  sendEmailCode: (email: string) => Promise<{ error: string | null }>
  verifyEmailCode: (email: string, code: string) => Promise<{ error: string | null }>
  createCoach: (dni: string, nombre: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadProfile(userId: string) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setProfile(data ?? null)
  }

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) await loadProfile(data.session.user.id)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession)
      if (newSession) await loadProfile(newSession.user.id)
      else setProfile(null)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      session,
      profile,
      loading,
      isAdmin: profile?.rol === 'admin' && profile.activo,
      signInWithDni: async (dni) => {
        const { error } = await supabase.auth.signInWithPassword({
          email: dniToEmail(dni),
          password: dniToPassword(dni),
        })
        return { error: error ? translateDniError(error.message) : null }
      },
      signInWithEmail: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return { error: error ? translateAuthError(error.message) : null }
      },
      // Acceso de las familias: enlace + código al correo, sin contraseña.
      sendEmailCode: async (email) => {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/inscripciones/familias` },
        })
        return { error: error ? translateOtpError(error.message) : null }
      },
      verifyEmailCode: async (email, code) => {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
        return { error: error ? translateOtpError(error.message) : null }
      },
      // El admin crea la cuenta del entrenador con un cliente aislado para no
      // perder su propia sesión. El trigger de la BD crea el perfil asociado.
      createCoach: async (dni, nombre) => {
        const norm = normalizeDni(dni)
        const tmp = createIsolatedClient()
        const { error } = await tmp.auth.signUp({
          email: dniToEmail(norm),
          password: dniToPassword(norm),
          options: { data: { nombre, dni: norm } },
        })
        await tmp.auth.signOut()
        return { error: error ? translateAuthError(error.message) : null }
      },
      signOut: async () => {
        await supabase.auth.signOut()
        setProfile(null)
      },
      refreshProfile: async () => {
        if (session) await loadProfile(session.user.id)
      },
    }),
    [session, profile, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function translateAuthError(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Email o contraseña incorrectos.'
  if (/email not confirmed/i.test(msg)) return 'Debes confirmar tu email antes de entrar.'
  if (/user already registered/i.test(msg)) return 'Ya existe un entrenador con ese DNI.'
  if (/password should be at least/i.test(msg)) return 'El DNI no es válido (mínimo 6 caracteres).'
  return msg
}

function translateOtpError(msg: string): string {
  if (/expired|invalid/i.test(msg)) return 'El código no es válido o ha caducado. Pide uno nuevo.'
  if (/rate limit|security purposes/i.test(msg)) return 'Has pedido varios correos seguidos. Espera un minuto y vuelve a intentarlo.'
  return 'No se ha podido completar el acceso. Inténtalo de nuevo o contacta con el club.'
}

function translateDniError(msg: string): string {
  if (/invalid login credentials/i.test(msg))
    return 'DNI no reconocido. Revisa que esté bien escrito o pide el alta al administrador.'
  if (/email not confirmed/i.test(msg))
    return 'La cuenta requiere confirmación de email. Avisa al administrador (debe desactivarla en Supabase).'
  return msg
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
