import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Equipo } from '../../types/db'
import ListaEquipos from '../../components/public/ListaEquipos'
import Pagina from '../../components/public/Pagina'
import SinFoto from '../../components/public/SinFoto'
import Spinner from '../../components/Spinner'

export default function AreaDeportivaPage() {
  const { t, tr } = useIdioma()
  const [equipos, setEquipos] = useState<Equipo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('equipos')
      .select('*')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => {
        setEquipos((data as Equipo[]) ?? [])
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando equipos…')} />

  return (
    <Pagina titulo={t('Área deportiva')}>
      {equipos.length === 0 ? (
        <p className="vacio">{t('No hay equipos disponibles.')}</p>
      ) : !equipos.some((e) => e.foto_url) ? (
        <ListaEquipos equipos={equipos} />
      ) : (
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {equipos.map((e) => (
            <Link key={e.id} to={`/area-deportiva/${e.id}`} className="group">
              {e.foto_url
                ? <img src={e.foto_url} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-2xl object-cover" />
                : <SinFoto className="aspect-[16/10] rounded-2xl" />}
              <h2 className="mt-4 text-2xl font-extrabold leading-tight decoration-gold decoration-[3px] underline-offset-4 group-hover:underline">{e.nombre}</h2>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">{[tr(e.categoria), e.temporada].filter(Boolean).join(' · ')}</p>
            </Link>
          ))}
        </div>
      )}
    </Pagina>
  )
}
