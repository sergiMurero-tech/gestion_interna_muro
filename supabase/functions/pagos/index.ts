// Pagos con tarjeta a través de Stripe (ver README, «Pago con tarjeta»).
// La llaman tres sitios, y cada uno se identifica de una forma:
//   - Stripe, para contar qué ha pasado: firma «stripe-signature».
//   - Una tarea programada cada hora, para los cobros automáticos: «x-avisos-secret».
//   - La web, cuando una familia paga: su sesión. Los permisos los decide la base de datos.
// Los números de tarjeta se escriben en la página de Stripe y nunca pasan por aquí.
import Stripe from 'npm:stripe@17.7.0'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4'

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`Falta la variable ${k}`)
  return v
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const responder = (datos: unknown, status = 200) => Response.json(datos, { status, headers: cors })

/** Error que puede leer la familia. */
class Aviso extends Error {}

function conectar() {
  const clave = env('STRIPE_SECRET_KEY')
  // Solo para las pruebas en local: apunta a un simulador en lugar de a Stripe.
  const local = Deno.env.get('STRIPE_LOCAL_PORT')
  const stripe = new Stripe(clave, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1,
    timeout: 20000,
    ...(local ? { host: 'localhost', port: Number(local), protocol: 'http' as const } : {}),
  })
  const servicio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(env('SUPABASE_SECRET_KEYS')).default
  const db = createClient(env('SUPABASE_URL'), servicio, { auth: { persistSession: false } })
  return { stripe, db, prueba: /^(sk|rk)_test_/.test(clave) }
}
type Conexion = ReturnType<typeof conectar>

async function rpc<T>(db: SupabaseClient, nombre: string, args: object): Promise<T> {
  const { data, error } = await db.rpc(nombre, args)
  // P0001 = mensajes que escribe la propia base de datos, en castellano.
  if (error) throw error.code === 'P0001' ? new Aviso(error.message) : new Error(`${nombre}: ${error.message}`)
  return data as T
}

const idDe = (x: string | { id: string } | null | undefined) => (typeof x === 'string' ? x : x?.id ?? null)

// ---------- Lo que ha pasado en Stripe se anota en la base de datos ----------

async function olvidar({ stripe }: Conexion, metodo: string | null) {
  if (!metodo) return
  try {
    await stripe.paymentMethods.detach(metodo)
  } catch (e) {
    console.error('No se ha podido quitar la tarjeta en Stripe', metodo, (e as Error).message)
  }
}

async function guardarTarjeta(c: Conexion, pago: string, cliente: string | null, metodo: string | null) {
  if (!cliente || !metodo) return
  const pm = await c.stripe.paymentMethods.retrieve(metodo)
  const sobra = await rpc<string | null>(c.db, 'guardar_tarjeta', {
    p_pago: pago, p_cliente: cliente, p_metodo: metodo,
    p_marca: pm.card?.brand ?? '', p_ultimos4: pm.card?.last4 ?? '', p_prueba: c.prueba,
  })
  await olvidar(c, sobra)
}

async function anotarCobro(c: Conexion, pi: Stripe.PaymentIntent) {
  const pago = pi.metadata?.pago
  if (!pago || pi.status !== 'succeeded') return
  const r = await rpc<string>(c.db, 'confirmar_pago', {
    p_pago: pago, p_intento: pi.id, p_centimos: pi.amount_received, p_prueba: c.prueba,
  })
  if (r === 'sobrante') console.error('Cobro de más: hay que devolverlo', pago, pi.id)
  if (pi.setup_future_usage === 'off_session') await guardarTarjeta(c, pago, idDe(pi.customer), idDe(pi.payment_method))
}

