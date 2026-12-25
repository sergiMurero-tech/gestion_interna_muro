import { BellRing, Download, Pencil } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { IDIOMAS } from '../../lib/idioma'
import {
  BORRADOR_IMAGEN, BORRADOR_PRIVACIDAD, ESTADOS, categoriaOrientativa, fechaEs, inscripcionesCsv,
  jugadorQueRenueva, jugadoresParecidos, normaliza, sinRenovar, solicitudesRepetidas,
} from '../../lib/inscripciones'
import { downloadBlob } from '../../lib/pdf'
import { borrarArchivosDe, documentosQueFaltan, requeridosDe } from '../../lib/documentos'
import type {
  Aviso, DocumentoRequerido, Equipo, EstadoInscripcion, Inscripcion, InscripcionDocumento, Jugador, Temporada,
} from '../../types/db'
import Modal from '../../components/Modal'
import Spinner from '../../components/Spinner'
import DocumentosRevision from '../../components/admin/DocumentosRevision'
import RequisitosEditor from '../../components/admin/RequisitosEditor'

export default function AdminInscripcionesPage() {
  const [temporadas, setTemporadas] = useState<Temporada[]>([])
  const [lista, setLista] = useState<Inscripcion[]>([])
  const [equipos, setEquipos] = useState<Equipo[]>([])
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [requeridos, setRequeridos] = useState<DocumentoRequerido[]>([])
  const [documentos, setDocumentos] = useState<InscripcionDocumento[]>([])
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [filtroDocs, setFiltroDocs] = useState('')
  const [info, setInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [temporadaId, setTemporadaId] = useState('')
  const [estado, setEstado] = useState<EstadoInscripcion | ''>('')
  const [busca, setBusca] = useState('')
  const [abierta, setAbierta] = useState<Inscripcion | null>(null)
  const [editTemporada, setEditTemporada] = useState<Temporada | null | undefined>(undefined)

  const load = useCallback(async () => {
    const [t, i, e, j, r, d, a] = await Promise.all([
      supabase.from('temporadas').select('*').order('nombre', { ascending: false }),
      supabase.from('inscripciones').select('*').order('created_at', { ascending: false }),
      supabase.from('equipos').select('*').order('nombre'),
      supabase.from('jugadores').select('*').order('nombre_completo'),
      supabase.from('documentos_requeridos').select('*').order('orden'),
      supabase.from('inscripcion_documentos').select('*'),
      supabase.from('avisos').select('*').neq('estado', 'enviado')
        .gte('created_at', new Date(Date.now() - 14 * 86400_000).toISOString()),
    ])
    const err = t.error ?? i.error ?? e.error ?? j.error ?? r.error ?? d.error ?? a.error
    setError(err ? `No se han podido cargar las inscripciones: ${err.message}` : null)
    const ts = (t.data ?? []) as Temporada[]
    setTemporadas(ts)
    setLista((i.data ?? []) as Inscripcion[])
    setEquipos(e.data ?? [])
    setJugadores(j.data ?? [])
    setRequeridos((r.data ?? []) as DocumentoRequerido[])
    setDocumentos((d.data ?? []) as InscripcionDocumento[])
    setAvisos((a.data ?? []) as Aviso[])
    setTemporadaId((id) => id || (ts.find((x) => x.abierta) ?? ts[0])?.id || '')
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const temporada = temporadas.find((t) => t.id === temporadaId)
  const deTemporada = useMemo(() => lista.filter((i) => i.temporada_id === temporadaId), [lista, temporadaId])
  const faltan = (i: Inscripcion) => documentosQueFaltan(i, requeridos, documentos).length
  const porRevisar = (i: Inscripcion) =>
    documentos.filter((d) => d.inscripcion_id === i.id && d.estado === 'pendiente').length
  // Más de una hora sin salir: el envío no está configurado o falla.
  const hayRequisitos = requeridos.some((r) => r.temporada_id === temporadaId)
  const atascados = avisos.filter(
    (a) => a.estado === 'error' || a.estado === 'caducado' || Date.now() - new Date(a.created_at).getTime() > 3600_000,
  )

  async function recordar() {
    setInfo(null)
    if (!confirm('Se enviará un correo a las familias con documentos pendientes. ¿Continuar?')) return
    const { data, error: err } = await supabase.rpc('recordar_documentos', { p_temporada: temporadaId })
    if (err) return setError(err.message)
    setInfo(
      data ? `Recordatorios preparados: ${data}. Saldrán en unos minutos.`
        : 'No hay nadie a quien avisar: no faltan documentos o ya se les avisó en los últimos 3 días.',
    )
    await load()
  }

  const visibles = deTemporada.filter(
    (i) =>
      (!estado || i.estado === estado) &&
      (!filtroDocs || (filtroDocs === 'faltan' ? faltan(i) > 0 : porRevisar(i) > 0)) &&
      normaliza(`${i.nombre} ${i.apellidos} ${i.contactos.map((c) => c.nombre).join(' ')}`).includes(normaliza(busca)),
  )
  const nombreEquipo = (id: string | null) => equipos.find((e) => e.id === id)?.nombre ?? ''

  const faltanPorRenovar = temporada ? sinRenovar(jugadores, deTemporada, temporada.nombre) : []

  if (loading) return <Spinner label="Cargando inscripciones…" />

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">Inscripciones</h1>
        <div className="flex flex-wrap gap-2">
          {temporada && (
            <>
              <button
                className="btn-secondary"
                disabled={visibles.length === 0}
                onClick={() =>
                  downloadBlob(
                    new Blob([inscripcionesCsv(visibles, temporada, nombreEquipo)], { type: 'text/csv;charset=utf-8' }),
                    `inscripciones_${temporada.nombre.replace('/', '-')}.csv`,
                  )
                }
              >
                <Download size={17} aria-hidden="true" /> Exportar para Excel ({visibles.length})
              </button>
              {hayRequisitos && (
                <button className="btn-secondary" onClick={recordar}><BellRing size={17} aria-hidden="true" /> Recordar documentos</button>
              )}
              <button className="btn-secondary" onClick={() => setEditTemporada(temporada)}><Pencil size={17} aria-hidden="true" /> Editar temporada</button>
            </>
          )}
          <button className="btn-primary" onClick={() => setEditTemporada(null)}>+ Temporada</button>
        </div>
      </div>

      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {info && <p role="status" className="alert-ok mb-4">{info}</p>}
      {atascados.length > 0 && (
        <p className="alert-error mb-4">
          {atascados.length === 1 ? 'Hay 1 correo que no ha salido' : `Hay ${atascados.length} correos que no han salido`}. Revisa la
          configuración del envío. Mientras tanto, avisa a esas familias por otra vía:{' '}
          {[...new Set(atascados.map((a) => lista.find((i) => i.id === a.inscripcion_id)).filter((i) => !!i).map((i) => `${i.nombre} ${i.apellidos}`))].slice(0, 5).join(', ')}
          {new Set(atascados.map((a) => a.inscripcion_id)).size > 5 && '…'}
        </p>
      )}

      {!temporada ? (
        <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">Crea una temporada para empezar a recibir solicitudes.</div>
      ) : (
        <>
          <p className={`mb-4 ${temporada.abierta ? 'alert-ok' : 'alert-info'}`}>
            {temporada.abierta
              ? `La temporada ${temporada.nombre} está abierta. Enlace para las familias: ${window.location.origin}/inscripciones/familias`
              : `La temporada ${temporada.nombre} está cerrada: no se admiten solicitudes nuevas.`}
          </p>
          <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1.5fr_2fr]">
            <select aria-label="Temporada" className="input" value={temporadaId} onChange={(e) => setTemporadaId(e.target.value)}>
              {temporadas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <select aria-label="Documentos" className="input" value={filtroDocs} onChange={(e) => setFiltroDocs(e.target.value)}>
              <option value="">Todos los documentos</option>
              <option value="faltan">Con documentos pendientes ({deTemporada.filter((i) => faltan(i) > 0).length})</option>
              <option value="revisar">Con documentos por revisar ({deTemporada.filter((i) => porRevisar(i) > 0).length})</option>
            </select>
            <input aria-label="Buscar" className="input" placeholder="Buscar jugador o contacto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>

          <div role="group" aria-label="Estado" className="mb-4 flex flex-wrap gap-2">
            {(['', ...Object.keys(ESTADOS)] as (EstadoInscripcion | '')[]).map((k) => (
              <button
                key={k}
                aria-pressed={estado === k}
                onClick={() => setEstado(k)}
                className={`min-h-[2.5rem] rounded-full border px-3.5 text-sm font-medium transition ${
                  estado === k
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-300 hover:bg-zinc-500/10 dark:border-zinc-700'
                }`}
              >
                {k ? ESTADOS[k].label : 'Todas'} <span className="opacity-70">{k ? deTemporada.filter((i) => i.estado === k).length : deTemporada.length}</span>
              </button>
            ))}
          </div>

          {visibles.length === 0 ? (
            <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">No hay solicitudes.</div>
          ) : (
            <ul className="card divide-y divide-zinc-200 overflow-hidden dark:divide-zinc-800">
              {visibles.map((i) => (
                <li key={i.id}>
                  <button className="flex w-full items-center gap-4 px-4 py-4 text-left transition hover:bg-zinc-500/10 sm:px-5" onClick={() => setAbierta(i)}>
                    <span aria-hidden="true" className="hidden h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-200 text-sm font-bold sm:grid dark:bg-zinc-800">
                      {i.nombre[0]}{i.apellidos[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{i.nombre} {i.apellidos}</span>
                      <span className="text-sm text-zinc-600 dark:text-zinc-400">
                        {categoriaOrientativa(i.fecha_nacimiento, temporada.nombre)} · {fechaEs(i.created_at)}
                        {i.equipo_id && ` · ${nombreEquipo(i.equipo_id)}`}
                        {i.jugador_id && ' · En plantilla'}
                      </span>
                      {requeridosDe(i, requeridos).length > 0 && i.estado !== 'rechazada' && (
                        <span className="block text-sm">
                          {faltan(i) > 0 && <span className="text-amber-800 dark:text-amber-300">Faltan documentos: {faltan(i)}. </span>}
                          {porRevisar(i) > 0 && <span className="text-sky-700 dark:text-sky-300">Por revisar: {porRevisar(i)}. </span>}
                          {faltan(i) + porRevisar(i) === 0 && <span className="text-green-700 dark:text-green-300">Documentación completa</span>}
                        </span>
                      )}
                    </span>
                    <span className={`badge ${ESTADOS[i.estado].clase}`}>{ESTADOS[i.estado].label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {faltanPorRenovar.length > 0 && (
            <details className="card mt-5 p-4">
              <summary className="cursor-pointer font-semibold">
                Jugadores de la plantilla sin solicitud en {temporada.nombre} ({faltanPorRenovar.length})
              </summary>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                Se comparan por nombre. Si alguien se ha inscrito con el nombre escrito de otra forma, seguirá saliendo aquí.
              </p>
              <ul className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2">
                {[...faltanPorRenovar]
                  .sort((a, b) => nombreEquipo(a.equipo_id).localeCompare(nombreEquipo(b.equipo_id), 'es') || a.nombre_completo.localeCompare(b.nombre_completo, 'es'))
                  .map((j) => (
                    <li key={j.id} className="flex justify-between gap-2 border-b border-zinc-200 py-1.5 dark:border-zinc-800">
                      <span>{j.nombre_completo}</span>
                      <span className="text-zinc-600 dark:text-zinc-400">{nombreEquipo(j.equipo_id) || 'Sin equipo'}</span>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </>
      )}

      {abierta && temporada && (
        <RevisionModal
          key={abierta.id}
          inscripcion={abierta}
          temporada={temporada}
          equipos={equipos}
          parecidos={jugadoresParecidos(abierta, jugadores)}
          renueva={jugadorQueRenueva(abierta, lista, jugadores)}
          requeridos={requeridos.filter((r) => r.temporada_id === abierta.temporada_id)}
          documentos={documentos}
          onDocs={load}
          repetidas={solicitudesRepetidas(abierta, lista).length}
          onClose={() => setAbierta(null)}
          onDone={async () => {
            setAbierta(null)
            await load()
          }}
        />
      )}
      {editTemporada !== undefined && (
        <TemporadaModal
          temporada={editTemporada}
          onClose={() => {
            setEditTemporada(undefined)
            load()
          }}
          onDone={async (id) => {
            setEditTemporada(undefined)
            setTemporadaId(id)
            await load()
          }}
        />
      )}
    </div>
  )
}

function Dato({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t}</dt>
      <dd className="break-words">{children || '—'}</dd>
    </div>
  )
}

function RevisionModal({ inscripcion: i, temporada, equipos, parecidos: porNombre, renueva, requeridos, documentos, onDocs, repetidas, onClose, onDone }: {
  inscripcion: Inscripcion
  temporada: Temporada
  equipos: Equipo[]
  parecidos: Jugador[]
  renueva: Jugador | null
  requeridos: DocumentoRequerido[]
  documentos: InscripcionDocumento[]
  onDocs: () => Promise<void>
  repetidas: number
  onClose: () => void
  onDone: () => void
}) {
  const [estado, setEstado] = useState<EstadoInscripcion>(i.estado)
  const [mensaje, setMensaje] = useState(i.mensaje_club)
  const [equipo, setEquipo] = useState(i.equipo_id ?? '')
  const parecidos = renueva && !porNombre.some((j) => j.id === renueva.id) ? [renueva, ...porNombre] : porNombre
  // Si hay coincidencias se obliga a elegir, para no duplicar jugadores. Si renueva, ya se sabe quién es.
  const [jugador, setJugador] = useState(renueva?.id ?? (parecidos.length ? '' : 'nuevo'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nombreEquipo = (id: string | null) => equipos.find((e) => e.id === id)?.nombre ?? 'Sin equipo'
  const sinCambios = estado === i.estado && mensaje === i.mensaje_club && equipo === (i.equipo_id ?? '')

  async function ejecutar(accion: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true)
    setError(null)
    const { error: err } = await accion
    setBusy(false)
    if (err) return setError(err.message)
    onDone()
  }

  const guardar = () =>
    ejecutar(supabase.rpc('resolver_inscripcion', {
      p_id: i.id, p_version: i.updated_at, p_estado: estado, p_mensaje: mensaje, p_equipo: equipo || null,
    }))

  const alta = () => {
    if (!confirm(`${i.nombre} ${i.apellidos} pasará ahora a ${nombreEquipo(i.equipo_id)}. ¿Continuar?`)) return
    ejecutar(supabase.rpc('alta_inscripcion', { p_id: i.id, p_jugador: jugador === 'nuevo' ? null : jugador }))
  }

  const borrar = () => {
    if (!confirm('¿Eliminar esta solicitud, sus datos personales y sus documentos? No se puede deshacer.')) return
    ejecutar(
      (async () => {
        // Se comprueba antes de borrar los archivos: con pagos anotados la base de datos no deja eliminarla.
        const { data, error: err } = await supabase.from('recibos').select('id').eq('inscripcion_id', i.id).eq('estado', 'pagado')
        if (err) return { error: err }
        if (data.length) return { error: { message: 'Tiene pagos anotados y no se puede eliminar. Míralos en Cuotas.' } }
        try {
          await borrarArchivosDe(i.id)
        } catch (e) {
          return { error: e as Error }
        }
        return supabase.from('inscripciones').delete().eq('id', i.id)
      })(),
    )
  }

  return (
    <Modal
      open
      title={`${i.nombre} ${i.apellidos}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary mr-auto" onClick={borrar} disabled={busy}>Eliminar</button>
          <button className="btn-secondary" onClick={onClose}>Cerrar</button>
          {!i.jugador_id && <button className="btn-primary" onClick={guardar} disabled={busy || sinCambios}>Guardar</button>}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {repetidas > 0 && <p className="alert-error">Hay otra solicitud de esta temporada para el mismo jugador.</p>}
        <dl className="grid grid-cols-2 gap-3">
          <Dato t="Nacimiento">{fechaEs(i.fecha_nacimiento)}</Dato>
          <Dato t="Categoría orientativa">{categoriaOrientativa(i.fecha_nacimiento, temporada.nombre)}</Dato>
          <Dato t="DNI o NIE">{i.documento}</Dato>
          <Dato t="Autoriza nombre e imagen">{i.autoriza_imagen ? 'Sí' : 'No'}</Dato>
          <div className="col-span-2"><Dato t="Dirección">{i.direccion}, {i.codigo_postal} {i.localidad}</Dato></div>
          {i.contactos.map((c, k) => (
            <div key={k} className="col-span-2">
              <Dato t={`Contacto ${k + 1} · ${c.relacion}`}>
                {c.nombre}{c.documento && ` · ${c.documento}`}<br />
                <a className="underline" href={`tel:${c.telefono.replace(/ /g, '')}`}>{c.telefono}</a> · <a className="underline" href={`mailto:${c.email}`}>{c.email}</a>
              </Dato>
            </div>
          ))}
          {i.comentarios && <div className="col-span-2"><Dato t="Comentarios"><span className="whitespace-pre-line">{i.comentarios}</span></Dato></div>}
        </dl>

        <DocumentosRevision inscripcion={i} requeridos={requeridos} documentos={documentos} onChange={onDocs} />

        {i.jugador_id ? (
          <p className="alert-ok">Ya está en la plantilla. Los cambios de equipo se hacen desde Jugadores.</p>
        ) : (
          <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <label className="block">
              <span className="label">Decisión</span>
              <select className="input" value={estado} onChange={(e) => setEstado(e.target.value as EstadoInscripcion)}>
                {(Object.keys(ESTADOS) as EstadoInscripcion[]).map((k) => <option key={k} value={k}>{ESTADOS[k].label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Equipo asignado</span>
              <select className="input" value={equipo} onChange={(e) => setEquipo(e.target.value)}>
                <option value="">Sin asignar</option>
                {equipos.filter((e) => e.activo || e.id === i.equipo_id).map((e) => <option key={e.id} value={e.id}>{e.nombre} · {e.temporada}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Mensaje para la familia</span>
              <textarea className="input" rows={3} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
            </label>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Al cambiar la decisión se avisa a la familia por correo. El mensaje lo leerá dentro del portal.</p>
          </div>
        )}

        {i.estado === 'aceptada' && !i.jugador_id && (
          <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <p className="font-semibold">Pasar a la plantilla</p>
            <p className="text-zinc-600 dark:text-zinc-300">
              Cambia al jugador de equipo desde este momento. Si aún está terminando la temporada anterior, espera a que acabe.
            </p>
            {parecidos.length > 0 && (
              <label className="block">
                <span className="label">{renueva ? 'Renueva: ya estaba en el club' : 'Hay jugadores con el mismo nombre'}</span>
                <select className="input" value={jugador} onChange={(e) => setJugador(e.target.value)}>
                  <option value="">Elige…</option>
                  {parecidos.map((j) => <option key={j.id} value={j.id}>Es {j.nombre_completo} ({nombreEquipo(j.equipo_id)}, {j.temporada})</option>)}
                  <option value="nuevo">Es otra persona: crear jugador nuevo</option>
                </select>
              </label>
            )}
            <button className="btn-primary" onClick={alta} disabled={busy || !i.equipo_id || !jugador || !sinCambios}>Pasar a la plantilla</button>
            {!i.equipo_id && <p className="text-xs">Asigna primero un equipo y guarda.</p>}
          </div>
        )}
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}

function TemporadaModal({ temporada, onClose, onDone }: {
  temporada: Temporada | null
  onClose: () => void
  onDone: (id: string) => void
}) {
  const [f, setF] = useState({
    nombre: temporada?.nombre ?? '',
    abierta: temporada?.abierta ?? false,
    texto_privacidad: temporada?.texto_privacidad ?? BORRADOR_PRIVACIDAD,
    texto_imagen: temporada?.texto_imagen ?? BORRADOR_IMAGEN,
    traducciones: temporada?.traducciones ?? {},
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    setBusy(true)
    setError(null)
    const q = temporada
      ? supabase.from('temporadas').update(f).eq('id', temporada.id)
      : supabase.from('temporadas').insert(f)
    const { data, error: err } = await q.select('*').single()
    setBusy(false)
    if (err) {
      const m = err.message
      return setError(
        /temporadas_traducciones_listas/.test(m) ? 'Para abrirla, sustituye también los [huecos] de las traducciones.'
          : /temporadas_textos_listos/.test(m) ? 'Para abrirla, completa los textos legales y sustituye todos los [huecos].'
          : /temporadas_una_abierta/.test(m) ? 'Ya hay otra temporada abierta. Ciérrala primero.'
            : /nombre_check/.test(m) ? 'Escribe la temporada así: 2026/2027.'
              : /nombre_key/.test(m) ? 'Esa temporada ya existe.' : m,
      )
    }
    onDone(data.id)
  }

  async function eliminar() {
    if (!temporada || !confirm(`¿Eliminar la temporada ${temporada.nombre} y su configuración? No se puede deshacer.`)) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.from('temporadas').delete().eq('id', temporada.id)
    setBusy(false)
    if (err) return setError(/foreign key/.test(err.message) ? 'Tiene solicitudes. Elimínalas antes o deja la temporada cerrada.' : err.message)
    onDone('')
  }

  return (
    <Modal
      open
      title={temporada ? `Temporada ${temporada.nombre}` : 'Nueva temporada'}
      onClose={onClose}
      footer={
        <>
          {temporada && <button className="btn-secondary mr-auto" onClick={eliminar} disabled={busy}>Eliminar</button>}
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={guardar} disabled={busy}>Guardar</button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <label className="block">
          <span className="label">Temporada</span>
          <input className="input" placeholder="2026/2027" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        </label>
        <p className="alert-info">Los textos son un borrador. Complétalos y haz que los valide el asesor del club antes de abrir.</p>
        <label className="block">
          <span className="label">Información de protección de datos</span>
          <textarea className="input" rows={9} value={f.texto_privacidad} onChange={(e) => setF({ ...f, texto_privacidad: e.target.value })} />
        </label>
        <label className="block">
          <span className="label">Autorización de imagen</span>
          <textarea className="input" rows={5} value={f.texto_imagen} onChange={(e) => setF({ ...f, texto_imagen: e.target.value })} />
        </label>
        <details className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <summary className="cursor-pointer font-medium">Traducciones de los textos legales (opcional)</summary>
          <p className="mt-2">Si dejas una vacía, la familia ve ese texto en castellano. Haz que las valide también el asesor.</p>
          {(['va', 'fr', 'en'] as const).map((k) => (
            <fieldset key={k} className="mt-4 space-y-3">
              <legend className="font-semibold">{IDIOMAS[k]}</legend>
              {([['privacidad', 'Protección de datos'], ['imagen', 'Autorización de imagen']] as const).map(([campo, nombre]) => (
                <label key={campo} className="block">
                  <span className="label">{nombre}</span>
                  <textarea
                    className="input"
                    rows={4}
                    aria-label={`${nombre} (${IDIOMAS[k]})`}
                    value={f.traducciones[k]?.[campo] ?? ''}
                    onChange={(e) => setF({ ...f, traducciones: { ...f.traducciones, [k]: { ...f.traducciones[k], [campo]: e.target.value } } })}
                  />
                </label>
              ))}
            </fieldset>
          ))}
        </details>
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={f.abierta} onChange={(e) => setF({ ...f, abierta: e.target.checked })} />
          Inscripciones abiertas
        </label>
        {temporada ? <RequisitosEditor temporadaId={temporada.id} /> : <p>Guarda la temporada para elegir qué documentos pide.</p>}
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}
