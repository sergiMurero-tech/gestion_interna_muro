import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Noticia } from '../../types/db'
import { Paperclip } from 'lucide-react'
import Pagina, { Galeria } from '../../components/public/Pagina'
import Spinner from '../../components/Spinner'

export default function NoticiaDetailPage() {
  const { t, fechaLarga } = useIdioma()
  const { slug } = useParams<{ slug: string }>()
  const [noticia, setNoticia] = useState<Noticia | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!slug) {
      setLoading(false)
      return
    }
    supabase
      .from('noticias')
      .select('*')
      .eq('slug', slug)
      .maybeSingle()
      .then(({ data }) => {
        setNoticia((data as Noticia) ?? null)
        setLoading(false)
      })
  }, [slug])

  if (loading) return <Spinner label={t('Cargando noticia…')} />

  if (!noticia) {
    return <Pagina titulo={t('Noticia no encontrada.')}><Link to="/noticias" className="btn-secondary">{t('Volver a noticias')}</Link></Pagina>
  }

  return (
    <Pagina
      estrecha
      volver={{ to: '/noticias', texto: t('Volver a noticias') }}
      titulo={noticia.titulo}
      texto={fechaLarga(noticia.fecha_publicacion)}
    >
      {noticia.imagen_url && (
        <img src={noticia.imagen_url} alt="" className="mb-8 max-h-[75vh] w-full rounded-3xl bg-zinc-200 object-contain dark:bg-zinc-900" />
      )}
      <div className="richtext" dangerouslySetInnerHTML={{ __html: noticia.contenido }} />
      <Galeria titulo={t('Galería')} fotos={noticia.galeria} />
      {noticia.adjuntos?.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-2xl font-extrabold">{t('Adjuntos')}</h2>
          <div className="flex flex-wrap gap-3">
            {noticia.adjuntos.map((a, i) => (
              <a key={i} href={a.url} target="_blank" rel="noreferrer" className="btn-secondary max-w-full [overflow-wrap:anywhere]">
                <Paperclip size={17} aria-hidden="true" className="shrink-0" /> {a.nombre}
              </a>
            ))}
          </div>
        </section>
      )}
    </Pagina>
  )
}
