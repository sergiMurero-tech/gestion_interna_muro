import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { session, loading, signInWithDni, signInWithEmail } = useAuth()
  const [mode, setMode] = useState<'dni' | 'admin'>('dni')
  const [dni, setDni] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && session) return <Navigate to="/gestion" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } =
      mode === 'dni'
        ? await signInWithDni(dni.trim())
        : await signInWithEmail(email.trim(), password)
    if (error) setError(error)
    setBusy(false)
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-md sm:card sm:p-10">
        <Link to="/" className="mx-auto mb-6 block w-fit"><img src="/club-crest.png" alt="Muro CF, ir a la web" className="h-28 w-28 object-contain" /></Link>
        <h1 className="text-center text-3xl font-black sm:text-4xl">Gestión del club</h1>
        <p className="mb-7 mt-2 text-center text-lg text-zinc-600 dark:text-zinc-300">
          {mode === 'dni' ? 'Accede con tu DNI.' : 'Acceso para administradores.'}
        </p>

        <form onSubmit={onSubmit} className="space-y-4">
          {mode === 'dni' ? (
            <div>
              <label className="label" htmlFor="dni">DNI</label>
              <input
                id="dni"
                className="input uppercase placeholder:normal-case"
                placeholder="12345678Z"
                autoCapitalize="characters"
                autoComplete="username"
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                required
              />
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">Tal como lo tiene apuntado el club, con la letra.</p>
            </div>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="email">Correo</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="clave">Contraseña</label>
                <input
                  id="clave"
                  type="password"
                  autoComplete="current-password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {error && <p className="alert-error">{error}</p>}

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <button
          onClick={() => {
            setMode(mode === 'dni' ? 'admin' : 'dni')
            setError(null)
          }}
          className="mt-4 w-full text-center text-sm font-semibold text-accent hover:underline"
        >
          {mode === 'dni' ? 'Acceso administrador' : '← Volver al acceso por DNI'}
        </button>
      </div>
    </div>
  )
}
