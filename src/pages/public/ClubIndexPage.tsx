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
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold text-zinc-900 dark:text-white">
        {t('El')} <span className="text-accent">{t('Club')}</span>
      </h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {SECCIONES.map((s) => (
          <Link
            key={s.to}
            to={s.to}
            className="card flex items-center justify-center border-gold/40 p-8 text-center text-lg font-bold text-accent transition hover:border-gold hover:shadow-md"
          >
            {t(s.label)}
          </Link>
        ))}
      </div>
    </div>
  )
}
