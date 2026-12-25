import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { EstadioInfo } from '../../types/db'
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
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold text-zinc-900 dark:text-white">{e.nombre || t('Estadio')}</h1>

      {e.direccion && (
        <p className="mb-4 text-zinc-600 dark:text-zinc-300">
          <span className="font-semibold text-accent">{t('Dirección')}:</span> {e.direccion}
        </p>
      )}

      {e.info && <div className="richtext mb-8" dangerouslySetInnerHTML={{ __html: e.info }} />}

      {e.fotos && e.fotos.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {e.fotos.map((src, i) => (
            <img key={i} src={src} alt="" className="h-40 w-full rounded-lg object-cover" />
          ))}
        </div>
      )}

      {!e.direccion && !e.info && (!e.fotos || e.fotos.length === 0) && (
        <div className="card p-6 text-center text-zinc-500 dark:text-zinc-400">
          {t('No hay información del estadio disponible.')}
        </div>
      )}
    </div>
  )
}
