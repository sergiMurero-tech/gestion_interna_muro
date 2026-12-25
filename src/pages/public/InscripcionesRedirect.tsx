import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import Pagina from '../../components/public/Pagina'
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
    <Pagina titulo={t('Inscripciones')} texto={t(url ? 'Redirigiendo a inscripciones…' : 'Las inscripciones aún no están disponibles.')} estrecha>
      {url && <a href={url} className="btn-primary">{t('Continuar a inscripciones')}</a>}
    </Pagina>
  )
}
