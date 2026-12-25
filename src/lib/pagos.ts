import { supabase } from './supabase'

interface Peticion {
  accion: 'pagar' | 'comprobar' | 'quitar'
  inscripcion: string
  /** Vacío = solo guardar la tarjeta. */
  recibo?: string
  guardar?: boolean
  tope?: number
  idioma?: string
}

const SIN_CONEXION = 'No se ha podido conectar con el sistema de pago. Inténtalo más tarde.'

/** Llama a la función de servidor «pagos». Los errores vienen en castellano, listos para tr(). */
export async function pedirPago(p: Peticion): Promise<{ url?: string; pagado?: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke('pagos', { body: p })
  return error || !data ? { error: SIN_CONEXION } : data
}

/** Lee ?pago=ok|no al volver de Stripe. */
export function vueltaDePago(): { ok: boolean; solicitud: string } | null {
  const q = new URLSearchParams(window.location.search)
  const pago = q.get('pago')
  const solicitud = q.get('solicitud')
  return pago && solicitud ? { ok: pago === 'ok', solicitud } : null
}

/** Para que al recargar no vuelva a salir el aviso. */
export function limpiarVuelta() {
  const url = new URL(window.location.href)
  url.searchParams.delete('pago')
  url.searchParams.delete('solicitud')
  window.history.replaceState(window.history.state, '', url)
}
