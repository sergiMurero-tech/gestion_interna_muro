import { ESTADOS_COBRO, estadoCobro, referencia, suma } from '../../lib/cuotas'
import { useIdioma } from '../../lib/idioma'
import { fechaEs } from '../../lib/inscripciones'
import type { Recibo } from '../../types/db'

/** Lo que tiene que pagar la familia por una solicitud. Solo informa: el club anota los cobros. */
export default function CuotasFamilia({ recibos, instrucciones, becado }: { recibos: Recibo[]; instrucciones: string; becado: boolean }) {
  const { t, tr, dinero } = useIdioma()
  const lista = recibos.filter((r) => r.estado !== 'anulado')
  if (lista.length === 0) {
    return becado ? (
      <p className="mt-4 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
        <strong>{t('Pagos:')}</strong> {t('esta temporada no tienes que pagar cuota.')}
      </p>
    ) : null
  }
  const pendientes = lista.filter((r) => r.estado === 'pendiente')

  return (
    <section className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="font-semibold">{t('Pagos')}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        {pendientes.length ? t('Queda por pagar {importe}.', { importe: dinero(suma(pendientes)) }) : t('Está todo pagado. ¡Gracias!')}
      </p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => {
          const e = ESTADOS_COBRO[estadoCobro(r)]
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">{tr(r.concepto)} · {dinero(r.importe)}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {r.pagado_el
                    ? t('Pagado el {fecha}', { fecha: fechaEs(r.pagado_el) })
                    : t('Hasta el {fecha} · Referencia {referencia}', { fecha: fechaEs(r.vence), referencia: referencia(r) })}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${e.clase}`}>{tr(e.label)}</span>
            </li>
          )
        })}
      </ul>
      {pendientes.length > 0 && instrucciones && (
        <p className="mt-1 whitespace-pre-line rounded-lg bg-zinc-500/10 p-3 text-sm">
          <strong>{t('Cómo pagar:')}</strong> {instrucciones}
        </p>
      )}
    </section>
  )
}
