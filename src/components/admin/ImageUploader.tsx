import { Image as ImageIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { uploadMedia } from '../../lib/media'

interface Props {
  value: string | null
  onChange: (url: string | null) => void
  folder?: string
  label?: string
}

/** Subida de una sola imagen al bucket `media`; muestra vista previa. */
export default function ImageUploader({ value, onChange, folder = 'general', label = 'Imagen' }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setBusy(true)
    setError(null)
    try {
      const url = await uploadMedia(file, folder)
      onChange(url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al subir')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <img src={value} alt="" className="h-20 w-20 shrink-0 rounded-2xl bg-zinc-200 object-cover dark:bg-zinc-800" />
        ) : (
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl border border-dashed border-zinc-400 text-zinc-500 dark:border-zinc-600">
            <ImageIcon size={26} aria-hidden="true" />
          </span>
        )}
        <input
          ref={ref}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) handleFile(f)
            e.target.value = ''
          }}
        />
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? 'Subiendo…' : value ? 'Cambiar foto' : 'Elegir foto'}
        </button>
        {value && (
          <button type="button" className="btn-secondary" onClick={() => onChange(null)}>
            Quitar
          </button>
        )}
      </div>
      {error && <p className="alert-error mt-2">{error}</p>}
    </div>
  )
}
