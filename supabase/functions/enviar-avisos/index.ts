// Envía los avisos pendientes de la tabla `avisos`. La llama una tarea
// programada de Supabase cada 5 minutos (ver README, sección 5).
// Funciona con cualquier servicio de correo que admita SMTP por el puerto 465.
import nodemailer from 'npm:nodemailer@6.9.16'
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`Falta la variable ${k}`)
  return v
}

interface Aviso {
  id: string
  tipo: string
  para: string | null
  nombre: string
  temporada: string
  faltan: string[]
}

// Correos con los datos justos: el detalle se consulta dentro del portal.
function redactar(a: Aviso, portal: string): { subject: string; text: string } {
  const de = `la solicitud de ${a.nombre} para la temporada ${a.temporada}`
  const lista = a.faltan.map((f) => `- ${f}`).join('\n')
  const faltan = lista ? `\n\nDocumentos pendientes:\n${lista}` : ''
  const [subject, cuerpo] = ({
    recibida: ['Hemos recibido tu solicitud', `Hemos recibido ${de}. Te avisaremos cuando el club la revise.${faltan}`],
    correccion: ['Tienes que corregir tu solicitud', `El club necesita que corrijas algún dato de ${de}. Entra en el portal para ver qué falta.`],
    aceptada: ['Solicitud aceptada', `El club ha aceptado ${de}.${faltan}`],
    documento: ['Hay que volver a subir un documento', `Algún documento de ${de} no es válido. Entra en el portal para ver el motivo y subirlo de nuevo.`],
    recordatorio: ['Faltan documentos de la inscripción', `Todavía faltan documentos en ${de}.${faltan}`],
    cuotas: ['Ya puedes consultar los pagos', `Ya están disponibles los pagos de ${de}. Entra en el portal para ver los importes, las fechas y cómo pagar.`],
    cuota_vencida: ['Tienes un pago pendiente', `Hay algún pago fuera de plazo en ${de}. Entra en el portal para consultarlo. Si ya lo has hecho, avisa al club.`],
  } as Record<string, [string, string]>)[a.tipo] ?? [
    'Novedades en tu solicitud',
    `Hay novedades en ${de}. Entra en el portal para consultarlas.`,
  ]
  return {
    subject: `Muro CF · ${subject}`,
    text: `Hola:\n\n${cuerpo}\n\nPortal de inscripciones: ${portal}\n\nMuro Club de Fútbol`,
  }
}

Deno.serve(async (req: Request) => {
  try {
    if (req.headers.get('x-avisos-secret') !== env('AVISOS_SECRET')) {
      return new Response('No autorizado', { status: 401 })
    }
    const clave =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(env('SUPABASE_SECRET_KEYS')).default
    const db = createClient(env('SUPABASE_URL'), clave, { auth: { persistSession: false } })
    // Se comprueba la configuración antes de tomar avisos, para no gastar reintentos.
    const from = env('SMTP_FROM')
    const portal = `${env('SITE_URL').replace(/\/$/, '')}/inscripciones/familias`
    const correo = nodemailer.createTransport({
      host: env('SMTP_HOST'),
      port: Number(Deno.env.get('SMTP_PORT') ?? 465),
      secure: true,
      auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
      connectionTimeout: 10000,
      socketTimeout: 15000,
    })

    const { data, error } = await db.rpc('tomar_avisos', { p_max: 20 })
    if (error) throw new Error(error.message)

    let enviados = 0
    let fallidos = 0
    for (const a of (data ?? []) as Aviso[]) {
      let fallo: string | null = null
      try {
        if (!a.para) throw new Error('La solicitud no tiene un correo asociado')
        await correo.sendMail({ from, to: a.para, ...redactar(a, portal) })
        enviados++
      } catch (e) {
        fallo = e instanceof Error ? e.message : String(e)
        fallidos++
      }
      const { error: err } = await db.rpc('cerrar_aviso', { p_id: a.id, p_error: fallo })
      if (err) console.error('No se pudo cerrar el aviso', a.id, err.message)
    }
    correo.close()
    return Response.json({ enviados, fallidos })
  } catch (e) {
    console.error(e)
    return new Response('Error interno', { status: 500 })
  }
})
