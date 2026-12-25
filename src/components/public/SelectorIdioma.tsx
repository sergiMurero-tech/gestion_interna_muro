import { IDIOMAS, cambiarIdioma, useIdioma, type Idioma } from '../../lib/idioma'

/** Muestra el código (ES) y, encima, un desplegable transparente con los nombres completos. */
export default function SelectorIdioma() {
  const { lang, t } = useIdioma()
  return (
    <label className="relative whitespace-nowrap rounded-md bg-white/10 px-2.5 py-2 text-sm font-semibold leading-none focus-within:ring-2 focus-within:ring-gold hover:bg-white/20">
      <span aria-hidden="true" className="uppercase">{lang} <span className="text-xs text-gold">▾</span></span>
      <select
        aria-label={t('Idioma')}
        className="absolute inset-0 h-full w-full cursor-pointer text-base text-zinc-900 opacity-0"
        value={lang}
        onChange={(e) => cambiarIdioma(e.target.value as Idioma)}
      >
        {Object.entries(IDIOMAS).map(([k, nombre]) => <option key={k} value={k}>{nombre}</option>)}
      </select>
    </label>
  )
}
