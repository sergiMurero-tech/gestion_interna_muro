import { FileText, Handshake, ListTree, Newspaper, Settings2, Users } from 'lucide-react'
import { Encabezado } from '../../../components/admin/ui'
import { Link } from 'react-router-dom'

const SECCIONES = [
  { to: '/gestion/web/noticias', label: 'Noticias', desc: 'Escribir, publicar y destacar.', icono: Newspaper },
  { to: '/gestion/web/paginas', label: 'Páginas', desc: 'La historia del club y otras páginas.', icono: FileText },
  { to: '/gestion/web/directiva', label: 'Directiva', desc: 'Personas y cargos.', icono: Users },
  { to: '/gestion/web/patrocinadores', label: 'Patrocinadores', desc: 'Logotipos y enlaces.', icono: Handshake },
  { to: '/gestion/web/menu', label: 'Menú', desc: 'Apartados de la cabecera.', icono: ListTree },
  { to: '/gestion/web/config', label: 'Configuración', desc: 'Inscripciones, contacto y estadio.', icono: Settings2 },
]

export default function WebIndexPage() {
  return (
    <div>
      <Encabezado titulo="Página web" texto="Lo que se ve en la web pública del club." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {SECCIONES.map(({ to, label, desc, icono: Icono }) => (
          <Link key={to} to={to} className="card group flex items-start gap-4 p-5 transition hover:border-gold dark:hover:border-gold">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gold text-zinc-950"><Icono size={22} aria-hidden="true" /></span>
            <span>
              <span className="block text-lg font-bold">{label}</span>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{desc}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
