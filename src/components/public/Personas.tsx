interface Persona {
  id: string
  nombre: string
  foto: string | null
  detalle?: string
  texto?: string
  dorsal?: number | null
}

/** Con fotos se muestran como fichas; si nadie tiene foto, como una lista limpia. */
export default function Personas({ personas }: { personas: Persona[] }) {
  if (!personas.some((p) => p.foto)) {
    return (
      <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {personas.map((p) => (
          <li key={p.id} className="flex items-center gap-4 border-t border-zinc-300 py-4 dark:border-zinc-700">
            {p.dorsal != null && <span className="w-9 shrink-0 text-2xl font-black text-accent [font-stretch:114%]">{p.dorsal}</span>}
            <Datos p={p} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {personas.map((p) => (
        <li key={p.id}>
          <div className="relative mb-3 grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl bg-zinc-200 dark:bg-zinc-800">
            {p.foto
              ? <img src={p.foto} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              : <img src="/club-crest.png" alt="" className="w-1/2 object-contain" />}
            {p.dorsal != null && (
              <span className="absolute left-2.5 top-2.5 grid h-10 min-w-[2.5rem] place-items-center rounded-xl bg-gold px-2 text-lg font-black text-zinc-950">{p.dorsal}</span>
            )}
          </div>
          <Datos p={p} />
        </li>
      ))}
    </ul>
  )
}

function Datos({ p }: { p: Persona }) {
  return (
    <div className="min-w-0">
      <h3 className="text-lg font-bold leading-tight [overflow-wrap:anywhere]">{p.nombre}</h3>
      {p.detalle && <p className="mt-0.5 text-zinc-600 dark:text-zinc-400">{p.detalle}</p>}
      {p.texto && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{p.texto}</p>}
    </div>
  )
}
