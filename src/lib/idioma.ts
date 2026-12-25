import { useSyncExternalStore } from 'react'
import { TEXTOS, type Clave } from './textos'

/** Idiomas de la web pública y del portal de familias. La gestión interna va en castellano. */
export const IDIOMAS = { es: 'Castellano', va: 'Valencià', fr: 'Français', en: 'English' }
export type Idioma = keyof typeof IDIOMAS

const LOCALE: Record<Idioma, string> = { es: 'es-ES', va: 'ca-ES', fr: 'fr-FR', en: 'en-GB' }
/** Valor del atributo lang de la página. */
export const HTML_LANG: Record<Idioma, string> = { es: 'es', va: 'ca-valencia', fr: 'fr', en: 'en' }
const COLUMNA = { va: 0, fr: 1, en: 2 }
const GUARDADO = 'idioma'

const tiene = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
const valido = (x: string | null | undefined): x is Idioma => !!x && tiene(IDIOMAS, x)

function guardado(): Idioma | null {
  try {
    const x = localStorage.getItem(GUARDADO)
    return valido(x) ? x : null
  } catch {
    return null
  }
}

function inicial(): Idioma {
  // Los correos enlazan con ?lang=xx: cuenta como una elección.
  const url = new URL(window.location.href)
  const enlace = url.searchParams.get('lang')
  if (valido(enlace)) {
    recordar(enlace)
    // Se quita de la dirección para que al recargar no pise un cambio posterior.
    url.searchParams.delete('lang')
    window.history.replaceState(window.history.state, '', url)
    return enlace
  }
  const navegador = navigator.language.slice(0, 2).toLowerCase()
  return guardado() ?? (navegador === 'ca' ? 'va' : valido(navegador) ? navegador : 'es')
}

function recordar(x: Idioma) {
  try {
    localStorage.setItem(GUARDADO, x)
  } catch {
    /* sin almacenamiento: vale solo para esta visita */
  }
}

let actual = inicial()
const oyentes = new Set<() => void>()

/** true si la persona ha elegido idioma en este navegador (no solo se ha detectado). */
export const idiomaElegido = () => guardado() !== null

export function cambiarIdioma(x: Idioma) {
  actual = x
  recordar(x)
  oyentes.forEach((f) => f())
}

const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => {
    oyentes.delete(f)
  }
}

type Datos = Record<string, string | number>

function traducir(lang: Idioma, texto: string, datos?: Datos): string {
  const fila = lang !== 'es' && tiene(TEXTOS, texto) ? TEXTOS[texto as Clave] : null
  const s: string = fila ? fila[COLUMNA[lang as keyof typeof COLUMNA]] : texto
  return datos ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(datos[k] ?? '')) : s
}

export function useIdioma() {
  const lang = useSyncExternalStore(suscribir, () => actual)
  return {
    lang,
    /** Texto fijo de la app: TypeScript avisa si falta su traducción. */
    t: (clave: Clave, datos?: Datos) => traducir(lang, clave, datos),
    /** Texto que viene de la base de datos: se traduce si se conoce y, si no, se deja igual. */
    tr: (texto: string) => traducir(lang, texto),
    fechaLarga: (iso: string) =>
      new Date(iso).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric' }),
    dinero: (n: number) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: 'EUR' }).format(n),
  }
}
