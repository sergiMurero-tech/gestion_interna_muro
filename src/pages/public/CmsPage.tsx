import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Pagina as PaginaDb } from '../../types/db'
import Pagina, { Galeria } from '../../components/public/Pagina'
import Spinner from '../../components/Spinner'

export default function CmsPage({ slug }: { slug?: string }) {
  const { t, tr } = useIdioma()
  const params = useParams<{ slug: string }>()
  const resolvedSlug = slug ?? params.slug
  const [pagina, setPagina] = useState<PaginaDb | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!resolvedSlug) {
      setLoading(false)
      return
    }
    setLoading(true)
    supabase
      .from('paginas')
      .select('*')
      .eq('slug', resolvedSlug)
      .maybeSingle()
      .then(({ data }) => {
        setPagina((data as PaginaDb) ?? null)
        setLoading(false)
      })
  }, [resolvedSlug])

  if (loading) return <Spinner label={t('Cargando…')} />

  if (!pagina) {
    return <Pagina titulo={t('Página no encontrada.')} />
  }

  return (
    <Pagina titulo={tr(pagina.titulo)} estrecha>
      {pagina.imagen_url && <img src={pagina.imagen_url} alt="" className="mb-8 w-full rounded-3xl object-cover" />}
      <div className="richtext" dangerouslySetInnerHTML={{ __html: pagina.contenido }} />
      <Galeria titulo={t('Galería')} fotos={pagina.galeria} />
    </Pagina>
  )
}
