import {
  CreditCard, ExternalLink, FileBadge, Globe, History, LayoutDashboard, LogOut, Menu, Settings2, ShieldHalf, ClipboardList,
  UserCog, Users, X, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { Rol } from '../types/db'
import ThemeToggle from './ThemeToggle'

const ROL_LABEL: Record<Rol, string> = {
  admin: 'Administrador',
  coordinador: 'Coordinador',
  entrenador: 'Entrenador',
  familia: 'Familia',
}

interface Enlace { to: string; label: string; icono: LucideIcon; end?: boolean }

const GRUPOS: { titulo: string; enlaces: Enlace[] }[] = [
  {
    titulo: 'Día a día',
    enlaces: [
      { to: '/gestion/admin', label: 'Panel', icono: LayoutDashboard, end: true },
      { to: '/gestion', label: 'Equipos', icono: ShieldHalf, end: true },
      { to: '/gestion/admin/inscripciones', label: 'Inscripciones', icono: ClipboardList },
      { to: '/gestion/admin/cuotas', label: 'Cuotas', icono: CreditCard },
      { to: '/gestion/admin/licencias', label: 'Licencias', icono: FileBadge },
    ],
  },
  {
    titulo: 'Club',
    enlaces: [
      { to: '/gestion/admin/jugadores', label: 'Jugadores', icono: Users },
      { to: '/gestion/admin/equipos', label: 'Editar equipos', icono: Settings2 },
      { to: '/gestion/admin/entrenadores', label: 'Entrenadores', icono: UserCog },
      { to: '/gestion/admin/historial', label: 'Historial', icono: History },
      { to: '/gestion/web', label: 'Página web', icono: Globe },
    ],
  },
]

function Marca() {
  return (
    <Link to="/gestion" className="flex items-center gap-3">
      <img src="/club-crest.png" alt="Escudo Muro CF" className="h-11 w-11 object-contain" />
      <span className="leading-tight">
        <span className="block font-extrabold [font-stretch:114%]">Muro CF</span>
        <span className="block text-xs text-zinc-400">Gestión del club</span>
      </span>
    </Link>
  )
}

function Menus() {
  return (
    <nav aria-label="Principal" className="space-y-6">
      {GRUPOS.map((g) => (
        <div key={g.titulo}>
          <p className="mb-1.5 px-3 text-xs text-zinc-400">{g.titulo}</p>
          {g.enlaces.map(({ to, label, icono: Icono, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
                  isActive ? 'bg-gold font-semibold text-zinc-950' : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icono size={19} aria-hidden="true" /> {label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  )
}

function Cuenta() {
  const { profile, signOut } = useAuth()
  return (
    <div className="flex items-center gap-1 border-t border-white/10 pt-3">
      <div className="min-w-0 flex-1 px-2 text-sm">
        <p className="truncate font-semibold">{profile?.nombre || profile?.email}</p>
        <p className="text-xs text-zinc-400">{ROL_LABEL[profile?.rol ?? 'entrenador']}</p>
      </div>
      <ThemeToggle />
      <button onClick={() => signOut()} className="btn-icon" aria-label="Salir" title="Salir"><LogOut size={19} /></button>
    </div>
  )
}

export default function Layout() {
  const { isAdmin, signOut } = useAuth()
  const { pathname } = useLocation()
  const cajon = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    cajon.current?.close()
  }, [pathname])

  const verWeb = (
    <a href="/" className="flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 text-sm font-medium text-zinc-300 hover:bg-white/10 hover:text-white">
      <ExternalLink size={19} aria-hidden="true" /> Ver la web
    </a>
  )

  return (
    <div className={`min-h-full ${isAdmin ? 'lg:pl-64' : ''}`}>
      {isAdmin && (
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-zinc-950 text-white lg:flex dark:border-r dark:border-zinc-800">
          <div className="senyera h-1.5" />
          <div className="px-5 py-5"><Marca /></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4"><Menus /></div>
          <div className="px-3 pb-3">{verWeb}<Cuenta /></div>
        </aside>
      )}

      <header className={`sticky top-0 z-30 bg-zinc-950 text-white ${isAdmin ? 'lg:hidden' : ''}`}>
        <div className="senyera h-1" />
        <div className={`mx-auto flex items-center justify-between gap-2 px-4 py-2 ${isAdmin ? '' : 'max-w-5xl'}`}>
          <Marca />
          {isAdmin ? (
            <button className="btn-icon" aria-label="Abrir el menú" onClick={() => cajon.current?.showModal()}><Menu size={22} /></button>
          ) : (
            <div className="flex items-center">
              <ThemeToggle />
              <button onClick={() => signOut()} className="btn text-zinc-200 hover:bg-white/10"><LogOut size={18} aria-hidden="true" /> Salir</button>
            </div>
          )}
        </div>
      </header>

      {isAdmin && (
        <dialog
          ref={cajon}
          aria-label="Menú"
          onClick={(e) => { if (e.target === e.currentTarget) cajon.current?.close() }}
          className="cajon m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-zinc-950 p-0 text-white"
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between py-3 pl-5 pr-3">
              <Marca />
              <button className="btn-icon" aria-label="Cerrar el menú" onClick={() => cajon.current?.close()}><X size={22} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4"><Menus /></div>
            <div className="px-3 pb-3">{verWeb}<Cuenta /></div>
          </div>
        </dialog>
      )}

      <main className={`mx-auto w-full px-4 py-6 sm:px-6 lg:py-9 ${isAdmin ? 'max-w-6xl lg:px-10' : 'max-w-5xl'}`}>
        <Outlet />
      </main>
    </div>
  )
}
