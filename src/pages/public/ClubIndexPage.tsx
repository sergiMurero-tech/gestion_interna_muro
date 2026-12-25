import { ArrowRight } from 'lucide-react'
import Pagina from '../../components/public/Pagina'
import { Link } from 'react-router-dom'
import { useIdioma } from '../../lib/idioma'

const SECCIONES = [
  { label: 'Historia', to: '/club/historia' },
  { label: 'Directiva', to: '/club/directiva' },
  { label: 'Estadio', to: '/club/estadio' },
  { label: 'Patrocinadores', to: '/club/patrocinadores' },
  { label: 'Contacto', to: '/club/contacto' },
] as const

export default function ClubIndexPage() {
  const { t } = useIdioma()
  return (
    <Pagina titulo={t('El club')} estrecha>
      <ul>
        {SECCIONES.map((s) => (
          <li key={s.to} className="border-t border-zinc-300 last:border-b dark:border-zinc-700">
            <Link to={s.to} className="group flex items-center justify-between gap-4 py-5 text-2xl font-extrabold [font-stretch:114%]">
              {t(s.label)} <ArrowRight aria-hidden="true" className="text-accent transition group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}