/** Mira en Stripe cómo ha acabado una página de pago. Devuelve true si ya está cerrada. */
async function revisarSesion(c: Conexion, pago: string, id: string): Promise<boolean> {
  const s = await c.stripe.checkout.sessions.retrieve(id, { expand: ['payment_intent', 'setup_intent'] })
  if (s.status === 'open') return false
  if (s.status === 'expired') {
    await rpc(c.db, 'cerrar_pago', { p_pago: pago, p_estado: 'caducado', p_error: '', p_definitivo: false })
  } else if (s.mode === 'setup') {
    await guardarTarjeta(c, pago, idDe(s.customer), idDe((s.setup_intent as Stripe.SetupIntent | null)?.payment_method))
  } else if (s.payment_intent) {
    await anotarCobro(c, s.payment_intent as Stripe.PaymentIntent)
  }
  return true
}

// ---------- 1) Avisos de Stripe ----------

async function webhook(req: Request, c: Conexion) {
  let ev: Stripe.Event
  try {
    ev = await c.stripe.webhooks.constructEventAsync(
      await req.text(), req.headers.get('stripe-signature') ?? '', env('STRIPE_WEBHOOK_SECRET'),
      undefined, Stripe.createSubtleCryptoProvider(),
    )
  } catch (e) {
    console.error('Firma no válida', (e as Error).message)
    return new Response('Firma no válida', { status: 400 })
  }
  if (ev.livemode === c.prueba) return responder({ ignorado: true })

  switch (ev.type) {
    case 'payment_intent.succeeded':
      // Se vuelve a leer: el aviso puede llegar tarde o con otro formato.
      if (ev.data.object.metadata?.pago) await anotarCobro(c, await c.stripe.paymentIntents.retrieve(ev.data.object.id))
      break
    case 'checkout.session.completed':
    case 'checkout.session.expired':
      if (ev.data.object.metadata?.pago) await revisarSesion(c, ev.data.object.metadata.pago, ev.data.object.id)
      break
    case 'charge.refunded': {
      const pi = idDe(ev.data.object.payment_intent)
      if (pi) await rpc(c.db, 'anotar_devolucion', { p_intento: pi, p_devuelto: ev.data.object.amount_refunded, p_reclamado: false })
      break
    }
    case 'charge.dispute.created': {
      const pi = idDe(ev.data.object.payment_intent)
      if (pi) await rpc(c.db, 'anotar_devolucion', { p_intento: pi, p_devuelto: 0, p_reclamado: true })
      break
    }
  }
  return responder({ ok: true })
}

// ---------- 2) Cobros automáticos ----------

interface Cobro {
  pago: string
  centimos: number
  cliente: string
  tarjeta: string
  email: string
  descripcion: string
}

/** Motivo en castellano y si tiene sentido volver a intentarlo con la misma tarjeta. */
function explicar(codigo: string): [motivo: string, definitivo: boolean] {
  if (codigo === 'insufficient_funds') return ['No había saldo suficiente', false]
  if (codigo === 'authentication_required') return ['El banco pide que la familia lo confirme', true]
  if (codigo === 'expired_card') return ['La tarjeta está caducada', true]
  if (['lost_card', 'stolen_card', 'pickup_card', 'restricted_card', 'invalid_account', 'card_not_supported', 'incorrect_number', 'revocation_of_authorization', 'revocation_of_all_authorizations', 'stop_payment_order'].includes(codigo))
    return ['La tarjeta ya no se puede usar', true]
  return ['El banco ha rechazado el cobro', false]
}

