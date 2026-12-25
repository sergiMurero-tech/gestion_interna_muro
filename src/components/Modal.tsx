import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Ventana centrada en el ordenador y hoja inferior en el móvil. */
export default function Modal({ open, title, onClose, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
  }, [open])

  if (!open) return null
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        // Un selector de archivos cancelado también lanza "cancel": solo cuenta el de la ventana.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        onClose()
      }}
      className="hoja mx-auto mb-0 mt-auto w-full max-w-none overflow-hidden rounded-t-3xl bg-white p-0 text-zinc-900 shadow-pop sm:my-auto sm:max-w-2xl sm:rounded-3xl dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex max-h-[92dvh] flex-col sm:max-h-[86dvh]">
        <div className="flex items-center justify-between gap-3 py-3 pl-6 pr-3">
          <h2 id={id} className="min-w-0 text-xl font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar ventana" className="btn-icon"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-1">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">{footer}</div>}
      </div>
    </dialog>
  )
}
