import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { EstadioInfo } from '../../types/db'
import { MapPin } from 'lucide-react'
import Pagina, { Galeria } from '../../components/public/Pagina'
import Spinner from '../../components/Spinner'

export default function EstadioPage() {
  const { t } = useIdioma()
  const [estadio, setEstadio] = useState<EstadioInfo | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('site_config')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        setEstadio((data?.estadio as EstadioInfo) ?? null)
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando…')} />

  const e = estadio ?? {}

  return (
    <Pagina
      titulo={e.nombre || t('Estadio')}
      texto={e.direccion && <span className="inline-flex items-start gap-2"><MapPin size={20} aria-hidden="true" className="mt-1 shrink-0 text-accent" />{e.direccion}</span>}
    >
      {e.info && <div className="richtext" dangerouslySetInnerHTML={{ __html: e.info }} />}
      <Galeria fotos={e.fotos} />
      {!e.direccion && !e.info && !e.fotos?.length && <p className="vacio">{t('No hay información del estadio disponible.')}</p>}
    </Pagina>
  )
}