async function cobrar(c: Conexion, x: Cobro): Promise<'cobrado' | 'fallido' | 'pendiente'> {
  const cerrar = (estado: string, error: string, definitivo: boolean) =>
    rpc(c.db, 'cerrar_pago', { p_pago: x.pago, p_estado: estado, p_error: error, p_definitivo: definitivo })
  let pi: Stripe.PaymentIntent
  try {
    pi = await c.stripe.paymentIntents.create({
      amount: x.centimos, currency: 'eur', customer: x.cliente, payment_method: x.tarjeta,
      payment_method_types: ['card'], off_session: true, confirm: true,
      description: x.descripcion, receipt_email: x.email, metadata: { pago: x.pago },
      // La misma orden repetida no se cobra dos veces.
    }, { idempotencyKey: `cobro-${x.pago}` })
  } catch (e) {
    if (e instanceof Stripe.errors.StripeCardError) {
      const [motivo, definitivo] = explicar(e.decline_code ?? e.code ?? '')
      await cerrar('fallido', motivo, definitivo)
      return 'fallido'
    }
    if (e instanceof Stripe.errors.StripeAuthenticationError || e instanceof Stripe.errors.StripePermissionError) {
      // Clave mal puesta: no se ha cobrado y no es culpa de la familia.
      await cerrar('caducado', 'La clave de Stripe no es válida', false)
      throw e
    }
    if (e instanceof Stripe.errors.StripeInvalidRequestError) {
      console.error('Stripe no admite el cobro', x.pago, e.message)
      await cerrar('fallido', 'La tarjeta ya no se puede usar', true)
      return 'fallido'
    }
    // Sin respuesta clara: no se sabe si se cobró. Queda en marcha y se repite la misma orden.
    console.error('Cobro sin respuesta', x.pago, (e as Error).message)
    return 'pendiente'
  }
  if (pi.status !== 'succeeded') return 'pendiente'
  await anotarCobro(c, pi)
  return 'cobrado'
}

async function tarea(c: Conexion) {
  const total = { avisados: 0, cobrado: 0, fallido: 0, pendiente: 0 }
  for (const s of await rpc<{ pago: string; sesion: string }[]>(c.db, 'sesiones_por_revisar', { p_prueba: c.prueba, p_max: 20 })) {
    try {
      await revisarSesion(c, s.pago, s.sesion)
    } catch (e) {
      console.error('No se ha podido revisar el pago', s.pago, (e as Error).message)
    }
  }
  total.avisados = await rpc<number>(c.db, 'preparar_cobros', { p_prueba: c.prueba })
  // De pocos en pocos: si la función se corta, quedan como mucho estos a medias.
  const fin = Date.now() + 90_000
  for (let n = 0; n < 12 && Date.now() < fin; n++) {
    const lista = await rpc<Cobro[]>(c.db, 'tomar_cobros', { p_prueba: c.prueba, p_max: 5 })
    if (lista.length === 0) break
    for (const x of lista) {
      try {
        total[await cobrar(c, x)]++
      } catch (e) {
        if (e instanceof Stripe.errors.StripeError) throw e
        // Cobrado pero sin anotar: se repite la misma orden y se anota entonces.
        console.error('No se ha podido anotar el cobro', x.pago, (e as Error).message)
        total.pendiente++
      }
    }
  }
  return responder(total)
}

// ---------- 3) La familia, desde la web ----------

interface Inicio {
  pago: string
  sesion: string | null
  igual: boolean
  importe: number
  guardar: boolean
  recibo: string | null
  creado: number
  descripcion: string
  usuario: string
  email: string
}

async function cliente(c: Conexion, p: Inicio): Promise<string> {
  const ya = await rpc<string | null>(c.db, 'cliente_pago', { p_usuario: p.usuario, p_prueba: c.prueba, p_cliente: null })
  if (ya) return ya
  const nuevo = await c.stripe.customers.create({ email: p.email, metadata: { usuario: p.usuario } }, { idempotencyKey: `cliente-${p.usuario}-${p.email}` })
  return await rpc<string>(c.db, 'cliente_pago', { p_usuario: p.usuario, p_prueba: c.prueba, p_cliente: nuevo.id })
}

