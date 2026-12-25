import { ChevronDown, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { buildMenuTree, getConfig, getMenuItems, isExternal, menuHref, type MenuNode } from '../../lib/cms'
import { HTML_LANG, useIdioma } from '../../lib/idioma'
import type { MenuItem, SiteConfig } from '../../types/db'
import ThemeToggle from '../ThemeToggle'
import SelectorIdioma from './SelectorIdioma'
import SocialLinks from './SocialLinks'
import SponsorsMarquee from './SponsorsMarquee'

export default function PublicLayout() {
  const { lang, t, tr } = useIdioma()
  const [nodes, setNodes] = useState<MenuNode[]>([])
  const [config, setConfig] = useState<SiteConfig | null>(null)
  const [openMobile, setOpenMobile] = useState(false)
  const location = useLocation()

  useEffect(() => {
    getMenuItems().then((items) => setNodes(buildMenuTree(items)))
    getConfig().then(setConfig)
  }, [])

  // La gestión interna no está traducida: al salir de la web pública vuelve a castellano.
  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang]
    return () => {
      document.documentElement.lang = 'es'
    }
  }, [lang])

  useEffect(() => {
    setOpenMobile(false)
  }, [location.pathname])

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="senyera h-1" />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/club-crest.png" alt={t('Escudo Muro CF')} className="h-12 w-12 object-contain" />
            <span className="whitespace-nowrap text-lg font-extrabold [font-stretch:114%]">Muro CF</span>
          </Link>

          <nav className="hidden items-center lg:flex">
            {nodes.map((n) => <DesktopMenuItem key={n.item.id} node={n} />)}
          </nav>

          <div className="flex items-center">
            <SelectorIdioma />
            <ThemeToggle tr={tr} />
            <Link to="/acceso" className="btn-secondary ml-2 hidden sm:inline-flex">{t('Acceso')}</Link>
            <button className="btn-icon lg:hidden" onClick={() => setOpenMobile((v) => !v)} aria-label={t('Menú')} aria-expanded={openMobile}>
              {openMobile ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {openMobile && (
          <nav className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-zinc-200 px-4 pb-6 pt-2 lg:hidden dark:border-zinc-800">
            {nodes.map((n) => <MobileMenuItem key={n.item.id} node={n} />)}
            <Link to="/acceso" className="btn-secondary mt-4 w-full">{t('Acceso')}</Link>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <PublicFooter config={config} />
    </div>
  )
}

function Enlace({ item, className }: { item: MenuItem; className: string }) {
  const { tr } = useIdioma()
  const href = menuHref(item)
  return isExternal(item)
    ? <a href={href} target="_blank" rel="noreferrer" className={className}>{tr(item.label)}</a>
    : <NavLink to={href} end className={({ isActive }) => `${className} ${isActive ? 'text-accent' : ''}`}>{tr(item.label)}</NavLink>
}

const ENLACE = 'rounded-xl px-3.5 py-2.5 text-sm font-semibold transition hover:bg-zinc-500/15'

function DesktopMenuItem({ node: { item, children } }: { node: MenuNode }) {
  if (children.length === 0) return <Enlace item={item} className={ENLACE} />
  return (
    <div className="group relative flex items-center">
      <Enlace item={item} className={`${ENLACE} pr-8`} />
      <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 transition group-focus-within:rotate-180 group-hover:rotate-180" />
      <div className="invisible absolute left-0 top-full z-50 min-w-52 translate-y-1 pt-2 opacity-0 transition group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
        <div className="card flex flex-col p-1.5 shadow-pop">
          {children.map((c) => <Enlace key={c.id} item={c} className="rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-zinc-500/15" />)}
        </div>
      </div>
    </div>
  )
}

function MobileMenuItem({ node: { item, children } }: { node: MenuNode }) {
  return (
    <div className="border-b border-zinc-200 py-1.5 dark:border-zinc-800">
      <Enlace item={item} className="block py-2.5 text-xl font-extrabold" />
      {children.length > 0 && (
        <div className="grid grid-cols-2 pb-2">
          {children.map((c) => <Enlace key={c.id} item={c} className="py-2.5 text-zinc-600 dark:text-zinc-300" />)}
        </div>
      )}
    </div>
  )
}

function PublicFooter({ config }: { config: SiteConfig | null }) {
  const { t } = useIdioma()
  const c = config?.contacto
  return (
    <footer className="bg-zinc-950 text-sm text-zinc-300 dark:border-t dark:border-zinc-800">
      <div className="senyera h-1.5" />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <SponsorsMarquee />
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img src="/club-crest.png" alt="" className="h-16 w-16 object-contain" />
            <div className="space-y-0.5">
              <p className="text-base font-extrabold text-white">Muro Club de Fútbol</p>
              {c?.direccion && <p>{c.direccion}</p>}
              {c?.telefono && <p><a className="hover:text-white" href={`tel:${c.telefono}`}>{t('Tel.')} {c.telefono}</a></p>}
              {c?.email && <p><a className="hover:text-white" href={`mailto:${c.email}`}>{c.email}</a></p>}
            </div>
          </div>
          <SocialLinks redes={c?.redes ?? {}} />
        </div>
        <p className="mt-8 text-zinc-400">
          © {new Date().getFullYear()} Muro Club de Fútbol · <Link to="/acceso" className="hover:text-white">{t('Acceso área privada')}</Link>
        </p>
      </div>
    </footer>
  )
}
