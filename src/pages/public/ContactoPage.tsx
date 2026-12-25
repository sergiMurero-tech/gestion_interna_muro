import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { ContactoInfo } from '../../types/db'
import { Mail, MapPin, Phone } from 'lucide-react'
import Pagina from '../../components/public/Pagina'
import Spinner from '../../components/Spinner'
import SocialLinks from '../../components/public/SocialLinks'

const REDES: { key: keyof NonNullable<ContactoInfo['redes']>; label: string }[] = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'x', label: 'X' },
  { key: 'youtube', label: 'YouTube' },
]

/** Solo las URL de "embed" de los mapas se pueden mostrar dentro de un iframe. */
function isEmbeddable(url: string): boolean {
  return /\/maps\/embed|\/embed\?|google\.com\/maps\/embed|output=embed/.test(url)
}

export default function ContactoPage() {
  const { t } = useIdioma()
  const [contacto, setContacto] = useState<ContactoInfo | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('site_config')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        setContacto((data?.contacto as ContactoInfo) ?? null)
        setLoading(false)
      })
  }, [])

  if (loading) return <Spinner label={t('Cargando…')} />

  const c = contacto ?? {}
  const redes = c.redes ?? {}
  const mapa = c.mapa_embed?.trim()

  const datos = [
    { icono: MapPin, titulo: t('Dirección'), valor: c.direccion },
    { icono: Phone, titulo: t('Teléfono'), valor: c.telefono, href: `tel:${c.telefono}` },
    { icono: Mail, titulo: t('Email'), valor: c.email, href: `mailto:${c.email}` },
  ].filter((d) => d.valor)
  const hayRedes = REDES.some((r) => redes[r.key])

  return (
    <Pagina titulo={t('Contacto')}>
      <div className={`grid gap-10 ${mapa ? 'md:grid-cols-[1fr_1.3fr]' : ''}`}>
        <div>
          <dl className="space-y-6">
            {datos.map(({ icono: Icono, titulo, valor, href }) => (
              <div key={titulo} className="flex gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gold text-zinc-950"><Icono size={22} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <dt className="text-sm text-zinc-600 dark:text-zinc-400">{titulo}</dt>
                  <dd className="text-lg font-semibold [overflow-wrap:anywhere]">
                    {href ? <a href={href} className="underline-offset-4 hover:underline">{valor}</a> : valor}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
          {hayRedes && (
            <section className={datos.length > 0 ? 'mt-10' : ''}>
              <h2 className="mb-3 text-xl font-bold">{t('Redes sociales')}</h2>
              <SocialLinks redes={redes} />
            </section>
          )}
          {datos.length === 0 && !hayRedes && <p className="vacio">{t('No hay información de contacto disponible.')}</p>}
        </div>

        {mapa && (mapa.startsWith('<') ? (
          // Código <iframe> de "Insertar mapa".
          <div className="aspect-[4/3] w-full overflow-hidden rounded-3xl [&>iframe]:h-full [&>iframe]:w-full" dangerouslySetInnerHTML={{ __html: mapa }} />
        ) : isEmbeddable(mapa) ? (
          <iframe src={mapa} title={t('Mapa')} className="aspect-[4/3] w-full rounded-3xl" loading="lazy" />
        ) : (
          // Una URL normal de Google Maps no se puede incrustar: enlazamos fuera.
          <div><a href={mapa} target="_blank" rel="noreferrer" className="btn-secondary"><MapPin size={18} aria-hidden="true" /> {t('Ver ubicación en el mapa')}</a></div>
        ))}
      </div>
    </Pagina>
  )
}
