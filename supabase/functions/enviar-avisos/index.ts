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

interface Textos {
  /** «la solicitud de X para la temporada Y», para encajar en las frases. */
  de: (nombre: string, temporada: string) => string
  hola: string
  portal: string
  faltan: string
  otro: [string, string]
  tipos: Record<string, [asunto: string, cuerpo: string]>
}

// Correos con los datos justos: el detalle se consulta dentro del portal.
// {de} se sustituye por la solicitud. La lista de documentos se añade al final.
const TEXTOS: Record<string, Textos> = {
  es: {
    de: (n, t) => `la solicitud de ${n} para la temporada ${t}`,
    hola: 'Hola:', portal: 'Portal de inscripciones:', faltan: 'Documentos pendientes:',
    otro: ['Novedades en tu solicitud', 'Hay novedades en {de}. Entra en el portal para consultarlas.'],
    tipos: {
      recibida: ['Hemos recibido tu solicitud', 'Hemos recibido {de}. Te avisaremos cuando el club la revise.'],
      correccion: ['Tienes que corregir tu solicitud', 'El club necesita que corrijas algún dato de {de}. Entra en el portal para ver qué falta.'],
      aceptada: ['Solicitud aceptada', 'El club ha aceptado {de}.'],
      documento: ['Hay que volver a subir un documento', 'Algún documento de {de} no es válido. Entra en el portal para ver el motivo y subirlo de nuevo.'],
      recordatorio: ['Faltan documentos de la inscripción', 'Todavía faltan documentos en {de}.'],
      cuotas: ['Ya puedes consultar los pagos', 'Ya están disponibles los pagos de {de}. Entra en el portal para ver los importes, las fechas y cómo pagar.'],
      cuota_vencida: ['Tienes un pago pendiente', 'Hay algún pago fuera de plazo en {de}. Entra en el portal para consultarlo. Si ya lo has hecho, avisa al club.'],
    },
  },
  va: {
    de: (n, t) => `la sol·licitud de ${n} per a la temporada ${t}`,
    hola: 'Hola:', portal: 'Portal d’inscripcions:', faltan: 'Documents pendents:',
    otro: ['Novetats en la teua sol·licitud', 'Hi ha novetats en {de}. Entra en el portal per a consultar-les.'],
    tipos: {
      recibida: ['Hem rebut la teua sol·licitud', 'Hem rebut {de}. T’avisarem quan el club la revise.'],
      correccion: ['Has de corregir la teua sol·licitud', 'El club necessita que corregisques alguna dada de {de}. Entra en el portal per a veure què falta.'],
      aceptada: ['Sol·licitud acceptada', 'El club ha acceptat {de}.'],
      documento: ['Cal tornar a pujar un document', 'Algun document de {de} no és vàlid. Entra en el portal per a veure’n el motiu i tornar-lo a pujar.'],
      recordatorio: ['Falten documents de la inscripció', 'Encara falten documents en {de}.'],
      cuotas: ['Ja pots consultar els pagaments', 'Ja estan disponibles els pagaments de {de}. Entra en el portal per a veure els imports, les dates i com pagar.'],
      cuota_vencida: ['Tens un pagament pendent', 'Hi ha algun pagament fora de termini en {de}. Entra en el portal per a consultar-lo. Si ja l’has fet, avisa el club.'],
    },
  },
  fr: {
    de: (n, t) => `la demande de ${n} pour la saison ${t}`,
    hola: 'Bonjour,', portal: 'Portail des inscriptions :', faltan: 'Documents manquants :',
    otro: ['Du nouveau pour votre demande', 'Il y a du nouveau concernant {de}. Consultez le portail pour en savoir plus.'],
    tipos: {
      recibida: ['Nous avons reçu votre demande', 'Nous avons bien reçu {de}. Nous vous préviendrons quand le club l’aura examinée.'],
      correccion: ['Votre demande doit être corrigée', 'Le club vous demande de corriger des données dans {de}. Consultez le portail pour voir ce qu’il faut modifier.'],
      aceptada: ['Demande acceptée', 'Le club a accepté {de}.'],
      documento: ['Un document doit être envoyé à nouveau', 'Un document joint à {de} n’est pas valable. Consultez le portail pour en voir la raison et l’envoyer à nouveau.'],
      recordatorio: ['Il manque des documents pour l’inscription', 'Il manque encore des documents dans {de}.'],
      cuotas: ['Vous pouvez consulter les paiements', 'Les paiements liés à {de} sont disponibles. Consultez le portail pour voir les montants, les dates et comment payer.'],
      cuota_vencida: ['Vous avez un paiement en attente', 'Un paiement est en retard pour {de}. Consultez le portail pour le voir. Si vous l’avez déjà effectué, prévenez le club.'],
    },
  },
  en: {
    de: (n, t) => `${n}’s application for the ${t} season`,
    hola: 'Hello,', portal: 'Registration portal:', faltan: 'Missing documents:',
    otro: ['News about your application', 'There is news about {de}. Visit the portal to see it.'],
    tipos: {
      recibida: ['We have received your application', 'We have received {de}. We will let you know once the club has reviewed it.'],
      correccion: ['Your application needs correcting', 'The club needs you to correct some details in {de}. Visit the portal to see what to change.'],
      aceptada: ['Application accepted', 'The club has accepted {de}.'],
      documento: ['A document needs to be uploaded again', 'One of the documents in {de} is not valid. Visit the portal to see why and upload it again.'],
      recordatorio: ['Registration documents are missing', 'There are still documents missing from {de}.'],
      cuotas: ['You can now see the payments', 'The payments for {de} are now available. Visit the portal to see the amounts, dates and how to pay.'],
      cuota_vencida: ['You have a payment due', 'A payment is overdue for {de}. Visit the portal to check it. If you have already paid, let the club know.'],
    },
  },
}

function redactar(a: Aviso, idioma: string, portal: string): { subject: string; text: string } {
  const x = TEXTOS[idioma] ?? TEXTOS.es
  const [subject, frase] = x.tipos[a.tipo] ?? x.otro
  const cuerpo = frase.replace('{de}', () => x.de(a.nombre, a.temporada))
  const conLista = ['recibida', 'aceptada', 'recordatorio'].includes(a.tipo) && a.faltan.length > 0
  const faltan = conLista ? `\n\n${x.faltan}\n${a.faltan.map((f) => `- ${f}`).join('\n')}` : ''
  return {
    subject: `Muro CF · ${subject}`,
    text: `${x.hola}\n\n${cuerpo}${faltan}\n\n${x.portal} ${portal}?lang=${TEXTOS[idioma] ? idioma : 'es'}\n\nMuro Club de Fútbol`,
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
        // Si no se puede saber el idioma, el aviso sale igualmente en castellano.
        const { data: idioma } = await db.rpc('idioma_aviso', { p_id: a.id })
        await correo.sendMail({ from, to: a.para, ...redactar(a, idioma ?? 'es', portal) })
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
