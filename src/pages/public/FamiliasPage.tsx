import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { ESTADOS, fechaEs, renovables } from '../../lib/inscripciones'
import { documentosQueFaltan } from '../../lib/documentos'
import type { DocumentoRequerido, Inscripcion, InscripcionDocumento, Recibo, Temporada, TemporadaPagos } from '../../types/db'
import Spinner from '../../components/Spinner'
import CuotasFamilia from '../../components/public/CuotasFamilia'
import DocumentosFamilia from '../../components/public/DocumentosFamilia'
import InscripcionForm from '../../components/public/InscripcionForm'

export default function FamiliasPage() {
  const { session, profile, loading } = useAuth()

  let contenido
  if (loading || (session && !profile)) contenido = <Spinner label="Cargando…" />
  else if (!session) contenido = <AccesoFamilias />
  else if (profile?.rol !== 'familia') contenido = <CuentaDelClub />
  else contenido = <MisSolicitudes email={session.user.email ?? ''} />

  return <div className="mx-auto max-w-3xl px-4 py-8">{contenido}</div>
}

function CuentaDelClub() {
  const { signOut } = useAuth()
  return (
    <div className="card p-6 text-center">
      <p className="mb-4">Has entrado con una cuenta del club. Para inscribir a un jugador, sal y entra con tu correo personal.</p>
      <button className="btn-primary" onClick={() => signOut()}>Salir</button>
    </div>
  )
}

function AccesoFamilias() {
  const { sendEmailCode, verifyEmailCode } = useAuth()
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
    <div className="mx-auto max-w-md">
      <h1 className="mb-2 text-3xl font-extrabold">Inscripciones</h1>
      <p className="mb-5 text-zinc-600 dark:text-zinc-300">
        {temporada
          ? `Abiertas para la temporada ${temporada.nombre}. Entra con tu correo para enviar o consultar solicitudes.`
          : temporada === null
            ? 'Ahora mismo no hay inscripciones abiertas. Si ya enviaste una solicitud, entra para consultarla.'
            : 'Entra con tu correo para enviar o consultar solicitudes.'}
      </p>
      <form onSubmit={submit} className="card space-y-4 p-6">
        {!enviado ? (
          <label className="block">
            <span className="label">Correo del padre, madre, tutor o jugador adulto</span>
            <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        ) : (
          <>
            <p className="alert-ok">
              Te hemos enviado un correo a {email.trim()}. Pulsa su enlace o escribe aquí el código. Si no llega, mira en spam.
            </p>
            <label className="block">
              <span className="label">Código</span>
              <input className="input" inputMode="numeric" autoComplete="one-time-code" required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            </label>
          </>
        )}
        {error && <p role="alert" className="alert-error">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Un momento…' : enviado ? 'Entrar' : 'Enviarme el acceso'}
        </button>
        {enviado && (
          <button type="button" className="w-full text-sm text-zinc-600 hover:underline dark:text-zinc-300"
            onClick={() => { setEnviado(false); setCodigo(''); setError(null) }}>
            Cambiar el correo o pedir otro código
          </button>
        )}
      </form>
    </div>
  )
}

