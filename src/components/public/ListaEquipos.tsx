import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useIdioma } from '../../lib/idioma'
import type { Equipo } from '../../types/db'

export default function ListaEquipos({ equipos }: { equipos: Equipo[] }) {
  const { tr } = useIdioma()
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
      {equipos.map((e) => (
        <li key={e.id}>
          <Link to={`/area-deportiva/${e.id}`} className="group flex items-center justify-between gap-3 border-t-2 border-current py-4">
            <span>
              <span className="block text-xl font-extrabold leading-tight [font-stretch:114%]">{e.nombre}</span>
              <span className="text-sm">{tr(e.categoria)}</span>
            </span>
            <ArrowRight aria-hidden="true" className="shrink-0 transition group-hover:translate-x-1" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
