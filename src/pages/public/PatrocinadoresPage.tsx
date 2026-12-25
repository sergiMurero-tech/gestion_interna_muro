import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Patrocinador } from '../../types/db'
import Pagina from '../../components/public/Pagina'
import Spinner from '../../components/Spinner'

export default function PatrocinadoresPage() {
  const { t } = useIdioma()
  const [patrocinadores, setPatrocinadores] = useState<Patrocinador[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('patrocinadores')
      .select('*')
      .eq('visible', true)
      .order('orden')
      .then(({ data }) => {
        setPatrocinadores((data as Patrocinador[]) ?? [])
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando patrocinadores…')} />

  return (
    <Pagina titulo={t('Patrocinadores')}>
      {patrocinadores.length === 0 ? (
        <p className="vacio">{t('No hay patrocinadores.')}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {patrocinadores.map((p) => {
            const caja = 'grid min-h-[9rem] place-items-center rounded-2xl border border-zinc-200 bg-white p-5 dark:border-transparent'
            const dentro = p.logo_url
              ? <img src={p.logo_url} alt={p.nombre} className="h-24 w-full object-contain" />
              : <span className="text-center text-lg font-bold text-zinc-900">{p.nombre}</span>
            return p.enlace
              ? <a key={p.id} href={p.enlace} target="_blank" rel="noreferrer" className={`${caja} transition hover:border-gold hover:shadow-pop`}>{dentro}</a>
              : <div key={p.id} className={caja}>{dentro}</div>
          })}
        </div>
      )}
    </Pagina>
  )
}
