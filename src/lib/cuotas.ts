import { csv, fechaEs } from './inscripciones'
import type { CuotaCategoria, Inscripcion, PagoTarjeta, Plazo, Recibo } from '../types/db'

export const CATEGORIAS = ['Querubín', 'Prebenjamín', 'Benjamín', 'Alevín', 'Infantil', 'Cadete', 'Juvenil', 'Amateur']
/** Punto de partida al configurar una temporada. F8: 300 €, F11: 350 €. Amateur no paga cuota. */
export const CUOTAS_HABITUALES: CuotaCategoria[] = [
  ...['Querubín', 'Prebenjamín', 'Benjamín', 'Alevín'].map((categoria) => ({ categoria, importe: 300 })),
  ...['Infantil', 'Cadete', 'Juvenil'].map((categoria) => ({ categoria, importe: 350 })),
]
/** Reserva al inscribirse. Se descuenta de la cuota. */
export const RESERVA_HABITUAL = 50
/** El resto, en dos partes iguales: finales de agosto y de diciembre del año en que empieza la temporada. */
export const plazosHabituales = (temporada: string): Plazo[] => [
  { nombre: 'Primer pago', porcentaje: 50, vence: `${temporada.slice(0, 4)}-08-30` },
  { nombre: 'Segundo pago', porcentaje: 50, vence: `${temporada.slice(0, 4)}-12-30` },
]

export const METODOS: Record<string, string> = {
  transferencia: 'Transferencia', bizum: 'Bizum', efectivo: 'Efectivo', tarjeta: 'Tarjeta', otro: 'Otro',
}

export type EstadoCobro = 'vencido' | 'pendiente' | 'pagado' | 'anulado'
export const ESTADOS_COBRO: Record<EstadoCobro, { label: string; clase: string }> = {
  vencido: { label: 'Fuera de plazo', clase: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  pendiente: { label: 'Pendiente', clase: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  pagado: { label: 'Pagado', clase: 'bg-green-500/15 text-green-700 dark:text-green-300' },
  anulado: { label: 'Anulado', clase: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300' },
}

/** Fecha local de hoy como 'YYYY-MM-DD'. */
export const hoyIso = () => new Date().toLocaleDateString('sv-SE')

export const estadoCobro = (r: Recibo, hoy = hoyIso()): EstadoCobro =>
  r.estado === 'pendiente' && r.vence < hoy ? 'vencido' : r.estado

const MARCAS: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express' }
export const nombreTarjeta = (t: PagoTarjeta) => `${MARCAS[t.marca] ?? ''} ···· ${t.ultimos4}`.trim()

const formato = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
export const euros = (n: number) => formato.format(n)

/** Suma en céntimos para no arrastrar decimales. */
export const suma = (rs: Recibo[]) => rs.reduce((t, r) => t + Math.round(r.importe * 100), 0) / 100

/** Código corto que la familia pone en el concepto del pago. */
export const referencia = (r: Recibo) => r.id.slice(0, 8).toUpperCase()

export function recibosCsv(lista: Recibo[], solicitud: (id: string) => Inscripcion | undefined, equipo: (id: string | null) => string): string {
  return csv([
    ['Referencia', 'Nombre', 'Apellidos', 'Equipo', 'Concepto', 'Importe', 'Fecha límite', 'Estado', 'Forma de pago', 'Pagado el', 'Teléfono', 'Correo'],
    ...lista.map((r) => {
      const i = solicitud(r.inscripcion_id)
      return [
        referencia(r), i?.nombre ?? '', i?.apellidos ?? '', equipo(i?.equipo_id ?? null), r.concepto,
        r.importe.toFixed(2).replace('.', ','), fechaEs(r.vence), ESTADOS_COBRO[estadoCobro(r)].label,
        r.metodo ? METODOS[r.metodo] : '', r.pagado_el ? fechaEs(r.pagado_el) : '',
        i?.contactos[0]?.telefono ?? '', i?.contactos[0]?.email ?? '',
      ]
    }),
  ])
}
