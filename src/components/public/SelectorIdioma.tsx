import { ChevronDown } from 'lucide-react'
import { IDIOMAS, cambiarIdioma, useIdioma, type Idioma } from '../../lib/idioma'

/** Muestra el código (ES) y, encima, un desplegable transparente con los nombres completos. */
export default function SelectorIdioma() {
  const { lang, t } = useIdioma()
  return (
    <label className="relative flex h-11 items-center gap-1 rounded-xl px-2.5 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-accent hover:bg-zinc-500/15">
      <span aria-hidden="true" className="uppercase">{lang}</span>
      <ChevronDown size={15} aria-hidden="true" />
      <select
        aria-label={t('Idioma')}
        className="selector-idioma absolute inset-0 h-full w-full cursor-pointer text-base text-zinc-900 opacity-0"
        value={lang}
        onChange={(e) => cambiarIdioma(e.target.value as Idioma)}
      >
        {Object.entries(IDIOMAS).map(([k, nombre]) => <option key={k} value={k}>{nombre}</option>)}
      </select>
    </label>
  )
}
