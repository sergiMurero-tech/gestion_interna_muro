import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Directivo } from '../../types/db'
import Pagina from '../../components/public/Pagina'
import Personas from '../../components/public/Personas'
import Spinner from '../../components/Spinner'

export default function DirectivaPage() {
  const { t } = useIdioma()
  const [directivos, setDirectivos] = useState<Directivo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('directiva')
      .select('*')
      .order('orden')
      .then(({ data }) => {
        setDirectivos((data as Directivo[]) ?? [])
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando directiva…')} />

  return (
    <Pagina titulo={t('Directiva')}>
      {directivos.length === 0
        ? <p className="vacio">{t('No hay miembros de la directiva.')}</p>
        : <Personas personas={directivos.map((d) => ({ id: d.id, nombre: d.nombre, foto: d.foto_url, detalle: d.cargo, texto: d.descripcion }))} />}
    </Pagina>
  )
}
