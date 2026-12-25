import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Noticia } from '../../types/db'
import Pagina from '../../components/public/Pagina'
import TarjetaNoticia from '../../components/public/TarjetaNoticia'
import Spinner from '../../components/Spinner'

export default function NoticiasPage() {
  const { t } = useIdioma()
  const [noticias, setNoticias] = useState<Noticia[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('noticias')
      .select('*')
      .eq('publicada', true)
      .order('fecha_publicacion', { ascending: false })
      .then(({ data }) => {
        setNoticias((data as Noticia[]) ?? [])
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando noticias…')} />

  return (
    <Pagina titulo={t('Noticias')}>
      {noticias.length === 0 ? (
        <p className="vacio">{t('No hay noticias publicadas.')}</p>
      ) : (
        <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {noticias.map((n) => <TarjetaNoticia key={n.id} noticia={n} />)}
        </div>
      )}
    </Pagina>
  )
}
