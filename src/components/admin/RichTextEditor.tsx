import { avisar, pedirTexto } from '../Dialogos'
import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Pilcrow, Quote, RemoveFormatting, Underline, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

interface Props {
  value: string
  onChange: (html: string) => void
  label?: string
  minHeight?: number
}

interface ToolBtn {
  icono: LucideIcon
  title: string
  run: () => void
}

/**
 * Editor WYSIWYG ligero basado en contentEditable (sin dependencias).
 * Produce HTML compatible con el render `.richtext`.
 */
export default function RichTextEditor({ value, onChange, label, minHeight = 180 }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  // Sincroniza el HTML externo en el editor sin romper el cursor: solo cuando
  // el contenido difiere del DOM (p. ej. al cargar un registro existente).
  useEffect(() => {
    const el = ref.current
    if (el && el.innerHTML !== value) el.innerHTML = value || ''
  }, [value])

  function emit() {
    if (ref.current) onChange(ref.current.innerHTML)
  }

  function cmd(command: string, arg?: string) {
    ref.current?.focus()
    document.execCommand(command, false, arg)
    emit()
  }

  async function addLink() {
    // La ventana se lleva el cursor: se guarda lo seleccionado para enlazarlo después.
    const s = document.getSelection()
    const rango = s?.rangeCount && ref.current?.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null
    if (!rango || rango.collapsed) return avisar('Selecciona primero las palabras que quieres convertir en enlace.')
    const escrito = await pedirTexto('¿A qué dirección lleva el enlace?', 'https://', 'Poner enlace')
    if (!escrito) return
    ref.current?.focus()
    s?.removeAllRanges()
    s?.addRange(rango)
    cmd('createLink', /^(https?:|mailto:|tel:|\/)/.test(escrito) ? escrito : `https://${escrito}`)
    // Abrir en pestaña nueva.
    const sel = document.getSelection()
    const node = sel?.anchorNode?.parentElement
    if (node && node.tagName === 'A') {
      node.setAttribute('target', '_blank')
      node.setAttribute('rel', 'noreferrer')
    }
    emit()
  }

  const buttons: ToolBtn[] = [
    { icono: Bold, title: 'Negrita', run: () => cmd('bold') },
    { icono: Italic, title: 'Cursiva', run: () => cmd('italic') },
    { icono: Underline, title: 'Subrayado', run: () => cmd('underline') },
    { icono: Heading2, title: 'Título', run: () => cmd('formatBlock', 'H2') },
    { icono: Heading3, title: 'Subtítulo', run: () => cmd('formatBlock', 'H3') },
    { icono: Pilcrow, title: 'Texto normal', run: () => cmd('formatBlock', 'P') },
    { icono: List, title: 'Lista con puntos', run: () => cmd('insertUnorderedList') },
    { icono: ListOrdered, title: 'Lista numerada', run: () => cmd('insertOrderedList') },
    { icono: Link2, title: 'Poner un enlace', run: addLink },
    { icono: Quote, title: 'Cita', run: () => cmd('formatBlock', 'BLOCKQUOTE') },
    { icono: RemoveFormatting, title: 'Quitar el formato', run: () => cmd('removeFormat') },
  ]

  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div className="overflow-hidden rounded-2xl border border-zinc-300 transition focus-within:border-gold focus-within:ring-4 focus-within:ring-gold/25 dark:border-zinc-700">
        <div className="flex flex-wrap border-b border-zinc-200 p-1 dark:border-zinc-800">
          {buttons.map(({ icono: Icono, title, run }) => (
            <button key={title} type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={run} className="btn-icon !h-10 !w-10">
              <Icono size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div
          ref={ref}
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label={label ?? 'Texto'}
          onInput={emit}
          onBlur={emit}
          className="richtext max-w-none bg-white px-4 py-3 outline-none dark:bg-zinc-950"
          style={{ minHeight }}
          suppressContentEditableWarning
        />
      </div>
    </div>
  )
}
