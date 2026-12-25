import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { ContactoInfo } from '../../types/db'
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold text-zinc-900 dark:text-white">{t('Contacto')}</h1>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="card space-y-4 p-6">
          {c.direccion && (
            <p className="text-zinc-600 dark:text-zinc-300">
              <span className="block text-sm font-semibold text-accent">{t('Dirección')}</span>
              {c.direccion}
            </p>
          )}
          {c.telefono && (
            <p className="text-zinc-600 dark:text-zinc-300">
              <span className="block text-sm font-semibold text-accent">{t('Teléfono')}</span>
              <a href={`tel:${c.telefono}`} className="hover:underline">
                {c.telefono}
              </a>
            </p>
          )}
          {c.email && (
            <p className="text-zinc-600 dark:text-zinc-300">
              <span className="block text-sm font-semibold text-accent">{t('Email')}</span>
              <a href={`mailto:${c.email}`} className="hover:underline">
                {c.email}
              </a>
            </p>
          )}

          {REDES.some((r) => redes[r.key]) && (
            <div>
              <span className="block text-sm font-semibold text-accent">{t('Redes sociales')}</span>
              <SocialLinks redes={redes} className="mt-2 text-zinc-700 dark:text-zinc-200" />
            </div>
          )}

          {!c.direccion && !c.telefono && !c.email && !REDES.some((r) => redes[r.key]) && (
            <p className="text-zinc-500 dark:text-zinc-400">{t('No hay información de contacto disponible.')}</p>
          )}
        </div>

        {mapa && (
          <div className="overflow-hidden rounded-lg">
            {mapa.startsWith('<') ? (
              // Código <iframe> de "Insertar mapa".
              <div
                className="aspect-video w-full [&>iframe]:h-full [&>iframe]:w-full"
                dangerouslySetInnerHTML={{ __html: mapa }}
              />
            ) : isEmbeddable(mapa) ? (
              <iframe src={mapa} title={t('Mapa')} className="h-80 w-full rounded-lg" loading="lazy" />
            ) : (
              // Una URL normal de Google Maps no se puede incrustar: enlazamos fuera.
              <a href={mapa} target="_blank" rel="noreferrer" className="btn-secondary w-full">
                {t('Ver ubicación en el mapa')}
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
