import type { ContactoFamiliar, EstadoInscripcion, Inscripcion, Jugador, Temporada } from '../types/db'

export const ESTADOS: Record<EstadoInscripcion, { label: string; familia: string; clase: string }> = {
  enviada: {
    label: 'Por revisar',
    familia: 'Enviada',
    clase: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  correccion: {
    label: 'Pendiente de corregir',
    familia: 'Hay que corregirla',
    clase: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  espera: {
    label: 'Lista de espera',
    familia: 'En lista de espera',
    clase: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300',
  },
  aceptada: {
    label: 'Aceptada',
    familia: 'Aceptada',
    clase: 'bg-green-500/15 text-green-700 dark:text-green-300',
  },
  rechazada: {
    label: 'No admitida',
    familia: 'No admitida',
    clase: 'bg-red-500/15 text-red-700 dark:text-red-300',
  },
}

/** Borradores de partida. Los [huecos] impiden abrir la temporada hasta rellenarlos. */
export const BORRADOR_PRIVACIDAD = `Responsable: Muro Club de Fútbol, [CIF], [dirección], [correo de contacto].
Finalidad: tramitar la inscripción y gestionar la actividad deportiva de la temporada.
Legitimación: [base jurídica validada por el asesor del club].
Destinatarios: [federación, mutualidad y proveedores tecnológicos que correspondan].
Conservación: [plazo].
Derechos: puedes solicitar el acceso, rectificación, supresión, oposición, limitación y portabilidad de los datos escribiendo a [correo de contacto]. También puedes reclamar ante la Agencia Española de Protección de Datos.`

export const BORRADOR_IMAGEN = `Autorizo a Muro Club de Fútbol a publicar el nombre, las fotografías y los vídeos del jugador en la web y las redes sociales del club para informar de su actividad deportiva. Es voluntario, no afecta a la inscripción y puedo retirar esta autorización escribiendo a [correo de contacto].`

/** Fecha 'YYYY-MM-DD' en formato español, sin pasar por zonas horarias. */
export function fechaEs(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('/')
}

export function esMenor(nacimiento: string, hoy = new Date()): boolean {
  const [y, m, d] = nacimiento.split('-').map(Number)
  if (!y || !m || !d) return true
  return new Date(y + 18, m - 1, d) > hoy
}

/** Categoría orientativa según el año de nacimiento y el de inicio de temporada. */
export function categoriaOrientativa(nacimiento: string, temporada: string): string {
  const edad = Number(temporada.slice(0, 4)) - Number(nacimiento.slice(0, 4))
  if (!Number.isFinite(edad) || edad < 0 || edad > 100) return ''
  if (edad < 6) return 'Querubín'
  if (edad < 8) return 'Prebenjamín'
  if (edad < 10) return 'Benjamín'
  if (edad < 12) return 'Alevín'
  if (edad < 14) return 'Infantil'
  if (edad < 16) return 'Cadete'
  if (edad < 19) return 'Juvenil'
  return 'Amateur'
}

export function normaliza(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Mismo nombre aunque cambie el orden de las palabras. */
const claveNombre = (s: string) => normaliza(s).split(' ').sort().join(' ')

/** Jugadores ya dados de alta cuyo nombre coincide (en cualquier orden de palabras). */
export function jugadoresParecidos(i: Inscripcion, jugadores: Jugador[]): Jugador[] {
  const buscado = claveNombre(`${i.nombre} ${i.apellidos}`)
  return jugadores.filter((j) => claveNombre(j.nombre_completo) === buscado)
}

const mismaPersona = (a: Inscripcion, b: Inscripcion) =>
  a.fecha_nacimiento === b.fecha_nacimiento &&
  claveNombre(`${a.nombre} ${a.apellidos}`) === claveNombre(`${b.nombre} ${b.apellidos}`)

/** Jugador al que ya se vinculó esta misma familia en otra temporada: es una renovación segura. */
export function jugadorQueRenueva(i: Inscripcion, todas: Inscripcion[], jugadores: Jugador[]): Jugador | null {
  const anterior = todas.find(
    (x) => x.jugador_id && x.usuario_id && x.usuario_id === i.usuario_id && x.temporada_id !== i.temporada_id && mismaPersona(x, i),
  )
  return jugadores.find((j) => j.id === anterior?.jugador_id) ?? null
}

/** Lo que la familia puede renovar: su última solicitud aceptada de cada jugador que aún no esté en la temporada. */
export function renovables(lista: Inscripcion[], temporadaId: string): Inscripcion[] {
  const actuales = lista.filter((i) => i.temporada_id === temporadaId)
  return [...lista]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((i) => i.temporada_id !== temporadaId && i.estado === 'aceptada' && !actuales.some((x) => mismaPersona(x, i)))
    .filter((i, k, todas) => todas.findIndex((x) => mismaPersona(x, i)) === k)
}

/** Jugadores activos de temporadas anteriores que no tienen solicitud en esta. */
export function sinRenovar(jugadores: Jugador[], deTemporada: Inscripcion[], temporada: string): Jugador[] {
  const ids = new Set(deTemporada.map((i) => i.jugador_id))
  const nombres = new Set(deTemporada.map((i) => claveNombre(`${i.nombre} ${i.apellidos}`)))
  return jugadores.filter(
    (j) => j.activo && j.temporada.trim() !== temporada && !ids.has(j.id) && !nombres.has(claveNombre(j.nombre_completo)),
  )
}

/** Otras solicitudes de la misma temporada para el mismo jugador (p. ej. una por cada progenitor). */
export function solicitudesRepetidas(i: Inscripcion, todas: Inscripcion[]): Inscripcion[] {
  const clave = (x: Inscripcion) => `${normaliza(`${x.nombre} ${x.apellidos}`)}|${x.fecha_nacimiento}`
  return todas.filter((x) => x.id !== i.id && x.temporada_id === i.temporada_id && clave(x) === clave(i))
}

function celda(v: string): string {
  // Evita que Excel interprete como fórmula un texto escrito por la familia.
  const seguro = /^[=+\-@\t\r]/.test(v) && !/^\+[\d ]+$/.test(v) ? `'${v}` : v
  return `"${seguro.replace(/"/g, '""')}"`
}

/** CSV con separador ';' y BOM: Excel en español lo abre directamente. */
export function csv(filas: string[][]): string {
  return '\uFEFF' + filas.map((f) => f.map(celda).join(';')).join('\r\n')
}

export function inscripcionesCsv(
  lista: Inscripcion[],
  temporada: Temporada,
  equipo: (id: string | null) => string,
): string {
  const contacto = (c?: ContactoFamiliar) =>
    c ? [c.nombre, c.relacion, c.documento, c.telefono, c.email] : ['', '', '', '', '']
  const cabContacto = (n: number) =>
    ['nombre', 'relación', 'DNI/NIE', 'teléfono', 'correo'].map((x) => `Contacto ${n}: ${x}`)
  const filas = [
    [
      'Temporada', 'Estado', 'Nombre', 'Apellidos', 'Nacimiento', 'Categoría orientativa', 'DNI/NIE',
      'Dirección', 'C.P.', 'Localidad', ...cabContacto(1), ...cabContacto(2),
      'Autoriza imagen', 'Equipo', 'En plantilla', 'Comentarios', 'Mensaje del club', 'Enviada',
    ],
    ...lista.map((i) => [
      temporada.nombre, ESTADOS[i.estado].label, i.nombre, i.apellidos, fechaEs(i.fecha_nacimiento),
      categoriaOrientativa(i.fecha_nacimiento, temporada.nombre), i.documento, i.direccion,
      i.codigo_postal, i.localidad, ...contacto(i.contactos[0]), ...contacto(i.contactos[1]),
      i.autoriza_imagen ? 'Sí' : 'No', equipo(i.equipo_id), i.jugador_id ? 'Sí' : 'No',
      i.comentarios, i.mensaje_club, fechaEs(i.created_at),
    ]),
  ]
  return csv(filas)
}
