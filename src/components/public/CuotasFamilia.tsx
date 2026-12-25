import { CreditCard, Lock } from 'lucide-react'
import { useState } from 'react'
import { ESTADOS_COBRO, estadoCobro, hoyIso, nombreTarjeta, referencia, suma } from '../../lib/cuotas'
import { useIdioma } from '../../lib/idioma'
import { fechaEs } from '../../lib/inscripciones'
import { pedirPago } from '../../lib/pagos'
import { supabase } from '../../lib/supabase'
import type { Inscripcion, PagoTarjeta, Recibo, TemporadaPagos } from '../../types/db'
import Modal from '../Modal'

interface Props {
  inscripcion: Inscripcion
  recibos: Recibo[]
  config: TemporadaPagos | null
  tarjeta: PagoTarjeta | null
  onChange: () => Promise<void>
}

/** Lo que tiene que pagar la familia por una solicitud, con tarjeta si el club lo ha activado. */
export default function CuotasFamilia({ inscripcion, recibos, config, tarjeta, onChange }: Props) {
  const { t, tr, dinero } = useIdioma()
  const [quitando, setQuitando] = useState<'preguntar' | 'quitando' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // tope = lo máximo que se cobrará después si deja la tarjeta · recibo null = solo guardarla
  const [pago, setPago] = useState<{ recibo: Recibo | null; tope: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const lista = recibos.filter((r) => r.estado !== 'anulado')
  if (lista.length === 0) {
    return inscripcion.estado === 'aceptada' && inscripcion.cuota_especial === 0 ? (
      <p className="mt-4 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
        <strong>{t('Pagos:')}</strong> {t('esta temporada no tienes que pagar cuota.')}
      </p>
    ) : null
  }
  const pendientes = lista.filter((r) => r.estado === 'pendiente')
  const conTarjeta = !!config?.tarjeta_activa && inscripcion.estado !== 'rechazada'
  const plazosPendientes = pendientes.filter((r) => r.tipo === 'cuota')
  // Quedan plazos por cobrar y ninguna tarjeta donde hacerlo. Con la reserva pendiente se autorizan al pagarla.
  const faltaAutorizar = conTarjeta && !tarjeta && inscripcion.cuota_especial !== 0 && !pendientes.some((r) => r.tipo === 'reserva') && (
    lista.some((r) => r.tipo === 'cuota') ? plazosPendientes.some((r) => r.vence > hoyIso()) : lista.some((r) => r.tipo === 'reserva'))

  async function abrir(recibo: Recibo | null) {
    setBusy(true)
    setError(null)
    const { data, error: e } = await supabase.rpc('condiciones_cobro', { p_inscripcion: inscripcion.id, p_recibo: recibo?.id ?? null })
    setBusy(false)
    if (e) setError(e.message)
    else setPago({ recibo, tope: Number(data) })
  }

  async function quitar() {
    setQuitando('quitando')
    const { error: e } = await pedirPago({ accion: 'quitar', inscripcion: inscripcion.id })
    // Primero se recarga, para que no vuelva a verse la tarjeta un momento.
    await onChange()
    setQuitando(null)
    setError(e ?? null)
  }

  return (
    <section className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="font-bold">{t('Pagos')}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        {pendientes.length ? t('Queda por pagar {importe}.', { importe: dinero(suma(pendientes)) }) : t('Está todo pagado. ¡Gracias!')}
      </p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => {
          const e = ESTADOS_COBRO[estadoCobro(r)]
          const solo = conTarjeta && tarjeta && r.tipo === 'cuota' && !r.cobro_error
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">{tr(r.concepto)} · {dinero(r.importe)}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {r.pagado_el
                    ? t('Pagado el {fecha}', { fecha: fechaEs(r.pagado_el) })
                    : solo
                      ? r.vence > hoyIso()
                        ? t('Se cobrará a partir del {fecha} en tu tarjeta', { fecha: fechaEs(r.vence) })
                        : t('Se cobrará en tu tarjeta en los próximos días')
                      : t('Hasta el {fecha} · Referencia {referencia}', { fecha: fechaEs(r.vence), referencia: referencia(r) })}
                </p>
                {conTarjeta && r.estado === 'pendiente' && r.cobro_error && (
                  <p className="mt-1 text-red-700 dark:text-red-300">{t('No hemos podido cobrarlo en tu tarjeta. Págalo aquí o cambia la tarjeta.')}</p>
                )}
              </div>
              {conTarjeta && r.estado === 'pendiente' ? (
                <button
                  className={solo ? 'btn-secondary' : 'btn-primary'}
                  disabled={busy}
                  aria-label={t('Pagar {concepto}, {importe}', { concepto: tr(r.concepto), importe: dinero(r.importe) })}
                  onClick={() => abrir(r)}
                >
                  {t(solo ? 'Pagar ahora' : 'Pagar')}
                </button>
              ) : (
                <span className={`badge ${e.clase}`}>{tr(e.label)}</span>
              )}
            </li>
          )
        })}
      </ul>

      {conTarjeta && tarjeta && (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-zinc-500/10 p-3 text-sm">
          <CreditCard size={18} aria-hidden="true" className="shrink-0" />
          {quitando ? (
            <>
              <span className="min-w-0 flex-1 basis-48">{t('Si quitas la tarjeta, los plazos quedan sin autorizar y tendrás que poner otra.')}</span>
              <button className="btn-secondary" disabled={quitando === 'quitando'} onClick={() => setQuitando(null)}>{t('Cancelar')}</button>
              <button className="btn-danger" disabled={quitando === 'quitando'} onClick={quitar}>{t('Quitar tarjeta')}</button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 basis-56">{t('Tarjeta guardada: {tarjeta}', { tarjeta: nombreTarjeta(tarjeta) })}</span>
              {plazosPendientes.length > 0 && <button className="btn-secondary" disabled={busy} onClick={() => abrir(null)}>{t('Cambiar')}</button>}
              <button className="btn-secondary" onClick={() => setQuitando('preguntar')}>{t('Quitar')}</button>
            </>
          )}
        </div>
      )}
      {faltaAutorizar && (
        <div className="alert-info mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 basis-56">{t('Falta autorizar el cobro de los plazos en una tarjeta.')}</span>
          <button className="btn-primary" disabled={busy} onClick={() => abrir(null)}>
            <CreditCard size={17} aria-hidden="true" /> {t('Autorizar los plazos')}
          </button>
        </div>
      )}
      {error && <p role="alert" className="alert-error mt-3">{tr(error)}</p>}

      {pendientes.length > 0 && conTarjeta && (
        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">{t('¿No puedes pagar con tarjeta? Habla con el club.')}</p>
      )}
      {pendientes.length > 0 && !conTarjeta && config?.instrucciones && (
        <p className="mt-3 whitespace-pre-line rounded-xl bg-zinc-500/10 p-3 text-sm">
          <strong>{t('Cómo pagar:')}</strong> {config.instrucciones}
        </p>
      )}
      {pago && (
        <PagarModal
          {...pago}
          inscripcion={inscripcion}
          // Si aún no hay recibos de los plazos, se enseñan los que ha previsto el club.
          plazos={lista.some((r) => r.tipo === 'cuota')
            ? plazosPendientes.filter((r) => r.id !== pago.recibo?.id).map((r) => ({ nombre: r.concepto, vence: r.vence }))
            : config?.plazos ?? []}
          autorizar={pago.tope > 0 && (!pago.recibo || (!tarjeta && pago.recibo.tipo !== 'suelto'))}
          onClose={() => setPago(null)}
          onPagado={async () => { setPago(null); await onChange() }}
        />
      )}
    </section>
  )
}

