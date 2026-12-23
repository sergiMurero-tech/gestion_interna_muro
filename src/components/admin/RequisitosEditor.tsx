import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { DOCUMENTOS_HABITUALES } from '../../lib/documentos'
import type { DocumentoRequerido } from '../../types/db'

/** Documentos que pide una temporada. Cada cambio se guarda al momento. */
export default function RequisitosEditor({ temporadaId }: { temporadaId: string }) {
  const [lista, setLista] = useState<DocumentoRequerido[]>([])
  const [nuevo, setNuevo] = useState({ nombre: '', obligatorio: true, solo_menores: false })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('documentos_requeridos').select('*').eq('temporada_id', temporadaId).order('orden')
    if (err) setError(err.message)
    setLista((data ?? []) as DocumentoRequerido[])
    setBusy(false)
  }, [temporadaId])

  useEffect(() => {
    load()
  }, [load])

  async function hacer(accion: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true)
    setError(null)
    const { error: err } = await accion
    if (err) {
      setError(/foreign key/.test(err.message) ? 'Ya hay familias que lo han entregado. Puedes marcarlo como opcional.' : err.message)
    }
    await load()
    return !err
  }

  const siguiente = Math.max(0, ...lista.map((r) => r.orden)) + 1
  const tabla = () => supabase.from('documentos_requeridos')

  return (
    <section className="space-y-2">
      <p className="label">Documentos que se piden a las familias</p>
      {lista.length === 0 && !busy && (
        <button
          className="btn-secondary"
          onClick={() => hacer(tabla().insert(DOCUMENTOS_HABITUALES.map((d, k) => ({ ...d, obligatorio: true, temporada_id: temporadaId, orden: k + 1 }))))}
        >
          Añadir los habituales (foto y DNI)
        </button>
      )}
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {lista.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0 flex-1 basis-40">
              {r.nombre}
              {r.solo_menores && <span className="text-xs text-zinc-600 dark:text-zinc-400"> · solo menores</span>}
            </span>
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={r.obligatorio} disabled={busy} onChange={(e) => hacer(tabla().update({ obligatorio: e.target.checked }).eq('id', r.id))} />
              Obligatorio
            </label>
            <button className="text-xs text-red-600 hover:underline dark:text-red-400" disabled={busy} onClick={() => hacer(tabla().delete().eq('id', r.id))}>Quitar</button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Nuevo documento" className="input flex-1 basis-40" maxLength={100} placeholder="Otro documento" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={nuevo.solo_menores} onChange={(e) => setNuevo({ ...nuevo, solo_menores: e.target.checked })} /> Solo menores
        </label>
        <button
          className="btn-secondary"
          disabled={busy || !nuevo.nombre.trim()}
          onClick={async () => {
            if (await hacer(tabla().insert({ ...nuevo, nombre: nuevo.nombre.trim(), temporada_id: temporadaId, orden: siguiente })))
              setNuevo({ nombre: '', obligatorio: true, solo_menores: false })
          }}
        >
          Añadir
        </button>
      </div>
      {error && <p role="alert" className="alert-error">{error}</p>}
    </section>
  )
}