function MisSolicitudes({ email }: { email: string }) {
  const { signOut } = useAuth()
  const [temporadas, setTemporadas] = useState<Temporada[]>([])
  const [lista, setLista] = useState<Inscripcion[]>([])
  const [requeridos, setRequeridos] = useState<DocumentoRequerido[]>([])
  const [documentos, setDocumentos] = useState<InscripcionDocumento[]>([])
  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [pagos, setPagos] = useState<TemporadaPagos[]>([])
  const [renueva, setRenueva] = useState<Inscripcion | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  // undefined = listado · null = nueva · inscripción = corregir
  const [editando, setEditando] = useState<Inscripcion | null | undefined>(undefined)

  const load = useCallback(async () => {
    const [t, i, r, d, c, p] = await Promise.all([
      supabase.from('temporadas').select('*'),
      supabase.from('inscripciones').select('*').order('created_at', { ascending: false }),
      supabase.from('documentos_requeridos').select('*').order('orden'),
      supabase.from('inscripcion_documentos').select('*'),
      supabase.from('recibos').select('*').order('vence'),
      supabase.from('temporada_pagos').select('*'),
    ])
    setError(t.error || i.error || r.error || d.error || c.error || p.error ? 'No se han podido cargar todos los datos. Recarga la página.' : null)
    setTemporadas((t.data ?? []) as Temporada[])
    setLista((i.data ?? []) as Inscripcion[])
    setRequeridos((r.data ?? []) as DocumentoRequerido[])
    setDocumentos((d.data ?? []) as InscripcionDocumento[])
    setRecibos((c.data ?? []) as Recibo[])
    setPagos((p.data ?? []) as TemporadaPagos[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading) return <Spinner label="Cargando solicitudes…" />

  const abierta = temporadas.find((t) => t.abierta)
  const porRenovar = abierta ? renovables(lista, abierta.id) : []
  const temporadaForm = editando ? temporadas.find((t) => t.id === editando.temporada_id) : abierta

  if (editando !== undefined && temporadaForm) {
    return (
      <InscripcionForm
        temporada={temporadaForm}
        inscripcion={editando}
        plantilla={lista[0] ?? null}
        renueva={editando ? null : renueva}
        email={email}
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
          <h1 className="text-2xl font-bold">Mis solicitudes</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {email} · <button className="underline" onClick={() => signOut()}>Salir</button>
          </p>
        </div>
        {abierta && (
          <button className="btn-primary" onClick={() => { setOk(false); setRenueva(null); setEditando(null) }}>
            {lista.length ? '+ Inscribir a otro jugador' : 'Empezar inscripción'}
          </button>
        )}
      </div>

      {ok && (
        <p className="alert-ok mb-4">
          Solicitud enviada. {lista.some((i) => i.estado === 'enviada' && documentosQueFaltan(i, requeridos, documentos).length > 0)
            ? 'Ahora sube los documentos que faltan, más abajo.'
            : 'Entra aquí con tu correo para ver la respuesta del club.'}
        </p>
      )}
      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {!abierta && <p className="alert-info mb-4">Ahora mismo no hay inscripciones abiertas.</p>}

      {abierta && porRenovar.length > 0 && (
        <section className="card mb-5 p-4">
          <h2 className="font-semibold">Renovar para la temporada {abierta.nombre}</h2>
          <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-300">Con los datos de la última vez ya rellenados.</p>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {porRenovar.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{i.nombre} {i.apellidos}</span>
                <button className="btn-primary" aria-label={`Renovar a ${i.nombre} ${i.apellidos}`} onClick={() => { setOk(false); setRenueva(i); setEditando(null) }}>
                  Renovar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lista.length === 0 ? (
        <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">Aún no has enviado ninguna solicitud.</div>
      ) : (
        <ul className="space-y-3">
          {lista.map((i) => (
            <li key={i.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{i.nombre} {i.apellidos}</p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    {temporadas.find((t) => t.id === i.temporada_id)?.nombre} · enviada el {fechaEs(i.created_at)}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ESTADOS[i.estado].clase}`}>
                  {ESTADOS[i.estado].familia}
                </span>
              </div>
              {i.mensaje_club && (
                <p className="mt-3 whitespace-pre-line rounded-lg bg-zinc-500/10 p-3 text-sm">
                  <strong>Mensaje del club:</strong> {i.mensaje_club}
                </p>
              )}
              {(i.estado === 'enviada' || i.estado === 'correccion') && (
                <button
                  className={`mt-3 ${i.estado === 'correccion' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => { setOk(false); setEditando(i) }}
                >
                  {i.estado === 'correccion' ? 'Corregir datos' : 'Modificar datos'}
                </button>
              )}
              <CuotasFamilia
                becado={i.estado === 'aceptada' && i.cuota_especial === 0}
                recibos={recibos.filter((r) => r.inscripcion_id === i.id)}
                instrucciones={pagos.find((p) => p.temporada_id === i.temporada_id)?.instrucciones ?? ''}
              />
              <DocumentosFamilia inscripcion={i} requeridos={requeridos} documentos={documentos} onChange={load} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
