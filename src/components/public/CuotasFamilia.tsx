import { ESTADOS_COBRO, estadoCobro, euros, referencia, suma } from '../../lib/cuotas'
import { fechaEs } from '../../lib/inscripciones'
import type { Recibo } from '../../types/db'

/** Lo que tiene que pagar la familia por una solicitud. Solo informa: el club anota los cobros. */
export default function CuotasFamilia({ recibos, instrucciones, becado }: { recibos: Recibo[]; instrucciones: string; becado: boolean }) {
  const lista = recibos.filter((r) => r.estado !== 'anulado')
  if (lista.length === 0) {
    return becado ? (
      <p className="mt-4 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
        <strong>Pagos:</strong> esta temporada no tienes que pagar cuota.
      </p>
    ) : null
  }
  const pendientes = lista.filter((r) => r.estado === 'pendiente')

  return (
    <section className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="font-semibold">Pagos</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        {pendientes.length ? `Queda por pagar ${euros(suma(pendientes))}.` : 'Está todo pagado. ¡Gracias!'}
      </p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => {
          const e = ESTADOS_COBRO[estadoCobro(r)]
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">{r.concepto} · {euros(r.importe)}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {r.pagado_el ? `Pagado el ${fechaEs(r.pagado_el)}` : `Hasta el ${fechaEs(r.vence)} · Referencia ${referencia(r)}`}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${e.clase}`}>{e.label}</span>
            </li>
          )
        })}
      </ul>
      {pendientes.length > 0 && instrucciones && (
        <p className="mt-1 whitespace-pre-line rounded-lg bg-zinc-500/10 p-3 text-sm">
          <strong>Cómo pagar:</strong> {instrucciones}
        </p>
      )}
    </section>
  )
}
