import { avisar } from '../Dialogos'
import { ImagePlus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { uploadMedia } from '../../lib/media'

interface Props {
  value: string[]
  onChange: (urls: string[]) => void
  folder?: string
  label?: string
}

/** Subida de varias imágenes (galería) al bucket `media`. */
export default function GalleryUploader({ value, onChange, folder = 'galeria', label = 'Galería' }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function handleFiles(files: FileList) {
    setBusy(true)
    try {
      const urls: string[] = []
      for (const f of Array.from(files)) urls.push(await uploadMedia(f, folder))
      onChange([...value, ...urls])
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Error al subir')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-3">
        {value.map((url, i) => (
          <div key={url + i} className="relative">
            <img src={url} alt="" className="h-24 w-24 rounded-2xl object-cover" />
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              aria-label={`Quitar la foto ${i + 1}`}
              className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-xl bg-black/75 text-white transition hover:bg-red-700"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        ))}
        <input
          ref={ref}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <button
          type="button"
          className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-zinc-400 text-sm font-semibold transition hover:bg-zinc-500/10 dark:border-zinc-600"
          disabled={busy}
          onClick={() => ref.current?.click()}
        >
          {busy ? 'Subiendo…' : <><ImagePlus size={22} aria-hidden="true" /> Añadir</>}
        </button>
      </div>
    </div>
  )
}