async function empezar(c: Conexion, familia: SupabaseClient, d: Record<string, unknown>, idioma: string): Promise<{ url?: string; pagado?: boolean }> {
  const args = { p_inscripcion: d.inscripcion, p_recibo: d.recibo ?? null, p_guardar: d.guardar === true, p_tope: d.tope ?? null }
  let p = await rpc<Inicio>(familia, 'iniciar_pago', args)

  // Ya tenía una página de pago abierta: se reutiliza o se cierra, para que nunca haya dos.
  if (p.sesion) {
    const s = await c.stripe.checkout.sessions.retrieve(p.sesion)
    if (s.status === 'open' && p.igual && s.url) return { url: s.url }
    if (s.status === 'open') {
      try {
        await c.stripe.checkout.sessions.expire(p.sesion)
      } catch {
        // Se ha pagado o caducado justo ahora: se mira a continuación.
      }
    }
    if (!(await revisarSesion(c, p.pago, p.sesion))) throw new Aviso('Hay un cobro en marcha para este recibo. Espera unos minutos.')
    if (s.status === 'complete') return { pagado: true }
    p = await rpc<Inicio>(familia, 'iniciar_pago', args)
    if (p.sesion) throw new Aviso('Hay un cobro en marcha para este recibo. Espera unos minutos.')
  }

  const vuelta = `${env('SITE_URL').replace(/\/$/, '')}/inscripciones/familias`
  const comun = {
    customer: await cliente(c, p),
    client_reference_id: p.pago,
    metadata: { pago: p.pago },
    payment_method_types: ['card' as const],
    locale: (idioma === 'fr' || idioma === 'en' ? idioma : 'es') as 'fr' | 'en' | 'es',
    success_url: `${vuelta}?pago=ok&solicitud=${d.inscripcion}`,
    cancel_url: `${vuelta}?pago=no&solicitud=${d.inscripcion}`,
    expires_at: p.creado + 3600,
  }
  const s = await c.stripe.checkout.sessions.create(
    p.recibo
      ? {
          ...comun, mode: 'payment',
          line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: Math.round(p.importe * 100), product_data: { name: p.descripcion } } }],
          payment_intent_data: {
            description: p.descripcion, metadata: { pago: p.pago }, receipt_email: p.email,
            ...(p.guardar ? { setup_future_usage: 'off_session' as const } : {}),
          },
        }
      : { ...comun, mode: 'setup', setup_intent_data: { metadata: { pago: p.pago } } },
    { idempotencyKey: `sesion-${p.pago}` },
  )
  await rpc(c.db, 'anotar_sesion', { p_pago: p.pago, p_sesion: s.id, p_prueba: c.prueba })
  return { url: s.url ?? undefined }
}

async function familiaPide(req: Request, c: Conexion) {
  const autorizacion = req.headers.get('authorization') ?? ''
  const publica = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  if (!autorizacion || !publica) return responder({ error: 'Entra con el enlace o código enviado a tu correo.' }, 401)
  // Con la sesión de la familia: la base de datos comprueba que la solicitud es suya.
  const familia = createClient(env('SUPABASE_URL'), publica, {
    auth: { persistSession: false }, global: { headers: { Authorization: autorizacion } },
  })
  const d = (await req.json()) as Record<string, unknown>
  switch (d.accion) {
    case 'pagar':
      return responder(await empezar(c, familia, d, String(d.idioma ?? 'es')))
    case 'comprobar':
      for (const x of await rpc<{ pago: string; sesion: string }[]>(familia, 'pagos_abiertos', { p_inscripcion: d.inscripcion })) {
        await revisarSesion(c, x.pago, x.sesion)
      }
      return responder({ ok: true })
    case 'quitar':
      await olvidar(c, await rpc<string>(familia, 'quitar_tarjeta', { p_inscripcion: d.inscripcion }))
      return responder({ ok: true })
  }
  return responder({ error: 'Petición no válida' }, 400)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return new Response('No permitido', { status: 405 })
  try {
    if (req.headers.has('stripe-signature')) return await webhook(req, conectar())
    if (req.headers.has('x-avisos-secret')) {
      if (req.headers.get('x-avisos-secret') !== env('AVISOS_SECRET')) return new Response('No autorizado', { status: 401 })
      return await tarea(conectar())
    }
    return await familiaPide(req, conectar())
  } catch (e) {
    if (e instanceof Aviso && !req.headers.has('stripe-signature')) return responder({ error: e.message })
    console.error(e)
    return responder({ error: 'No se ha podido conectar con el sistema de pago. Inténtalo más tarde.' }, 500)
  }
})
