import { Camera, ClipboardList, Mail } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { cambiarIdioma, idiomaElegido, useIdioma, type Idioma } from '../../lib/idioma'
import { useAuth } from '../../context/AuthContext'
import { ESTADOS, fechaEs, renovables } from '../../lib/inscripciones'
import { documentosQueFaltan } from '../../lib/documentos'
import { limpiarVuelta, pedirPago, vueltaDePago } from '../../lib/pagos'
import { COLUMNAS_TARJETA, type DocumentoRequerido, type Inscripcion, type InscripcionDocumento, type PagoTarjeta, type Profile, type Recibo, type Temporada, type TemporadaPagos } from '../../types/db'
import Spinner from '../../components/Spinner'
import CuotasFamilia from '../../components/public/CuotasFamilia'
import DocumentosFamilia from '../../components/public/DocumentosFamilia'
import InscripcionForm from '../../components/public/InscripcionForm'

export default function FamiliasPage() {
  const { session, profile, loading } = useAuth()
  const { t } = useIdioma()

  let contenido
  if (loading || (session && !profile)) contenido = <Spinner label={t('Cargando…')} />
  else if (!session) contenido = <AccesoFamilias />
  else if (profile?.rol !== 'familia') contenido = <CuentaDelClub />
  else contenido = <MisSolicitudes email={session.user.email ?? ''} perfil={profile} />

  return <div className={`mx-auto px-4 py-8 sm:px-6 sm:py-12 ${session ? 'max-w-3xl' : 'max-w-6xl'}`}>{contenido}</div>
}

/** Los correos salen en el idioma que la familia usa en el portal. */
function useIdiomaDeCorreos(perfil: Profile) {
  const { lang } = useIdioma()
  const enServidor = useRef(perfil.idioma ?? null)

  useEffect(() => {
    if (enServidor.current === lang) return
    // En un dispositivo nuevo manda lo que eligió antes, no el idioma del navegador.
    if (enServidor.current && !idiomaElegido()) return cambiarIdioma(enServidor.current as Idioma)
    enServidor.current = lang
    supabase.rpc('guardar_idioma', { p_idioma: lang }).then(({ error }) => {
      if (error) console.error('No se ha podido guardar el idioma', error.message)
    })
  }, [lang])
}

function CuentaDelClub() {
  const { t } = useIdioma()
  const { signOut } = useAuth()
  return (
    <div className="card p-6 text-center">
      <p className="mb-4">{t('Has entrado con una cuenta del club. Para inscribir a un jugador, sal y entra con tu correo personal.')}</p>
      <button className="btn-primary" onClick={() => signOut()}>{t('Salir')}</button>
    </div>
  )
}

const PASOS = [
  { icono: Mail, titulo: 'Entra con tu correo', texto: 'Sin contraseña: te enviamos un enlace y un código.' },
  { icono: ClipboardList, titulo: 'Rellena la solicitud', texto: 'Una por cada jugador. Tardarás unos minutos.' },
  { icono: Camera, titulo: 'Sube los documentos', texto: 'Puedes hacerles una foto con el móvil.' },
] as const

