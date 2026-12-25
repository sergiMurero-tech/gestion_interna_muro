import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Patrocinador } from '../../types/db'

/** Carrusel infinito de logos de patrocinadores (sin dependencias, CSS marquee). */
export default function SponsorsMarquee() {
  const [items, setItems] = useState<Patrocinador[]>([])

  useEffect(() => {
    supabase
      .from('patrocinadores')
      .select('*')
      .eq('visible', true)
      .order('orden')
      .then(({ data }) => setItems((data ?? []) as Patrocinador[]))
  }, [])

  if (items.length === 0) return null

  // Se repite la lista hasta llenar pantallas anchas y luego se duplica: así el bucle no deja huecos ni da saltos.
  const vuelta = Array.from({ length: Math.ceil(12 / items.length) }, () => items).flat()
  const loop = [...vuelta, ...vuelta]

  return (
    <div className="group relative mb-10 overflow-hidden border-b border-white/10 pb-8">
      <div className="marquee-track flex w-max items-center py-2 group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]" style={{ animationDuration: `${vuelta.length * 3.5}s` }}>
        {loop.map((p, i) => {
          // Las copias son decorativas: ni se leen ni se recorren con el teclado.
          const oculto = i < items.length ? {} : { 'aria-hidden': true, tabIndex: -1 }
          const inner = p.logo_url ? (
            <img
              src={p.logo_url}
              alt={p.nombre}
              loading="lazy"
              className="h-12 max-w-[140px] object-contain opacity-90 brightness-0 invert transition group-hover:opacity-100"
            />
          ) : (
            <span className="whitespace-nowrap text-sm font-semibold text-zinc-300">{p.nombre}</span>
          )
          return p.enlace ? (
            <a key={i} href={p.enlace} target="_blank" rel="noreferrer" className="shrink-0 pr-10" {...oculto}>
              {inner}
            </a>
          ) : (
            <span key={i} className="shrink-0 pr-10" {...oculto}>
              {inner}
            </span>
          )
        })}
      </div>
    </div>
  )
}
