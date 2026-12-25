import { Encabezado } from '../components/admin/ui'
import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Equipo } from '../types/db'
import Spinner from '../components/Spinner'

export default function TeamsPage() {
  const { isAdmin } = useAuth()
  const [teams, setTeams] = useState<Equipo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('equipos')
      .select('*')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => {
        setTeams(data ?? [])
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label="Cargando equipos…" />

  return (
    <div>
      <Encabezado titulo="Equipos" />
      {teams.length === 0 ? (
        <p className="vacio">
          {isAdmin ? 'No hay equipos. Créalos en «Editar equipos».' : 'Aún no tienes equipos asignados. Avisa a la administración del club.'}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((t) => (
            <Link key={t.id} to={`/gestion/equipos/${t.id}`} className="card group flex items-center justify-between gap-3 p-5 transition hover:border-gold dark:hover:border-gold">
              <span>
                <span className="block text-xl font-extrabold leading-tight [font-stretch:114%]">{t.nombre}</span>
                <span className="mt-1 block text-sm text-zinc-600 dark:text-zinc-400">{[t.categoria, t.temporada].filter(Boolean).join(' · ')}</span>
              </span>
              <ArrowRight aria-hidden="true" className="shrink-0 text-accent transition group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