function AccesoFamilias() {
  const { sendEmailCode, verifyEmailCode } = useAuth()
  const { t, tr } = useIdioma()
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [temporada, setTemporada] = useState<Temporada | null | undefined>(undefined)

  useEffect(() => {
    supabase.from('temporadas').select('*').eq('abierta', true).maybeSingle()
      .then(({ data }) => setTemporada((data as Temporada | null) ?? null))
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const correo = email.trim().toLowerCase()
    const { error: err } = enviado
      ? await verifyEmailCode(correo, codigo.replace(/\s/g, ''))
      : await sendEmailCode(correo)
    setBusy(false)
    if (err) return setError(err)
    if (!enviado) setEnviado(true)
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
      <div>
      <h1 className="mb-3 text-4xl font-black sm:text-5xl">{t('Inscripciones')}</h1>
      <p className="mb-6 max-w-md text-lg text-zinc-600 dark:text-zinc-300">
        {temporada
          ? t('Abiertas para la temporada {temporada}. Entra con tu correo para enviar o consultar solicitudes.', { temporada: temporada.nombre })
          : temporada === null
            ? t('Ahora mismo no hay inscripciones abiertas. Si ya enviaste una solicitud, entra para consultarla.')
            : t('Entra con tu correo para enviar o consultar solicitudes.')}
      </p>
      <form onSubmit={submit} className="card space-y-4 p-6 sm:p-8">
        {!enviado ? (
          <label className="block">
            <span className="label">{t('Correo del padre, madre, tutor o jugador adulto')}</span>
            <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        ) : (
          <>
            <p className="alert-ok">
              {t('Te hemos enviado un correo a {email}. Pulsa su enlace o escribe aquí el código. Si no llega, mira en spam.', { email: email.trim() })}
            </p>
            <label className="block">
              <span className="label">{t('Código')}</span>
              <input className="input" inputMode="numeric" autoComplete="one-time-code" required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            </label>
          </>
        )}
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {t(busy ? 'Un momento…' : enviado ? 'Entrar' : 'Enviarme el acceso')}
        </button>
        {enviado && (
          <button type="button" className="w-full text-sm text-zinc-600 hover:underline dark:text-zinc-300"
            onClick={() => { setEnviado(false); setCodigo(''); setError(null) }}>
            {t('Cambiar el correo o pedir otro código')}
          </button>
        )}
      </form>
      </div>
      <section className="rounded-3xl bg-zinc-950 p-7 text-white sm:p-10 dark:bg-zinc-900">
        <h2 className="mb-8 text-3xl font-extrabold leading-tight">{t('Inscripción en tres pasos')}</h2>
        <ol className="space-y-6">
          {PASOS.map(({ icono: Icono, titulo, texto }) => (
            <li key={titulo} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold text-zinc-950"><Icono size={21} aria-hidden="true" /></span>
              <div>
                <h3 className="font-bold">{t(titulo)}</h3>
                <p className="text-zinc-300">{t(texto)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function MisSolicitudes({ email, perfil }: { email: string; perfil: Profile }) {
  const { t, tr } = useIdioma()
  useIdiomaDeCorreos(perfil)
  const { signOut } = useAuth()
  const [temporadas, setTemporadas] = useState<Temporada[]>([])
  const [lista, setLista] = useState<Inscripcion[]>([])
  const [requeridos, setRequeridos] = useState<DocumentoRequerido[]>([])
  const [documentos, setDocumentos] = useState<InscripcionDocumento[]>([])
  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [pagos, setPagos] = useState<TemporadaPagos[]>([])
  const [tarjetas, setTarjetas] = useState<PagoTarjeta[]>([])
  const [vuelta] = useState(vueltaDePago)
  const [avisoPago, setAvisoPago] = useState<'ok' | 'no' | 'mirando' | null>(vuelta && (vuelta.ok ? 'mirando' : 'no'))
  const [renueva, setRenueva] = useState<Inscripcion | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  // undefined = listado · null = nueva · inscripción = corregir
  const [editando, setEditando] = useState<Inscripcion | null | undefined>(undefined)

  const load = useCallback(async () => {
    const [te, i, r, d, c, p, ta] = await Promise.all([
      supabase.from('temporadas').select('*'),
      supabase.from('inscripciones').select('*').order('created_at', { ascending: false }),
      supabase.from('documentos_requeridos').select('*').order('orden'),
      supabase.from('inscripcion_documentos').select('*'),
      supabase.from('recibos').select('*').order('vence'),
      supabase.from('temporada_pagos').select('*'),
      supabase.from('pago_tarjetas').select(COLUMNAS_TARJETA),
    ])
    setError(te.error || i.error || r.error || d.error || c.error || p.error || ta.error ? 'No se han podido cargar todos los datos. Recarga la página.' : null)
    setTemporadas((te.data ?? []) as Temporada[])
    setLista((i.data ?? []) as Inscripcion[])
    setRequeridos((r.data ?? []) as DocumentoRequerido[])
    setDocumentos((d.data ?? []) as InscripcionDocumento[])
    setRecibos((c.data ?? []) as Recibo[])
    setPagos((p.data ?? []) as TemporadaPagos[])
    setTarjetas((ta.data ?? []) as PagoTarjeta[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load().then(limpiarVuelta)
    // Al volver de Stripe se comprueba el resultado sin esperar a que llegue su aviso.
    if (vuelta?.ok) pedirPago({ accion: 'comprobar', inscripcion: vuelta.solicitud }).then(async ({ error: e }) => {
      await load()
      setAvisoPago(e ? null : 'ok')
      if (e) setError('No hemos podido comprobar el pago todavía. No vuelvas a pagar: recarga la página en unos minutos.')
    })
  }, [load, vuelta])

  if (loading) return <Spinner label={t('Cargando solicitudes…')} />

  const abierta = temporadas.find((x) => x.abierta)
  const porRenovar = abierta ? renovables(lista, abierta.id) : []
  const temporadaForm = editando ? temporadas.find((x) => x.id === editando.temporada_id) : abierta

  if (editando !== undefined && temporadaForm) {
    return (
      <InscripcionForm
        temporada={temporadaForm}
        inscripcion={editando}
        plantilla={lista[0] ?? null}
        renueva={editando ? null : renueva}
        email={email}
        pagos={editando ? null : pagos.find((p) => p.temporada_id === temporadaForm.id) ?? null}
        onCancel={() => setEditando(undefined)}
        onDone={async () => {
          await load()
          setEditando(undefined)
          setOk(true)
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="title">{t('Mis solicitudes')}</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {email} · <button className="underline" onClick={() => signOut()}>{t('Salir')}</button>
          </p>
        </div>
        {abierta && (
          <button className="btn-primary" onClick={() => { setOk(false); setRenueva(null); setEditando(null) }}>
            {t(lista.length ? '+ Inscribir a otro jugador' : 'Empezar inscripción')}
          </button>
        )}
      </div>

      {ok && (
        <p className="alert-ok mb-4">
          {t('Solicitud enviada.')} {t(lista.some((i) => i.estado === 'enviada' && documentosQueFaltan(i, requeridos, documentos).length > 0)
            ? 'Ahora sube los documentos que faltan, más abajo.'
            : 'Entra aquí con tu correo para ver la respuesta del club.')}{' '}
          {t('Te enviaremos un correo de confirmación. Puede tardar unos minutos; mira también en spam.')}
        </p>
      )}
      {ok && recibos.some((r) => r.tipo === 'reserva' && r.estado === 'pendiente') && (
        <p className="alert-info mb-4 font-semibold">
          {t(pagos.some((p) => p.tarjeta_activa && p.temporada_id === abierta?.id)
            ? 'Falta un paso: paga la reserva de plaza y autoriza los plazos.'
            : 'No olvides pagar la reserva de plaza.')}
        </p>
      )}
      {avisoPago === 'mirando' && <p role="status" className="alert-info mb-4">{t('Comprobando el pago…')}</p>}
      {avisoPago === 'ok' && <p role="status" className="alert-ok mb-4">{t('Hecho. Ya ves abajo cómo quedan tus pagos.')}</p>}
      {avisoPago === 'no' && <p role="status" className="alert-info mb-4">{t('No se ha completado el pago. Puedes volver a intentarlo cuando quieras.')}</p>}
      {error && <p role="alert" className="alert-error mb-4">{tr(error)}</p>}
      {!abierta && <p className="alert-info mb-4">{t('Ahora mismo no hay inscripciones abiertas.')}</p>}

      {abierta && porRenovar.length > 0 && (
        <section className="card mb-5 p-4">
          <h2 className="font-bold">{t('Renovar para la temporada {temporada}', { temporada: abierta.nombre })}</h2>
          <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-300">{t('Con los datos de la última vez ya rellenados.')}</p>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {porRenovar.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{i.nombre} {i.apellidos}</span>
                <button className="btn-primary" aria-label={t('Renovar a {nombre}', { nombre: `${i.nombre} ${i.apellidos}` })} onClick={() => { setOk(false); setRenueva(i); setEditando(null) }}>
                  {t('Renovar')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lista.length === 0 ? (
        <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">{t('Aún no has enviado ninguna solicitud.')}</div>
      ) : (
        <ul className="space-y-4">
          {lista.map((i) => (
            <li key={i.id} className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">{i.nombre} {i.apellidos}</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    {temporadas.find((x) => x.id === i.temporada_id)?.nombre} · {t('enviada el {fecha}', { fecha: fechaEs(i.created_at) })}
                  </p>
                </div>
                <span className={`badge ${ESTADOS[i.estado].clase}`}>
                  {tr(ESTADOS[i.estado].familia)}
                </span>
              </div>
              {i.mensaje_club && (
                <p className="mt-3 whitespace-pre-line rounded-lg bg-zinc-500/10 p-3 text-sm">
                  <strong>{t('Mensaje del club:')}</strong> {i.mensaje_club}
                </p>
              )}
              {(i.estado === 'enviada' || i.estado === 'correccion') && (
                <button
                  className={`mt-3 ${i.estado === 'correccion' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => { setOk(false); setEditando(i) }}
                >
                  {t(i.estado === 'correccion' ? 'Corregir datos' : 'Modificar datos')}
                </button>
              )}
              <CuotasFamilia
                inscripcion={i}
                recibos={recibos.filter((r) => r.inscripcion_id === i.id)}
                config={pagos.find((p) => p.temporada_id === i.temporada_id) ?? null}
                tarjeta={tarjetas.find((x) => x.inscripcion_id === i.id && x.activa) ?? null}
                onChange={load}
              />
              <DocumentosFamilia inscripcion={i} requeridos={requeridos} documentos={documentos} onChange={load} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
