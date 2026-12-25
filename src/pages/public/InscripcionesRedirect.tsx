import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import Spinner from '../../components/Spinner'

export default function InscripcionesRedirect() {
  const { t } = useIdioma()
  const [url, setUrl] = useState<string | null>(null)
  const [propias, setPropias] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('site_config')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.inscripciones_propias) {
          setPropias(true)
          setLoading(false)
          return
        }
        const target = typeof data?.inscripciones_url === 'string' ? data.inscripciones_url.trim() : ''
        if (target) {
          setUrl(target)
          window.location.replace(target)
        }
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando…')} />

  if (propias) return <Navigate to="/inscripciones/familias" replace />

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {url ? (
        <div className="card p-8 text-center text-zinc-600 dark:text-zinc-300">
          <p className="mb-4">{t('Redirigiendo a inscripciones…')}</p>
          <a href={url} className="btn-primary inline-block">
            {t('Continuar a inscripciones')}
          </a>
        </div>
      ) : (
        <div className="card p-8 text-center text-zinc-500 dark:text-zinc-400">
          {t('Las inscripciones aún no están disponibles.')}
        </div>
      )}
    </div>
  )
}
