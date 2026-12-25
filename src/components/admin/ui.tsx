import { ArrowLeft, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Título de la página, con su explicación y sus botones. */
export function Encabezado({ titulo, texto, volver, children }: {
  titulo: string
  texto?: ReactNode
  volver?: { to: string; texto: string }
  children?: ReactNode
}) {
  return (
    <div className="mb-6">
      {volver && (
        <Link to={volver.to} className="-mt-2 mb-1 inline-flex min-h-[2.5rem] items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
          <ArrowLeft size={16} aria-hidden="true" /> {volver.texto}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">{titulo}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
      {texto && <p className="mt-1.5 max-w-[65ch] text-zinc-600 dark:text-zinc-400">{texto}</p>}
    </div>
  )
}

/** Foto redonda o, si no hay, las iniciales. */
export function Avatar({ src, nombre, logo }: { src?: string | null; nombre: string; logo?: boolean }) {
  const caja = 'h-11 w-11 shrink-0 rounded-xl'
  if (src) return <img src={src} alt="" className={`${caja} ${logo ? 'bg-white object-contain p-1' : 'object-cover'}`} />
  const [a = '', b = ''] = nombre.trim().split(/\s+/)
  return (
    <span aria-hidden="true" className={`${caja} hidden place-items-center sm:grid bg-zinc-200 text-sm font-bold uppercase dark:bg-zinc-800`}>
      {a.charAt(0)}{b.charAt(0)}
    </span>
  )
}

/** Una línea de un listado: imagen, nombre, detalle y botones. */
export function Fila({ imagen, titulo, etiquetas, detalle, children, compacta, className = '' }: {
  imagen?: ReactNode
  titulo: ReactNode
  etiquetas?: ReactNode
  detalle?: ReactNode
  children?: ReactNode
  /** Pocos botones: caben en la misma línea también en el móvil. */
  compacta?: boolean
  className?: string
}) {
  return (
    <li className={`flex ${compacta ? '' : 'flex-wrap'} items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 ${className}`}>
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-4">
        {imagen}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold [overflow-wrap:anywhere]">{titulo}{etiquetas}</p>
          {detalle && <p className="text-sm text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">{detalle}</p>}
        </div>
      </div>
      {children && <div className={`flex items-center gap-2 ${compacta ? 'shrink-0' : 'flex-wrap'}`}>{children}</div>}
    </li>
  )
}

export function Lista({ vacia, children }: { vacia: string | false; children: ReactNode }) {
  if (vacia) return <p className="vacio">{vacia}</p>
  return <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">{children}</ul>
}

export function BotonEliminar({ que, onClick, disabled }: { que: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="btn-icon text-zinc-600 hover:!bg-red-500/15 hover:text-red-700 disabled:opacity-45 dark:text-zinc-400 dark:hover:text-red-300"
      aria-label={`Eliminar ${que}`}
      title="Eliminar"
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2 size={19} aria-hidden="true" />
    </button>
  )
}

/** Botones para filtrar un listado, con cuántos hay de cada tipo. */
export function Filtros<T extends string>({ nombre, valor, onChange, opciones }: {
  nombre: string
  valor: T
  onChange: (v: T) => void
  opciones: { valor: T; texto: string; cuantos: number }[]
}) {
  return (
    <div role="group" aria-label={nombre} className="mb-4 flex flex-wrap gap-2">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => onChange(o.valor)}
          className={`min-h-[2.5rem] rounded-full border px-3.5 text-sm font-medium transition ${
            valor === o.valor
              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
              : 'border-zinc-300 hover:bg-zinc-500/10 dark:border-zinc-700'
          }`}
        >
          {o.texto} <span className="opacity-70">{o.cuantos}</span>
        </button>
      ))}
    </div>
  )
}
