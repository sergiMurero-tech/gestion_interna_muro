import { confirmar } from '../Dialogos'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { leerDocumento, olvidarArchivo, requeridosDe } from '../../lib/documentos'
import type { DocumentoRequerido, Inscripcion, InscripcionDocumento } from '../../types/db'
import VisorDocumento from '../VisorDocumento'

interface Props {
  inscripcion: Inscripcion
  requeridos: DocumentoRequerido[]
  documentos: InscripcionDocumento[]
  onChange: () => Promise<void>
}

export default function DocumentosRevision({ inscripcion, requeridos, documentos, onChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rechazando, setRechazando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [visto, setVisto] = useState<{ titulo: string; archivo: Blob } | null>(null)
  const suyos = documentos.filter((d) => d.inscripcion_id === inscripcion.id)
  // También los ya entregados que dejaran de corresponderle (p. ej. al corregir la fecha de nacimiento).
  const aplicables = requeridosDe(inscripcion, requeridos)
  const lista = requeridos.filter((r) => aplicables.includes(r) || suyos.some((d) => d.requerido_id === r.id))
  if (lista.length === 0) return null

  async function hacer(accion: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ha ocurrido un error.')
    }
    setBusy(false)
  }

  const revisar = (d: InscripcionDocumento, valido: boolean) =>
    hacer(async () => {
      const { error: err } = await supabase.rpc('revisar_documento', {
        p_id: d.id, p_path: d.path, p_valido: valido, p_motivo: valido ? '' : motivo,
      })
      if (err) throw new Error(err.message)
      setRechazando(null)
      await onChange()
    })

  return (
    <section className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <p className="font-semibold">Documentos</p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => {
          const d = suyos.find((x) => x.requerido_id === r.id)
          const path = d?.path
          return (
            <li key={r.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 basis-40">
                  <p>{r.nombre}</p>
                  <p className={`text-xs font-semibold ${
                    d?.estado === 'valido' ? 'text-green-700 dark:text-green-300'
                      : d?.estado === 'rechazado' ? 'text-red-700 dark:text-red-300'
                        : d ? 'text-sky-700 dark:text-sky-300' : 'text-zinc-600 dark:text-zinc-400'}`}>
                    {d?.estado === 'valido' ? (path ? 'Validado' : 'Validado · archivo borrado')
                      : d?.estado === 'rechazado' ? `No válido: ${d.motivo}`
                        : d ? 'Por revisar' : r.obligatorio ? 'Falta' : 'Sin entregar (opcional)'}
                  </p>
                </div>
                {d && path && (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button className="btn-secondary !px-2.5 !py-1.5" disabled={busy} onClick={() => hacer(async () => setVisto({ titulo: r.nombre, archivo: await leerDocumento(path) }))}>Ver</button>
                    {d.estado !== 'valido' && (
                      <button className="btn-secondary !px-2.5 !py-1.5" disabled={busy} onClick={() => revisar(d, true)}>Validar</button>
                    )}
                    {d.estado !== 'rechazado' && (
                      <button className="btn-secondary !px-2.5 !py-1.5" disabled={busy} onClick={() => { setRechazando(d.id); setMotivo('') }}>No válido</button>
                    )}
                    {d.estado === 'valido' && (
                      <button
                        className="btn-secondary !px-2.5 !py-1.5"
                        disabled={busy}
                        onClick={async () => {
                          if (await confirmar(`¿Borrar el archivo «${r.nombre}»?`, { detalle: 'Quedará anotado como validado, pero no podrás volver a verlo.', boton: 'Borrar archivo', peligro: true }))
                            hacer(async () => { await olvidarArchivo(d); await onChange() })
                        }}
                      >
                        Borrar archivo
                      </button>
                    )}
                  </div>
                )}
              </div>
              {d && rechazando === d.id && (
                <div className="mt-2 flex gap-2">
                  <input autoFocus aria-label="Motivo" className="input" placeholder="Motivo (lo verá la familia)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                  <button className="btn-primary" disabled={busy || !motivo.trim()} onClick={() => revisar(d, false)}>Enviar</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="alert-error mt-2">{error}</p>}
      {visto && <VisorDocumento {...visto} onClose={() => setVisto(null)} />}
    </section>
  )
}
