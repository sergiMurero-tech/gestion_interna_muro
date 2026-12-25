import { confirmar } from '../../components/Dialogos'
import { BellRing, Download, Settings2 } from 'lucide-react'
import { Encabezado, Fila, Filtros } from '../../components/admin/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  CATEGORIAS, CUOTAS_HABITUALES, RESERVA_HABITUAL, nombreTarjeta, ESTADOS_COBRO, METODOS, estadoCobro, euros, hoyIso, plazosHabituales, recibosCsv, referencia, suma, type EstadoCobro,
} from '../../lib/cuotas'
import { fechaEs, normaliza } from '../../lib/inscripciones'
import { downloadBlob } from '../../lib/pdf'
import { COLUMNAS_PAGO, COLUMNAS_TARJETA, type Equipo, type Inscripcion, type Pago, type PagoTarjeta, type Recibo, type Temporada, type TemporadaPagos } from '../../types/db'
import Modal from '../../components/Modal'
import Spinner from '../../components/Spinner'

/** Supabase devuelve como mucho 1000 filas por consulta: se piden por tandas para que los totales sean exactos. */
async function todas<T>(tabla: string, temporadaId: string, columnas = '*', orden = 'id'): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const { data, error } = await supabase.from(tabla).select(columnas).eq('temporada_id', temporadaId)
      .order(orden).range(filas.length, filas.length + 999)
    if (error) throw new Error(error.message)
    filas.push(...(data as T[]))
    if (data.length < 1000) return filas
  }
}