function PagarModal({ recibo, tope, inscripcion, plazos, autorizar, onClose, onPagado }: {
  recibo: Recibo | null
  tope: number
  inscripcion: Inscripcion
  plazos: { nombre: string; vence: string }[]
  /** Los plazos que quedan se autorizan en el mismo paso; no se puede pagar sin hacerlo. */
  autorizar: boolean
  onClose: () => void
  onPagado: () => void
}) {
  const { t, tr, dinero, lang } = useIdioma()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function ir() {
    setBusy(true)
    setError(null)
    const r = await pedirPago({ accion: 'pagar', inscripcion: inscripcion.id, recibo: recibo?.id, guardar: autorizar, tope: autorizar ? tope : undefined, idioma: lang })
    // El botón sigue bloqueado mientras se abre la página de Stripe.
    if (r.url) return window.location.assign(r.url)
    setBusy(false)
    if (r.pagado) onPagado()
    else setError(r.error ?? 'No se ha podido conectar con el sistema de pago. Inténtalo más tarde.')
  }

  return (
    <Modal
      open
      title={recibo ? `${tr(recibo.concepto)} · ${dinero(recibo.importe)}` : t('Guardar tarjeta')}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" disabled={busy} onClick={onClose}>{t('Cancelar')}</button>
          <button className="btn-primary" disabled={busy} onClick={ir}>
            {t(!autorizar ? 'Pagar' : recibo ? 'Pagar y autorizar los plazos' : 'Guardar y autorizar los plazos')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-zinc-600 dark:text-zinc-300">{inscripcion.nombre} {inscripcion.apellidos}</p>
        {autorizar && (
          <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-700">
            <h3 className="font-bold">{t('Los plazos se cobrarán solos')}</h3>
            <ul className="my-2 list-disc space-y-1 pl-5">
              {plazos.map((p, k) => <li key={k}>{t('{plazo}: a partir del {fecha}', { plazo: tr(p.nombre), fecha: fechaEs(p.vence) })}</li>)}
            </ul>
            <p>{t('Autorizas al club a cobrarlos en esta tarjeta, como máximo {importe} en total.', { importe: dinero(tope) })}</p>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
              {t('Antes de cada cobro te diremos por correo el importe y la fecha. Puedes quitar la tarjeta cuando quieras.')}
            </p>
          </section>
        )}
        <p className="flex items-start gap-2 text-sm text-zinc-600 dark:text-zinc-300">
          <Lock size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {t('Escribirás la tarjeta en la página segura de Stripe. El club nunca ve el número.')}
        </p>
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      </div>
    </Modal>
  )
}
