import { Avatar, Encabezado } from '../components/admin/ui'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Equipo, Jugador } from '../types/db'
import Spinner from '../components/Spinner'
import LicenseBadge from '../components/LicenseBadge'

export default function TeamPlayersPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const [team, setTeam] = useState<Equipo | null>(null)
  const [players, setPlayers] = useState<Jugador[]>([])
  const [licensed, setLicensed] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!teamId) return
    setLoading(true)
    ;(async () => {
      const [{ data: t }, { data: js }] = await Promise.all([
        supabase.from('equipos').select('*').eq('id', teamId).maybeSingle(),
        supabase.from('jugadores').select('*').eq('equipo_id', teamId).eq('activo', true).order('nombre_completo'),
      ])
      setTeam(t ?? null)
      const list = js ?? []
      setPlayers(list)
      if (list.length) {
        const { data: lics } = await supabase
          .from('licencias')
          .select('jugador_id')
          .in('jugador_id', list.map((p) => p.id))
        setLicensed(new Set((lics ?? []).map((l) => l.jugador_id)))
      }
      setLoading(false)
    })()
  }, [teamId])

  if (loading) return <Spinner label="Cargando jugadores…" />

  return (
    <div className="max-w-4xl">
      <Encabezado
        volver={{ to: '/gestion', texto: 'Equipos' }}
        titulo={team?.nombre ?? 'Equipo'}
        texto={[team?.categoria, team?.temporada].filter(Boolean).join(' · ')}
      />
      {players.length === 0 ? (
        <p className="vacio">Este equipo no tiene jugadores.</p>
      ) : (
        <ul className="card divide-y divide-zinc-200 overflow-hidden dark:divide-zinc-800">
          {players.map((p) => (
            <li key={p.id}>
              <Link to={`/gestion/jugadores/${p.id}`} className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-zinc-500/10 sm:px-5">
                <Avatar src={p.foto_url} nombre={p.nombre_completo} />
                <span className="min-w-0 flex-1 font-semibold">{p.nombre_completo}</span>
                <LicenseBadge has={licensed.has(p.id)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
