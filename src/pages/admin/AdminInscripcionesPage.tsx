import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  BORRADOR_IMAGEN, BORRADOR_PRIVACIDAD, ESTADOS, categoriaOrientativa, fechaEs, inscripcionesCsv,
  jugadoresParecidos, normaliza, solicitudesRepetidas,
} from '../../lib/inscripciones'
import { downloadBlob } from '../../lib/pdf'
import type { Equipo, EstadoInscripcion, Inscripcion, Jugador, Temporada } from '../../types/db'
import Modal from '../../components/Modal'
import Spinner from '../../components/Spinner'

export default function AdminInscripcionesPage() {
  const [temporadas, setTemporadas] = useState<Temporada[]>([])
  const [lista, setLista] = useState<Inscripcion[]>([])
  const [equipos, setEquipos] = useState<Equipo[]>([])
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [temporadaId, setTemporadaId] = useState('')
  const [estado, setEstado] = useState<EstadoInscripcion | ''>('')
  const [busca, setBusca] = useState('')
  const [abierta, setAbierta] = useState<Inscripcion | null>(null)
  const [editTemporada, setEditTemporada] = useState<Temporada | null | undefined>(undefined)

  const load = useCallback(async () => {
    const [t, i, e, j] = await Promise.all([
      supabase.from('temporadas').select('*').order('nombre', { ascending: false }),
      supabase.from('inscripciones').select('*').order('created_at', { ascending: false }),
      supabase.from('equipos').select('*').order('nombre'),
      supabase.from('jugadores').select('*').order('nombre_completo'),
    ])
    const err = t.error ?? i.error ?? e.error ?? j.error
    setError(err ? `No se han podido cargar las inscripciones: ${err.message}` : null)
    const ts = (t.data ?? []) as Temporada[]
    setTemporadas(ts)
    setLista((i.data ?? []) as Inscripcion[])
    setEquipos(e.data ?? [])
    setJugadores(j.data ?? [])
    setTemporadaId((id) => id || (ts.find((x) => x.abierta) ?? ts[0])?.id || '')
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const temporada = temporadas.find((t) => t.id === temporadaId)
  const deTemporada = useMemo(() => lista.filter((i) => i.temporada_id === temporadaId), [lista, temporadaId])
  const visibles = deTemporada.filter(
    (i) =>
      (!estado || i.estado === estado) &&
      normaliza(`${i.nombre} ${i.apellidos} ${i.contactos.map((c) => c.nombre).join(' ')}`).includes(normaliza(busca)),
  )
  const nombreEquipo = (id: string | null) => equipos.find((e) => e.id === id)?.nombre ?? ''

  if (loading) return <Spinner label="Cargando inscripciones…" />

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Inscripciones</h1>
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
                Exportar para Excel ({visibles.length})
              </button>
              <button className="btn-secondary" onClick={() => setEditTemporada(temporada)}>Editar temporada</button>
            </>
          )}
          <button className="btn-primary" onClick={() => setEditTemporada(null)}>+ Temporada</button>
        </div>
      </div>

      {error && <p role="alert" className="alert-error mb-4">{error}</p>}

      {!temporada ? (
        <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">Crea una temporada para empezar a recibir solicitudes.</div>
      ) : (
        <>
          <p className={`mb-4 ${temporada.abierta ? 'alert-ok' : 'alert-info'}`}>
            {temporada.abierta
              ? `La temporada ${temporada.nombre} está abierta. Enlace para las familias: ${window.location.origin}/inscripciones/familias`
              : `La temporada ${temporada.nombre} está cerrada: no se admiten solicitudes nuevas.`}
          </p>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <select aria-label="Temporada" className="input" value={temporadaId} onChange={(e) => setTemporadaId(e.target.value)}>
              {temporadas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <select aria-label="Estado" className="input" value={estado} onChange={(e) => setEstado(e.target.value as EstadoInscripcion | '')}>
              <option value="">Todos los estados ({deTemporada.length})</option>
              {(Object.keys(ESTADOS) as EstadoInscripcion[]).map((k) => (
                <option key={k} value={k}>{ESTADOS[k].label} ({deTemporada.filter((i) => i.estado === k).length})</option>
              ))}
            </select>
            <input aria-label="Buscar" className="input" placeholder="Buscar jugador o contacto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>

          {visibles.length === 0 ? (
            <div className="card p-6 text-center text-zinc-600 dark:text-zinc-300">No hay solicitudes.</div>
          ) : (
            <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
              {visibles.map((i) => (
                <li key={i.id}>
                  <button className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-zinc-500/10" onClick={() => setAbierta(i)}>
                    <span>
                      <span className="block font-medium">{i.nombre} {i.apellidos}</span>
                      <span className="text-xs text-zinc-600 dark:text-zinc-400">
                        {categoriaOrientativa(i.fecha_nacimiento, temporada.nombre)} · {fechaEs(i.created_at)}
                        {i.equipo_id && ` · ${nombreEquipo(i.equipo_id)}`}
                        {i.jugador_id && ' · En plantilla'}
                      </span>
                    </span>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ESTADOS[i.estado].clase}`}>{ESTADOS[i.estado].label}</span>
                  </button>
                </li>
              ))}
            </ul>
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
          onClose={() => setEditTemporada(undefined)}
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

function RevisionModal({ inscripcion: i, temporada, equipos, parecidos, repetidas, onClose, onDone }: {
  inscripcion: Inscripcion
  temporada: Temporada
  equipos: Equipo[]
  parecidos: Jugador[]
  repetidas: number
  onClose: () => void
  onDone: () => void
}) {
  const [estado, setEstado] = useState<EstadoInscripcion>(i.estado)
  const [mensaje, setMensaje] = useState(i.mensaje_club)
  const [equipo, setEquipo] = useState(i.equipo_id ?? '')
  // Si hay coincidencias se obliga a elegir, para no duplicar jugadores.
  const [jugador, setJugador] = useState(parecidos.length ? '' : 'nuevo')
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
    if (!confirm('¿Eliminar esta solicitud y sus datos personales? No se puede deshacer.')) return
    ejecutar(supabase.from('inscripciones').delete().eq('id', i.id))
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
            <p className="text-xs text-zinc-600 dark:text-zinc-400">La familia lo verá al entrar en el portal. Todavía no se envían avisos por correo.</p>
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
                <span className="label">Hay jugadores con el mismo nombre</span>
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
        /temporadas_textos_listos/.test(m) ? 'Para abrirla, completa los textos legales y sustituye todos los [huecos].'
          : /temporadas_una_abierta/.test(m) ? 'Ya hay otra temporada abierta. Ciérrala primero.'
            : /nombre_check/.test(m) ? 'Escribe la temporada así: 2026/2027.'
              : /nombre_key/.test(m) ? 'Esa temporada ya existe.' : m,
      )
    }
    onDone(data.id)
  }

  return (
    <Modal
      open
      title={temporada ? `Temporada ${temporada.nombre}` : 'Nueva temporada'}
      onClose={onClose}
      footer={
        <>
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
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={f.abierta} onChange={(e) => setF({ ...f, abierta: e.target.checked })} />
          Inscripciones abiertas
        </label>
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}
