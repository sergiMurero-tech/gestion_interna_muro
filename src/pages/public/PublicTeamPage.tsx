import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Equipo, Jugador, CuerpoTecnico } from '../../types/db'
import Pagina from '../../components/public/Pagina'
import Personas from '../../components/public/Personas'
import Spinner from '../../components/Spinner'

export default function PublicTeamPage() {
  const { t, tr } = useIdioma()
  const { teamId } = useParams<{ teamId: string }>()
  const [equipo, setEquipo] = useState<Equipo | null>(null)
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [tecnicos, setTecnicos] = useState<CuerpoTecnico[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!teamId) {
      setLoading(false)
      return
    }
    setLoading(true)
    Promise.all([
      supabase.from('equipos').select('*').eq('id', teamId).maybeSingle(),
      supabase
        .from('jugadores')
        .select('*')
        .eq('equipo_id', teamId)
        .eq('activo', true)
        .order('nombre_completo'),
      supabase.from('cuerpo_tecnico').select('*').eq('equipo_id', teamId).order('orden'),
    ]).then(([eq, ju, ct]) => {
      setEquipo((eq.data as Equipo) ?? null)
      setJugadores((ju.data as Jugador[]) ?? [])
      setTecnicos((ct.data as CuerpoTecnico[]) ?? [])
      setLoading(false)
    })
  }, [teamId])

  if (loading) return <Spinner label={t('Cargando equipo…')} />

  if (!equipo) {
    return <Pagina titulo={t('Equipo no encontrado.')}><Link to="/area-deportiva" className="btn-secondary">{t('Volver al área deportiva')}</Link></Pagina>
  }

  return (
    <Pagina
      volver={{ to: '/area-deportiva', texto: t('Volver al área deportiva') }}
      titulo={equipo.nombre}
      texto={[tr(equipo.categoria), equipo.temporada].filter(Boolean).join(' · ')}
    >
      {equipo.foto_url && <img src={equipo.foto_url} alt="" className="mb-8 max-h-[32rem] w-full rounded-3xl object-cover" />}
      {equipo.descripcion && <p className="mb-10 max-w-[65ch] whitespace-pre-line text-lg text-zinc-700 dark:text-zinc-200">{equipo.descripcion}</p>}

      {jugadores.length === 0 && tecnicos.length === 0 && <p className="vacio">{t('Aún no hay plantilla publicada.')}</p>}
      {jugadores.length > 0 && (
        <section>
          <h2 className="mb-6 text-3xl font-black">{t('Jugadores')}</h2>
          <Personas personas={jugadores.map((j) => ({ id: j.id, nombre: j.nombre_completo, foto: j.foto_url, dorsal: j.dorsal }))} />
        </section>
      )}
      {tecnicos.length > 0 && (
        <section className={jugadores.length > 0 ? 'mt-14' : ''}>
          <h2 className="mb-6 text-3xl font-black">{t('Cuerpo técnico')}</h2>
          <Personas personas={tecnicos.map((c) => ({ id: c.id, nombre: c.nombre, foto: c.foto_url, detalle: c.cargo }))} />
        </section>
      )}
    </Pagina>
  )
}
