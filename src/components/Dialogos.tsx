import { useEffect, useId, useRef, useState } from 'react'

interface Peticion {
  titulo: string
  detalle?: string
  boton: string
  peligro?: boolean
  /** Si se indica, la ventana pide un texto y empieza con este valor. */
  campo?: string
  soloAviso?: boolean
  responder: (r: string | null) => void
}

let mostrar: ((p: Peticion) => void) | null = null

function pedirVentana(p: Omit<Peticion, 'responder'>) {
  return new Promise<string | null>((responder) => {
    if (mostrar) mostrar({ ...p, responder })
    else responder(null)
  })
}

/** Pregunta antes de hacer algo. Devuelve true solo si la persona acepta. */
export async function confirmar(titulo: string, op: { detalle?: string; boton?: string; peligro?: boolean } = {}) {
  return (await pedirVentana({ boton: 'Continuar', ...op, titulo })) !== null
}

/** Explica que algo no ha salido bien. */
export async function avisar(detalle: string) {
  await pedirVentana({ titulo: 'No se ha podido hacer', detalle, boton: 'Entendido', soloAviso: true })
}

/** Pide un texto corto. Devuelve null si se cancela. */
export function pedirTexto(titulo: string, campo: string, boton: string) {
  return pedirVentana({ titulo, campo, boton })
}

/** Va una sola vez, en la raíz de la aplicación. */
export default function Dialogos() {
  const [cola, setCola] = useState<Peticion[]>([])
  const [texto, setTexto] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const p = cola[0]

  useEffect(() => {
    mostrar = (n) => setCola((c) => [...c, n])
    return () => {
      mostrar = null
    }
  }, [])

  useEffect(() => {
    if (!p) return
    setTexto(p.campo ?? '')
    if (!ref.current?.open) ref.current?.showModal()
  }, [p])

  if (!p) return null
  const pide = p.campo !== undefined

  function cerrar(r: string | null) {
    // Se cierra antes de responder para que el foco vuelva a donde estaba.
    ref.current?.close()
    setCola((c) => c.slice(1))
    p.responder(r)
  }

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={`${id}t`}
      aria-describedby={p.detalle ? `${id}d` : undefined}
      onCancel={(e) => {
        e.preventDefault()
        cerrar(null)
      }}
      className="hoja m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-6 text-zinc-900 shadow-pop dark:bg-zinc-900 dark:text-zinc-100"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          cerrar(pide ? texto.trim() : '')
        }}
      >
        <h2 id={`${id}t`} className="text-xl font-extrabold">{p.titulo}</h2>
        {p.detalle && <p id={`${id}d`} className="mt-2 text-zinc-600 dark:text-zinc-300">{p.detalle}</p>}
        {pide && <input aria-labelledby={`${id}t`} autoFocus className="input mt-4" value={texto} onChange={(e) => setTexto(e.target.value)} />}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {!p.soloAviso && <button type="button" className="btn-secondary" onClick={() => cerrar(null)}>Cancelar</button>}
          <button type="submit" data-aceptar className={p.peligro ? 'btn-danger' : 'btn-primary'} disabled={pide && !texto.trim()}>{p.boton}</button>
        </div>
      </form>
    </dialog>
  )
}