export default function AdminCuotasPage() {
  const [temporadas, setTemporadas] = useState<Temporada[]>([])
  const [equipos, setEquipos] = useState<Equipo[]>([])
  const [temporadaId, setTemporadaId] = useState('')
  const [solicitudes, setSolicitudes] = useState<Inscripcion[]>([])
  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [pagos, setPagos] = useState<Pago[]>([])
  const [tarjetas, setTarjetas] = useState<PagoTarjeta[]>([])
  const [config, setConfig] = useState<TemporadaPagos | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [estado, setEstado] = useState<EstadoCobro | ''>('')
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState<'config' | 'suelto' | 'especial' | Recibo | null>(null)

  useEffect(() => {
    ;(async () => {
      const [t, e] = await Promise.all([
        supabase.from('temporadas').select('*').order('nombre', { ascending: false }),
        supabase.from('equipos').select('*').order('nombre'),
      ])
      if (t.error || e.error) setError('No se han podido cargar las temporadas. Recarga la página.')
      const ts = (t.data ?? []) as Temporada[]
      setTemporadas(ts)
      setEquipos(e.data ?? [])
      setTemporadaId((ts.find((x) => x.abierta) ?? ts[0])?.id ?? '')
      if (!ts.length) setLoading(false)
    })()
  }, [])

  const load = useCallback(async () => {
    if (!temporadaId) return
    try {
      const [s, r, p, t, c] = await Promise.all([
        todas<Inscripcion>('inscripciones', temporadaId),
        todas<Recibo>('recibos', temporadaId),
        todas<Pago>('pagos', temporadaId, COLUMNAS_PAGO),
        todas<PagoTarjeta>('pago_tarjetas', temporadaId, COLUMNAS_TARJETA, 'inscripcion_id'),
        supabase.from('temporada_pagos').select('*').eq('temporada_id', temporadaId).maybeSingle(),
      ])
      if (c.error) throw new Error(c.error.message)
      setSolicitudes(s)
      setRecibos(r.sort((a, b) => a.vence.localeCompare(b.vence)))
      setPagos(p)
      setTarjetas(t)
      setConfig(c.data as TemporadaPagos | null)
    } catch (e) {
      setError(`No se han podido cargar las cuotas: ${e instanceof Error ? e.message : e}`)
    }
    setLoading(false)
  }, [temporadaId])

  useEffect(() => {
    load()
  }, [load])

  const porId = useMemo(() => new Map(solicitudes.map((i) => [i.id, i])), [solicitudes])
  const nombreEquipo = (id: string | null) => equipos.find((e) => e.id === id)?.nombre ?? ''
  // Las habituales más las que tengan los equipos (p. ej. «Femenino»), sin repetir por acentos o mayúsculas.
  const categorias = [...CATEGORIAS, ...equipos.map((e) => e.categoria.trim())]
    .filter((c, k, xs) => c && xs.findIndex((x) => normaliza(x) === normaliza(c)) === k)
  const temporada = temporadas.find((t) => t.id === temporadaId)
  const conRecibo = new Set(recibos.filter((r) => r.estado !== 'anulado' && r.tipo !== 'reserva').map((r) => r.inscripcion_id))
  const aceptadas = solicitudes.filter((i) => i.estado === 'aceptada')
  const sinRecibo = aceptadas.filter((i) => !conRecibo.has(i.id) && i.cuota_especial !== 0)
  const especiales = solicitudes.filter((i) => i.cuota_especial !== null && i.estado !== 'rechazada')
  const de = (e: EstadoCobro) => recibos.filter((r) => estadoCobro(r) === e)
  const tarjetaDe = new Map(tarjetas.filter((t) => t.activa).map((t) => [t.inscripcion_id, t]))
  const pagoDe = new Map(pagos.filter((p) => p.estado === 'pagado' || p.estado === 'cobrando' || p.estado === 'revisar').map((p) => [p.recibo_id, p]))
  // Cobros con tarjeta que necesitan que alguien del club haga algo.
  const porResolver = pagos.flatMap((p) => {
    const i = porId.get(p.inscripcion_id)
    const que =
      p.estado === 'revisar' ? 'No sabemos si este cobro se hizo. Búscalo en Stripe. Si se cobró, márcalo como pagado; si no, pulsa «No se cobró».'
      : p.estado === 'sobrante' ? 'Se ha cobrado de más: el recibo ya no estaba pendiente. Devuélvelo desde Stripe.'
      : p.estado === 'pagado' && p.reclamado ? 'La familia ha reclamado este cargo a su banco. Respóndelo en Stripe.'
      : p.estado === 'pagado' && p.recibo_id && i?.estado === 'rechazada' ? 'La solicitud está rechazada y este pago sigue cobrado. Si toca devolverlo, hazlo desde Stripe.'
      : null
    return que ? [{ p, i, que }] : []
  })
  const visibles = recibos.filter((r) => {
    const i = porId.get(r.inscripcion_id)
    const texto = `${i?.nombre} ${i?.apellidos} ${i?.contactos.map((c) => c.nombre).join(' ')} ${referencia(r)}`
    return (estado ? estadoCobro(r) === estado : r.estado !== 'anulado') && normaliza(texto).includes(normaliza(busca))
  })

  async function rpc(nombre: string, args: object, mensaje: (d: unknown) => string | null) {
    setBusy(true)
    setError(null)
    setInfo(null)
    const { data, error: err } = await supabase.rpc(nombre, args)
    if (err) setError(err.message)
    else setInfo(mensaje(data))
    await load()
    setBusy(false)
  }

  const generar = async () => {
    if (!(await confirmar('¿Generar los recibos?', { detalle: `Solicitudes aceptadas sin recibos: ${sinRecibo.length}. Se avisará a las familias por correo en unos minutos.`, boton: 'Generar y avisar' }))) return
    rpc('generar_recibos', { p_temporada: temporadaId }, (d) => {
      const { generadas, sin_cuota } = d as { generadas: number; sin_cuota: number }
      return `Solicitudes con recibos nuevos: ${generadas}.${sin_cuota ? ` Sin cuota para su categoría: ${sin_cuota}. Si les toca pagar, añádela en Configurar.` : ''}`
    })
  }
  const recordar = async () => {
    if (!(await confirmar('¿Recordar los pagos?', { detalle: 'Se enviará un correo a las familias con pagos fuera de plazo. Sale en unos minutos.', boton: 'Enviar correos' }))) return
    rpc('recordar_cuotas', { p_temporada: temporadaId }, (d) =>
      d ? `Recordatorios preparados: ${d}. Saldrán en unos minutos.` : 'No hay nadie a quien avisar, o ya se les avisó en los últimos 7 días.')
  }
  const cambiar = async (r: Recibo, nuevo: 'pendiente' | 'anulado', pregunta: string, detalle: string) => {
    if (await confirmar(pregunta, { detalle, boton: nuevo === 'anulado' ? 'Anular recibo' : 'Quitar el pago', peligro: nuevo === 'anulado' }))
      rpc('cambiar_recibo', { p_id: r.id, p_version: r.updated_at, p_estado: nuevo, p_metodo: null, p_fecha: null }, () => null)
  }

  const noSeCobro = async (recibo: string) => {
    if (await confirmar('¿Seguro que no se cobró?', { detalle: 'Compruébalo antes en Stripe. El recibo podrá volver a cobrarse en la tarjeta.', boton: 'No se cobró' }))
      rpc('descartar_cobro', { p_recibo: recibo }, () => null)
  }

  if (loading) return <Spinner label="Cargando cuotas…" />

  return (
    <div>
      <Encabezado titulo="Cuotas">
        {temporada && (
          <>
            <button
              className="btn-secondary"
              disabled={visibles.length === 0}
              onClick={() => downloadBlob(
                new Blob([recibosCsv(visibles, (id) => porId.get(id), nombreEquipo)], { type: 'text/csv;charset=utf-8' }),
                `cuotas_${temporada.nombre.replace('/', '-')}.csv`,
              )}
            >
              <Download size={17} aria-hidden="true" /> Exportar para Excel ({visibles.length})
            </button>
            {de('vencido').length > 0 && <button className="btn-secondary" disabled={busy} onClick={recordar}><BellRing size={17} aria-hidden="true" /> Recordar pagos</button>}
            <button className="btn-secondary" disabled={aceptadas.length === 0} onClick={() => setModal('suelto')}>+ Recibo suelto</button>
            <button className="btn-secondary" disabled={solicitudes.length === 0} onClick={() => setModal('especial')}>
              Becas y reducciones{especiales.length > 0 && ` (${especiales.length})`}
            </button>
            <button className="btn-secondary" onClick={() => setModal('config')}><Settings2 size={17} aria-hidden="true" /> Configurar</button>
          </>
        )}
      </Encabezado>

      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {info && <p role="status" className="alert-ok mb-4">{info}</p>}

      {!temporada ? (
        <p className="vacio">Crea antes una temporada en Inscripciones.</p>
      ) : (
        <>
          <dl className="card mb-4 grid divide-y divide-zinc-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-zinc-800">
            {([['Cobrado', de('pagado')], ['Pendiente', de('pendiente')], ['Fuera de plazo', de('vencido')]] as const).map(([t, rs]) => (
              <div key={t} className="flex items-baseline justify-between gap-3 px-5 py-4 sm:block sm:py-5">
                <dt className="text-zinc-600 dark:text-zinc-300">{t}</dt>
                <dd className={`text-2xl font-extrabold [font-stretch:114%] sm:mt-1 sm:text-3xl ${t === 'Fuera de plazo' && rs.length > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{euros(suma(rs))}</dd>
              </div>
            ))}
          </dl>

          {pagos.some((p) => p.prueba && p.estado === 'pagado') && (
            <p className="alert-info mb-4">Stripe está en modo de prueba, o lo ha estado: hay pagos con tarjeta que no son dinero real. Llevan la palabra «prueba».</p>
          )}
          {porResolver.length > 0 && (
            <section className="alert-error mb-4">
              <h2 className="font-bold">Cobros con tarjeta por resolver: {porResolver.length}</h2>
              <ul className="mt-2 space-y-2">
                {porResolver.map(({ p, i, que }) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 basis-64"><strong>{i?.nombre} {i?.apellidos} · {euros(p.importe)}{p.prueba && ' (prueba)'}.</strong> {que}</span>
                    {p.estado === 'revisar' && p.recibo_id && (
                      <button className="btn-secondary" disabled={busy} onClick={() => noSeCobro(p.recibo_id!)}>No se cobró</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!config ? (
            <p className="alert-info mb-4">Pulsa «Configurar» para indicar las cuotas, los plazos y cómo se paga.</p>
          ) : sinRecibo.length > 0 && (
            <div className="alert-info mb-4 flex flex-wrap items-center justify-between gap-2">
              <span>Solicitudes aceptadas sin recibos: {sinRecibo.length}. Asigna antes el equipo: la cuota depende de su categoría. Marca también antes las becas y reducciones.</span>
              <button className="btn-primary" disabled={busy} onClick={generar}>Generar recibos</button>
            </div>
          )}

          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_2fr]">
            <select aria-label="Temporada" className="input" value={temporadaId} onChange={(e) => { setInfo(null); setTemporadaId(e.target.value) }}>
              {temporadas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <input aria-label="Buscar" className="input" placeholder="Buscar jugador, contacto o referencia" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>

          <Filtros
            nombre="Estado"
            valor={estado}
            onChange={setEstado}
            opciones={[
              { valor: '', texto: 'Todos', cuantos: recibos.filter((r) => r.estado !== 'anulado').length },
              ...(Object.keys(ESTADOS_COBRO) as EstadoCobro[]).map((k) => ({ valor: k, texto: ESTADOS_COBRO[k].label, cuantos: de(k).length })),
            ]}
          />

          {visibles.length === 0 ? (
            <p className="vacio">No hay recibos.</p>
          ) : (
            <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
              {visibles.map((r) => {
                const i = porId.get(r.inscripcion_id)
                const e = ESTADOS_COBRO[estadoCobro(r)]
                const pago = pagoDe.get(r.id)
                const tarjeta = r.estado === 'pendiente' && r.tipo === 'cuota' && config?.tarjeta_activa ? tarjetaDe.get(r.inscripcion_id) : undefined
                return (
                  <Fila
                    key={r.id}
                    titulo={<>{i?.nombre} {i?.apellidos} · {euros(r.importe)}</>}
                    etiquetas={<>
                      <span className={`badge ${e.clase}`}>{e.label}</span>
                      {pago?.estado === 'cobrando' && <span className="etiqueta-oro">Cobrándose</span>}
                      {r.estado === 'pendiente' && r.cobro_error && <span className={`badge ${ESTADOS_COBRO.vencido.clase}`}>Cobro fallido</span>}
                      {pago?.prueba && <span className="etiqueta-gris">Prueba</span>}
                      {r.estado === 'pendiente' && r.tipo === 'cuota' && config?.tarjeta_activa && !tarjeta && <span className="etiqueta-gris">Sin autorizar</span>}
                    </>}
                    detalle={<>
                      {r.concepto} · {r.pagado_el ? `${METODOS[r.metodo ?? 'otro']}, ${fechaEs(r.pagado_el)}` : `hasta el ${fechaEs(r.vence)}`} · {referencia(r)}
                      {i?.equipo_id && ` · ${nombreEquipo(i.equipo_id)}`}
                      {tarjeta && ` · Cobro automático en ${nombreTarjeta(tarjeta)}`}
                      {r.estado === 'pendiente' && r.cobro_error && <span className="block text-red-700 dark:text-red-300">{r.cobro_error}.</span>}
                      {pago && pago.devuelto > 0 && ` · Devueltos ${euros(pago.devuelto)}`}
                    </>}
                  >
                    {r.estado === 'pendiente' && (
                      <>
                        <button className="btn-secondary" disabled={busy} onClick={() => setModal(r)}>Marcar pagado</button>
                        <button className="btn text-zinc-600 max-sm:first:-ml-4 hover:bg-zinc-500/10 dark:text-zinc-400" disabled={busy} onClick={() => cambiar(r, 'anulado', '¿Anular este recibo?', 'La familia dejará de verlo. No se puede deshacer.')}>Anular</button>
                      </>
                    )}
                    {r.estado === 'pagado' && pago?.estado !== 'pagado' && (
                      <button className="btn text-zinc-600 max-sm:first:-ml-4 hover:bg-zinc-500/10 dark:text-zinc-400" disabled={busy} onClick={() => cambiar(r, 'pendiente', '¿Quitar el pago anotado?', 'El recibo volverá a estar pendiente.')}>Deshacer pago</button>
                    )}
                  </Fila>
                )
              })}
            </ul>
          )}
        </>
      )}

      {modal === 'config' && (
        <ConfigModal temporada={temporada?.nombre ?? ''} categorias={categorias} temporadaId={temporadaId} config={config} hayRecibos={conRecibo.size > 0} onClose={() => setModal(null)} onDone={() => { setModal(null); load() }} />
      )}
      {modal === 'especial' && (
        <EspecialModal solicitudes={solicitudes.filter((i) => i.estado !== 'rechazada')} onClose={() => setModal(null)} onChange={load} />
      )}
      {modal === 'suelto' && (
        <SueltoModal aceptadas={aceptadas} onClose={() => setModal(null)} onDone={() => { setModal(null); load() }} />
      )}
      {modal && typeof modal === 'object' && (
        <PagoModal recibo={modal} nombre={`${porId.get(modal.inscripcion_id)?.nombre} ${porId.get(modal.inscripcion_id)?.apellidos}`} onClose={() => setModal(null)} onDone={() => { setModal(null); load() }} />
      )}
    </div>
  )
}

interface ModalProps {
  onClose: () => void
  onDone: () => void
}

/** Estado común de los formularios: guardar, bloqueo y error. */
function useGuardar(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function guardar(accion: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true)
    setError(null)
    const { error: err } = await accion
    setBusy(false)
    if (err) return setError(err.message)
    onDone()
  }
  return { busy, error, setError, guardar }
}

function PagoModal({ recibo: r, nombre, onClose, onDone }: ModalProps & { recibo: Recibo; nombre: string }) {
  const [metodo, setMetodo] = useState('transferencia')
  const [fecha, setFecha] = useState(hoyIso())
  const { busy, error, guardar } = useGuardar(onDone)
  return (
    <Modal
      open
      title="Marcar pagado"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button
            className="btn-primary"
            disabled={busy || !fecha}
            onClick={() => guardar(supabase.rpc('cambiar_recibo', { p_id: r.id, p_version: r.updated_at, p_estado: 'pagado', p_metodo: metodo, p_fecha: fecha }))}
          >
            Guardar pago
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p>{nombre} · {r.concepto} · <strong>{euros(r.importe)}</strong></p>
        <label className="block">
          <span className="label">Forma de pago</span>
          <select className="input" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="label">Fecha del pago</span>
          <input type="date" className="input" max={hoyIso()} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </label>
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}

function EspecialModal({ solicitudes, onClose, onChange }: { solicitudes: Inscripcion[]; onClose: () => void; onChange: () => Promise<void> }) {
  const [f, setF] = useState({ id: '', tipo: 'beca', importe: '' })
  const { busy, error, guardar } = useGuardar(async () => {
    setF({ id: '', tipo: 'beca', importe: '' })
    await onChange()
  })
  const orden = [...solicitudes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const marcados = orden.filter((i) => i.cuota_especial !== null)
  const fijar = (id: string, importe: number | null) => guardar(supabase.rpc('fijar_cuota', { p_inscripcion: id, p_importe: importe }))

  return (
    <Modal open title="Becas y cuotas reducidas" onClose={onClose} footer={<button className="btn-secondary" onClick={onClose}>Cerrar</button>}>
      <div className="space-y-4 text-sm">
        <p className="text-zinc-600 dark:text-zinc-300">
          Solo lo ven los administradores y la propia familia. Si ya tenía recibos pendientes, se anulan y hay que generarlos de nuevo. El total del año incluye la reserva.
        </p>
        <label className="block">
          <span className="label">Jugador</span>
          <select className="input" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}>
            <option value="">Elige…</option>
            {orden.filter((i) => i.cuota_especial === null).map((i) => <option key={i.id} value={i.id}>{i.nombre} {i.apellidos}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block flex-1 basis-40">
            <span className="label">Tipo</span>
            <select className="input" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              <option value="beca">Becado: no paga</option>
              <option value="reducida">Cuota reducida</option>
            </select>
          </label>
          {f.tipo === 'reducida' && (
            <label className="block">
              <span className="label">Total del año (€)</span>
              <input type="number" min="0.01" step="0.01" className="input !w-32" value={f.importe} onChange={(e) => setF({ ...f, importe: e.target.value })} />
            </label>
          )}
          <button
            className="btn-primary"
            disabled={busy || !f.id || (f.tipo === 'reducida' && !(Number(f.importe) > 0))}
            onClick={() => fijar(f.id, f.tipo === 'beca' ? 0 : Number(f.importe))}
          >
            Añadir
          </button>
        </div>
        {error && <p role="alert" className="alert-error">{error}</p>}
        {marcados.length > 0 && (
          <ul className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {marcados.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2.5">
                <span><strong>{i.nombre} {i.apellidos}</strong> · {i.cuota_especial === 0 ? 'Becado' : `${euros(i.cuota_especial ?? 0)} al año`}</span>
                <button className="btn-secondary !px-2.5 !py-1.5 text-xs" disabled={busy} onClick={() => fijar(i.id, null)}>Cuota normal</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

function SueltoModal({ aceptadas, onClose, onDone }: ModalProps & { aceptadas: Inscripcion[] }) {
  const [f, setF] = useState({ id: '', concepto: '', importe: '', vence: '' })
  const { busy, error, guardar } = useGuardar(onDone)
  return (
    <Modal
      open
      title="Recibo suelto"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button
            className="btn-primary"
            disabled={busy || !f.id || !f.concepto.trim() || !(Number(f.importe) > 0) || !f.vence}
            onClick={() => guardar(supabase.rpc('crear_recibo', { p_inscripcion: f.id, p_concepto: f.concepto, p_importe: Number(f.importe), p_vence: f.vence }))}
          >
            Crear recibo
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <label className="block">
          <span className="label">Jugador</span>
          <select className="input" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}>
            <option value="">Elige…</option>
            {[...aceptadas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((i) => <option key={i.id} value={i.id}>{i.nombre} {i.apellidos}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="label">Concepto</span>
          <input className="input" maxLength={150} value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Importe (€)</span>
            <input type="number" min="0.01" step="0.01" className="input" value={f.importe} onChange={(e) => setF({ ...f, importe: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Fecha límite</span>
            <input type="date" className="input" value={f.vence} onChange={(e) => setF({ ...f, vence: e.target.value })} />
          </label>
        </div>
        <p className="text-zinc-600 dark:text-zinc-400">Se avisará a la familia por correo en unos minutos.</p>
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}

function ConfigModal({ temporada, categorias, temporadaId, config, hayRecibos, onClose, onDone }: ModalProps & {
  temporada: string
  categorias: string[]
  temporadaId: string
  config: TemporadaPagos | null
  hayRecibos: boolean
}) {
  // Se editan como texto para poder dejar un campo vacío mientras se escribe.
  const [cuotas, setCuotas] = useState(
    (config?.cuotas ?? CUOTAS_HABITUALES).map((c) => ({ categoria: c.categoria, importe: String(c.importe) })),
  )
  const [plazos, setPlazos] = useState(
    (config?.plazos ?? plazosHabituales(temporada)).map((p) => ({ ...p, porcentaje: String(p.porcentaje) })),
  )
  const [reserva, setReserva] = useState(String(config ? config.reserva : RESERVA_HABITUAL))
  const [tarjeta, setTarjeta] = useState(config?.tarjeta_activa ?? false)
  const [descuento, setDescuento] = useState(String(config?.descuento_hermano ?? 0))
  const [instrucciones, setInstrucciones] = useState(config?.instrucciones ?? '')
  const { busy, error, setError, guardar } = useGuardar(onDone)
  const total = plazos.reduce((t, p) => t + (Number(p.porcentaje) || 0), 0)

  function enviar() {
    if (cuotas.some((c) => !(Number(c.importe) > 0))) return setError('Escribe el importe de cada cuota.')
    if (!(reserva !== '' && Number(reserva) >= 0)) return setError('Escribe la reserva. Si no hay, pon 0.')
    if (cuotas.some((c) => Number(c.importe) <= Number(reserva))) return setError('Todas las cuotas tienen que ser mayores que la reserva.')
    if (new Set(cuotas.map((c) => c.categoria)).size < cuotas.length) return setError('Hay dos cuotas para la misma categoría.')
    if (plazos.some((p) => !p.nombre.trim() || !p.vence || !(Number(p.porcentaje) > 0))) return setError('Cada plazo necesita nombre, porcentaje y fecha límite.')
    if (Math.abs(total - 100) > 0.001) return setError(`Los porcentajes de los plazos suman ${total}. Tienen que sumar 100.`)
    if (!(Number(descuento) >= 0 && Number(descuento) <= 90)) return setError('El descuento por hermano debe estar entre 0 y 90.')
    guardar(supabase.from('temporada_pagos').upsert({
      temporada_id: temporadaId,
      cuotas: cuotas.map((c) => ({ categoria: c.categoria, importe: Number(c.importe) })),
      plazos: plazos.map((p) => ({ nombre: p.nombre.trim(), porcentaje: Number(p.porcentaje), vence: p.vence })),
      descuento_hermano: Number(descuento),
      reserva: Number(reserva),
      tarjeta_activa: tarjeta,
      instrucciones: instrucciones.trim(),
      updated_at: new Date().toISOString(),
    }))
  }

  const cambia = <T,>(xs: T[], k: number, c: Partial<T>) => xs.map((x, j) => (j === k ? { ...x, ...c } : x))
  const quitar = 'px-2 text-xs text-red-600 hover:underline dark:text-red-400'

  return (
    <Modal
      open
      title="Cuotas de la temporada"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={busy} onClick={enviar}>Guardar</button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        {!config && <p className="alert-info">Hemos puesto las cuotas y fechas habituales del club. Revísalas y guarda.</p>}
        {hayRecibos && <p className="alert-info">Los recibos ya creados no cambian. Lo que guardes se aplicará a los siguientes.</p>}
        <section className="space-y-2">
          <p className="label">Cuota de la temporada por categoría</p>
          {cuotas.map((c, k) => (
            <div key={k} className="flex items-center gap-2">
              <select aria-label={`Categoría ${k + 1}`} className="input flex-1" value={c.categoria} onChange={(e) => setCuotas(cambia(cuotas, k, { categoria: e.target.value }))}>
                <option value="">Todas las demás</option>
                {categorias.map((x) => <option key={x}>{x}</option>)}
              </select>
              <input aria-label={`Importe ${k + 1}`} type="number" min="0.01" step="0.01" placeholder="€" className="input !w-28" value={c.importe} onChange={(e) => setCuotas(cambia(cuotas, k, { importe: e.target.value }))} />
              {cuotas.length > 1 && <button className={quitar} onClick={() => setCuotas(cuotas.filter((_, j) => j !== k))}>Quitar</button>}
            </div>
          ))}
          <button className="btn-secondary" onClick={() => setCuotas([...cuotas, { categoria: categorias.find((x) => !cuotas.some((c) => c.categoria === x)) ?? '', importe: '' }])}>+ Categoría</button>
        </section>
        <label className="block">
          <span className="label">Reserva de plaza (€)</span>
          <input type="number" min="0" step="0.01" className="input !w-28" value={reserva} onChange={(e) => setReserva(e.target.value)} />
          <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">Se pide al enviar la solicitud y se descuenta de la cuota. Pon 0 si no hay. Guárdala antes de abrir las inscripciones: las solicitudes ya enviadas no cambian.</span>
        </label>
        <section className="space-y-2">
          <p className="label">Plazos {Number(reserva) > 0 && 'de lo que quede tras la reserva '}<span className="font-normal">(suman {total} %)</span></p>
          {plazos.map((p, k) => (
            <div key={k} className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2 dark:border-zinc-800">
              <input aria-label={`Plazo ${k + 1}`} className="input flex-1 basis-32" maxLength={80} placeholder="Nombre" value={p.nombre} onChange={(e) => setPlazos(cambia(plazos, k, { nombre: e.target.value }))} />
              <input aria-label={`Porcentaje ${k + 1}`} type="number" min="1" max="100" placeholder="%" className="input !w-20" value={p.porcentaje} onChange={(e) => setPlazos(cambia(plazos, k, { porcentaje: e.target.value }))} />
              <input aria-label={`Fecha límite ${k + 1}`} type="date" className="input !w-40" value={p.vence} onChange={(e) => setPlazos(cambia(plazos, k, { vence: e.target.value }))} />
              {plazos.length > 1 && <button className={quitar} onClick={() => setPlazos(plazos.filter((_, j) => j !== k))}>Quitar</button>}
            </div>
          ))}
          <button className="btn-secondary" onClick={() => setPlazos([...plazos, { nombre: '', porcentaje: total < 100 ? String(100 - total) : '', vence: '' }])}>+ Plazo</button>
        </section>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={tarjeta} onChange={(e) => setTarjeta(e.target.checked)} />
            <span><strong>Pago con tarjeta en la web.</strong> Las familias pagan con Stripe y, al pagar la reserva, autorizan los plazos, que se cobran solos en su fecha límite.</span>
          </label>
          <p className="mt-1 pl-8 text-xs text-zinc-600 dark:text-zinc-400">Márcalo solo cuando Stripe esté conectado. Si lo desmarcas, no se cobra nada más.</p>
        </div>
        <label className="block">
          <span className="label">Descuento por hermano (%)</span>
          <input type="number" min="0" max="90" className="input !w-28" value={descuento} onChange={(e) => setDescuento(e.target.value)} />
          <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">A partir del segundo hijo inscrito con el mismo correo. El primero paga la cuota completa.</span>
        </label>
        <label className="block">
          <span className="label">Cómo pagar (lo leen las familias{tarjeta && ' solo si desactivas el pago con tarjeta'})</span>
          <textarea className="input" rows={4} placeholder="Número de cuenta, Bizum… Pide que pongan la referencia del recibo en el concepto." value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} />
        </label>
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Modal>
  )
}
