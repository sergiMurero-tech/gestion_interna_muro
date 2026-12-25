import { useState } from 'react'
import { useIdioma } from '../../lib/idioma'
import { leerDocumento, requeridosDe, subirDocumento } from '../../lib/documentos'
import type { DocumentoRequerido, Inscripcion, InscripcionDocumento } from '../../types/db'
import VisorDocumento from '../VisorDocumento'

interface Props {
  inscripcion: Inscripcion
  requeridos: DocumentoRequerido[]
  documentos: InscripcionDocumento[]
  onChange: () => Promise<void>
}

export default function DocumentosFamilia({ inscripcion, requeridos, documentos, onChange }: Props) {
  const { t, tr } = useIdioma()
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; msg: string } | null>(null)
  const [visto, setVisto] = useState<{ titulo: string; archivo: Blob } | null>(null)
  const lista = requeridosDe(inscripcion, requeridos)
  if (lista.length === 0 || inscripcion.estado === 'rechazada') return null

  async function hacer(id: string, accion: () => Promise<void>) {
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError({ id, msg: e instanceof Error ? e.message : 'Ha ocurrido un error.' })
    }
  }

  async function subir(r: DocumentoRequerido, file: File | undefined) {
    if (!file) return
    setSubiendo(r.id)
    await hacer(r.id, async () => {
      await subirDocumento(inscripcion.id, r.id, file)
      await onChange()
    })
    setSubiendo(null)
  }

  return (
    <section className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="font-semibold">{t('Documentos')}</h2>
      <p className="mb-2 text-xs text-zinc-600 dark:text-zinc-400">{t('Foto o PDF. Solo los verá la administración del club.')}</p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => {
          const d = documentos.find((x) => x.inscripcion_id === inscripcion.id && x.requerido_id === r.id)
          const path = d?.path
          return (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-medium">
                    {tr(r.nombre)}
                    {!r.obligatorio && <span className="font-normal text-zinc-600 dark:text-zinc-400"> {t('(opcional)')}</span>}
                  </p>
                  {r.ayuda && d?.estado !== 'valido' && <p className="text-xs text-zinc-600 dark:text-zinc-400">{tr(r.ayuda)}</p>}
                  <p className={`text-xs font-semibold ${
                    d?.estado === 'valido' ? 'text-green-700 dark:text-green-300'
                      : d?.estado === 'rechazado' ? 'text-red-700 dark:text-red-300'
                        : d ? 'text-sky-700 dark:text-sky-300' : 'text-amber-800 dark:text-amber-300'}`}>
                    {d?.estado === 'valido' ? t('Validado')
                      : d?.estado === 'rechazado' ? t('Hay que repetirlo: {motivo}', { motivo: d.motivo })
                        : t(d ? 'Entregado, pendiente de revisar' : r.obligatorio ? 'Falta' : 'Sin entregar')}
                  </p>
                </div>
                <div className="flex gap-2">
                  {path && (
                    <button className="btn-secondary" onClick={() => hacer(r.id, async () => setVisto({ titulo: tr(r.nombre), archivo: await leerDocumento(path) }))}>{t('Ver')}</button>
                  )}
                  {d?.estado !== 'valido' && (
                    <label className={`cursor-pointer focus-within:ring-2 focus-within:ring-gold ${!d || d.estado === 'rechazado' ? 'btn-primary' : 'btn-secondary'} ${subiendo ? 'pointer-events-none opacity-50' : ''}`}>
                      {t(subiendo === r.id ? 'Subiendo…' : d ? 'Cambiar' : 'Subir')}
                      <input
                        type="file"
                        className="sr-only"
                        aria-label={t('Subir {documento}', { documento: tr(r.nombre) })}
                        accept="image/jpeg,image/png,application/pdf"
                        disabled={!!subiendo}
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          e.target.value = ''
                          subir(r, f)
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
              {error?.id === r.id && <p role="alert" className="alert-error mt-2">{tr(error.msg)}</p>}
            </li>
          )
        })}
      </ul>
      {visto && <VisorDocumento {...visto} tr={tr} onClose={() => setVisto(null)} />}
    </section>
  )
}
