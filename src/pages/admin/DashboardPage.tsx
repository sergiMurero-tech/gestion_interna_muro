import { ArrowRight, FileBadge, ShieldHalf, UserCog, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import Spinner from '../../components/Spinner'

interface Stats {
  equipos: number
  jugadores: number
  entrenadores: number
  licencias: number
  sinLicencia: number
}

interface RecentDoc {
  id: string
  fecha_generacion: string
  jugador: string
  equipo: string
  usuario: string
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [recent, setRecent] = useState<RecentDoc[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const count = (q: { count: number | null }) => q.count ?? 0

      const [equipos, jugadores, entrenadores, licencias, jugadoresActivos, licIds] = await Promise.all([
        supabase.from('equipos').select('*', { count: 'exact', head: true }),
        supabase.from('jugadores').select('*', { count: 'exact', head: true }).eq('activo', true),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('rol', 'entrenador'),
        supabase.from('licencias').select('*', { count: 'exact', head: true }),
        supabase.from('jugadores').select('id').eq('activo', true),
        supabase.from('licencias').select('jugador_id'),
      ])

      const licSet = new Set((licIds.data ?? []).map((l) => l.jugador_id))
      const sinLicencia = (jugadoresActivos.data ?? []).filter((p) => !licSet.has(p.id)).length

      setStats({
        equipos: count(equipos),
        jugadores: count(jugadores),
        entrenadores: count(entrenadores),
        licencias: count(licencias),
        sinLicencia,
      })

      const { data: docs } = await supabase
        .from('documentos_generados')
        .select('id, fecha_generacion, jugadores(nombre_completo), equipos(nombre), profiles(nombre, email)')
        .order('fecha_generacion', { ascending: false })
        .limit(8)

      setRecent(
        (docs ?? []).map((d: Record<string, unknown>) => ({
          id: d.id as string,
          fecha_generacion: d.fecha_generacion as string,
          jugador: (d.jugadores as { nombre_completo?: string } | null)?.nombre_completo ?? '—',
          equipo: (d.equipos as { nombre?: string } | null)?.nombre ?? '—',
          usuario:
            (d.profiles as { nombre?: string; email?: string } | null)?.nombre ||
            (d.profiles as { email?: string } | null)?.email ||
            '—',
        })),
      )
      setLoading(false)
    })()
  }, [])

  if (loading) return <Spinner label="Cargando panel…" />

  const cards = [
    { label: 'Equipos', value: stats?.equipos, to: '/gestion/admin/equipos', icono: ShieldHalf },
    { label: 'Jugadores', value: stats?.jugadores, to: '/gestion/admin/jugadores', icono: Users },
    { label: 'Entrenadores', value: stats?.entrenadores, to: '/gestion/admin/entrenadores', icono: UserCog },
    { label: 'Licencias subidas', value: stats?.licencias, to: '/gestion/admin/licencias', icono: FileBadge },
  ]
  const sin = stats?.sinLicencia ?? 0

  return (
    <div>
      <h1 className="title mb-6">Panel</h1>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_2fr]">
        <Link
          to="/gestion/admin/licencias?filtro=sin"
          className={`group flex flex-col justify-between gap-8 rounded-2xl p-6 transition ${sin > 0 ? 'bg-muro text-white hover:bg-muro-dark' : 'bg-green-700 text-white'}`}
        >
          <span className="text-6xl font-black leading-none [font-stretch:114%]">{sin}</span>
          <span className="flex items-end justify-between gap-3 text-lg font-bold leading-tight">
            {sin === 0 ? 'Todos los jugadores tienen licencia' : sin === 1 ? 'jugador sin licencia' : 'jugadores sin licencia'}
            <ArrowRight aria-hidden="true" className="shrink-0 transition group-hover:translate-x-1" />
          </span>
        </Link>
        <div className="card grid grid-cols-2 overflow-hidden">
          {cards.map(({ label, value, to, icono: Icono }, i) => (
            <Link key={label} to={to} className={`flex items-center gap-4 border-zinc-200 p-5 transition hover:bg-zinc-500/10 dark:border-zinc-800 ${i % 2 ? '' : 'border-r'} ${i < 2 ? 'border-b' : ''}`}>
              <Icono size={24} aria-hidden="true" className="hidden shrink-0 text-accent sm:block" />
              <span>
                <span className="block text-3xl font-extrabold leading-none [font-stretch:114%]">{value ?? 0}</span>
                <span className="mt-1 block text-sm text-zinc-600 dark:text-zinc-300">{label}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <h2 className="mb-3 mt-10 text-xl font-bold">Últimos documentos generados</h2>
      <div className="card overflow-x-auto">
        {recent.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500 dark:text-zinc-400">Todavía no se ha generado documentación.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-600 dark:text-zinc-400">
              <tr>
                <th className="font-medium px-5 py-3">Fecha</th>
                <th className="font-medium px-5 py-3">Jugador</th>
                <th className="font-medium px-5 py-3">Equipo</th>
                <th className="font-medium px-5 py-3">Generado por</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((d) => (
                <tr key={d.id} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="whitespace-nowrap px-5 py-3">
                    {new Date(d.fecha_generacion).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}
                  </td>
                  <td className="px-5 py-3">{d.jugador}</td>
                  <td className="px-5 py-3">{d.equipo}</td>
                  <td className="px-5 py-3">{d.usuario}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
