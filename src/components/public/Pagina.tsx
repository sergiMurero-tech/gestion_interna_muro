import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Marco común de las páginas públicas: ancho, volver y titular. */
export default function Pagina({ titulo, texto, volver, estrecha, children }: {
  titulo?: string
  texto?: ReactNode
  volver?: { to: string; texto: string }
  estrecha?: boolean
  children?: ReactNode
}) {
  return (
    <div className={`mx-auto px-4 py-10 sm:px-6 sm:py-14 ${estrecha ? 'max-w-3xl' : 'max-w-6xl'}`}>
      {volver && (
        <Link to={volver.to} className="-mt-3 mb-4 inline-flex min-h-[2.75rem] items-center gap-1.5 font-semibold text-accent underline-offset-4 hover:underline">
          <ArrowLeft size={18} aria-hidden="true" /> {volver.texto}
        </Link>
      )}
      {titulo && <h1 className="text-4xl font-black leading-[1.05] [overflow-wrap:anywhere] sm:text-5xl">{titulo}</h1>}
      {texto && <div className="mt-3 text-lg text-zinc-600 dark:text-zinc-300">{texto}</div>}
      <div className={titulo ? 'mt-8 sm:mt-10' : ''}>{children}</div>
    </div>
  )
}

export function Galeria({ titulo, fotos }: { titulo?: string; fotos?: string[] | null }) {
  if (!fotos?.length) return null
  return (
    <section className="mt-12">
      {titulo && <h2 className="mb-5 text-2xl font-extrabold">{titulo}</h2>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {fotos.map((src, i) => <img key={i} src={src} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-2xl object-cover" />)}
      </div>
    </section>
  )
}
