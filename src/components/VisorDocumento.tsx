import { useEffect, useRef, useState } from 'react'

interface Props {
  titulo: string
  archivo: Blob
  onClose: () => void
  /** Traductor para la web pública; la gestión va en castellano. */
  tr?: (texto: string) => string
}

/** Muestra una foto o un PDF en una ventana sobre la página, sin salir de ella. */
export default function VisorDocumento({ titulo, archivo, onClose, tr = (s) => s }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const esPdf = archivo.type.startsWith('application/pdf')

  useEffect(() => {
    const u = URL.createObjectURL(archivo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [archivo])

  // showModal() lo pone por encima de cualquier otra ventana, cierra con Escape y devuelve el foco.
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={titulo}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-auto w-[min(56rem,calc(100vw-1rem))] max-w-none rounded-xl bg-white p-0 text-zinc-900 backdrop:bg-black/70 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="min-w-0 truncate font-semibold">{titulo}</h2>
        <button type="button" className="btn-secondary !px-3 !py-1.5" onClick={() => ref.current?.close()}>{tr('Cerrar')}</button>
      </div>
      {url && (esPdf
        ? <iframe title={titulo} src={url} className="h-[70dvh] w-full bg-white" />
        : <img alt={titulo} src={url} className="mx-auto max-h-[75dvh] max-w-full object-contain" />)}
      {url && esPdf && (
        <p className="px-4 py-3 text-sm">
          {tr('¿No se ve el PDF?')} <a className="underline" href={url} download={`${titulo}.pdf`}>{tr('Descárgalo aquí')}</a>.
        </p>
      )}
    </dialog>
  )
}
