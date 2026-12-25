import { X } from 'lucide-react'
import { avisar, confirmar } from '../../../components/Dialogos'
import { Avatar, BotonEliminar, Encabezado, Fila, Lista } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { useAuth } from '../../../context/AuthContext'
import { uploadMedia } from '../../../lib/media'
import type { Noticia, Adjunto } from '../../../types/db'
import Spinner from '../../../components/Spinner'
import Modal from '../../../components/Modal'
import ImageUploader from '../../../components/admin/ImageUploader'
import GalleryUploader from '../../../components/admin/GalleryUploader'
import RichTextEditor from '../../../components/admin/RichTextEditor'

function slugify(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Convierte una fecha ISO a valor de input datetime-local. */
function isoToLocal(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function localToIso(local: string): string {
  if (!local) return new Date().toISOString()
  const d = new Date(local)
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

interface FormState {
  titulo: string
  slug: string
  resumen: string
  contenido: string
  imagen_url: string | null
  galeria: string[]
  adjuntos: Adjunto[]
  fecha_local: string
  destacada: boolean
  publicada: boolean
}

const empty: FormState = {
  titulo: '',
  slug: '',
  resumen: '',
  contenido: '',
  imagen_url: null,
  galeria: [],
  adjuntos: [],
  fecha_local: '',
  destacada: false,
  publicada: false,
}

export default function WebNoticiasPage() {
  const { profile } = useAuth()
  const [items, setItems] = useState<Noticia[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadingAdj, setUploadingAdj] = useState(false)

  async function load() {
    const { data } = await supabase
      .from('noticias')
      .select('*')
      .order('fecha_publicacion', { ascending: false })
    setItems(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  function openNew() {
    setEditId(null)
    setForm({ ...empty, fecha_local: isoToLocal(new Date().toISOString()) })
    setError(null)
    setOpen(true)
  }

  function openEdit(n: Noticia) {
    setEditId(n.id)
    setForm({
      titulo: n.titulo,
      slug: n.slug,
      resumen: n.resumen ?? '',
      contenido: n.contenido ?? '',
      imagen_url: n.imagen_url,
      galeria: n.galeria ?? [],
      adjuntos: n.adjuntos ?? [],
      fecha_local: isoToLocal(n.fecha_publicacion),
      destacada: n.destacada,
      publicada: n.publicada,
    })
    setError(null)
    setOpen(true)
  }

  async function save() {
    setError(null)
    if (!form.titulo.trim()) {
      setError('Indica el título.')
      return
    }
    setSaving(true)
    const payload: Record<string, unknown> = {
      titulo: form.titulo.trim(),
      slug: form.slug.trim() || slugify(form.titulo),
      resumen: form.resumen,
      contenido: form.contenido,
      imagen_url: form.imagen_url,
      galeria: form.galeria,
      adjuntos: form.adjuntos,
      fecha_publicacion: localToIso(form.fecha_local),
      destacada: form.destacada,
      publicada: form.publicada,
    }
    let err
    if (editId) {
      ;({ error: err } = await supabase.from('noticias').update(payload).eq('id', editId))
    } else {
      payload.autor_id = profile?.id ?? null
      ;({ error: err } = await supabase.from('noticias').insert(payload))
    }
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    setOpen(false)
    setLoading(true)
    await load()
  }

  async function remove(n: Noticia) {
    if (!(await confirmar(`¿Eliminar la noticia «${n.titulo}»?`, { detalle: 'No se puede deshacer.', boton: 'Eliminar', peligro: true }))) return
    const { error: err } = await supabase.from('noticias').delete().eq('id', n.id)
    if (err) return avisar(err.message)
    load()
  }

  async function toggle(n: Noticia, field: 'publicada' | 'destacada') {
    const { error: err } = await supabase
      .from('noticias')
      .update({ [field]: !n[field] })
      .eq('id', n.id)
    if (err) return avisar(err.message)
    load()
  }

  async function addAdjunto(file: File) {
    setUploadingAdj(true)
    try {
      const url = await uploadMedia(file, 'adjuntos')
      setForm((f) => ({ ...f, adjuntos: [...f.adjuntos, { nombre: file.name, url }] }))
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Error al subir')
    } finally {
      setUploadingAdj(false)
    }
  }

  if (loading) return <Spinner label="Cargando noticias…" />

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Noticias" texto="La destacada sale en grande en la portada.">
        <button className="btn-primary" onClick={openNew}>+ Nueva noticia</button>
      </Encabezado>

      <Lista vacia={items.length === 0 && 'Todavía no hay noticias.'}>
        {items.map((n) => (
          <Fila
            key={n.id}
            imagen={n.imagen_url && <Avatar src={n.imagen_url} nombre={n.titulo} />}
            titulo={n.titulo}
            etiquetas={<>
              {n.publicada ? <span className="etiqueta-verde">Publicada</span> : <span className="etiqueta-gris">Borrador</span>}
              {n.destacada && <span className="etiqueta-oro">Destacada</span>}
            </>}
            detalle={new Date(n.fecha_publicacion).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}
          >
            <button className="btn-secondary" onClick={() => toggle(n, 'publicada')}>{n.publicada ? 'Ocultar' : 'Publicar'}</button>
            <button className="btn-secondary" onClick={() => toggle(n, 'destacada')}>{n.destacada ? 'Quitar destacada' : 'Destacar'}</button>
            <button className="btn-secondary" onClick={() => openEdit(n)}>Editar</button>
            <BotonEliminar que={n.titulo} onClick={() => remove(n)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editId ? 'Editar noticia' : 'Nueva noticia'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={save} disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="label">Título</span>
            <input
              className="input"
              value={form.titulo}
              onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Dirección en la web (opcional)</span>
            <input
              className="input"
              placeholder="Se crea sola a partir del título"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Resumen</span>
            <textarea
              className="input"
              rows={3}
              value={form.resumen}
              onChange={(e) => setForm({ ...form, resumen: e.target.value })}
            />
          </label>
          <RichTextEditor
            label="Contenido"
            value={form.contenido}
            onChange={(html) => setForm({ ...form, contenido: html })}
          />
          <ImageUploader
            value={form.imagen_url}
            onChange={(url) => setForm({ ...form, imagen_url: url })}
            folder="noticias"
            label="Imagen principal"
          />
          <GalleryUploader
            value={form.galeria}
            onChange={(urls) => setForm({ ...form, galeria: urls })}
            folder="noticias"
            label="Galería"
          />
          <div>
            <span className="label">Adjuntos</span>
            <div className="space-y-1">
              {form.adjuntos.map((a, i) => (
                <div key={a.url + i} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-500/10 py-1 pl-4 pr-1">
                  <a href={a.url} target="_blank" rel="noreferrer" className="truncate text-sm text-accent hover:underline">
                    {a.nombre}
                  </a>
                  <button
                    type="button"
                    aria-label={`Quitar ${a.nombre}`}
                    className="btn-icon"
                    onClick={() => setForm((f) => ({ ...f, adjuntos: f.adjuntos.filter((_, j) => j !== i) }))}
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
            <input
              type="file"
              aria-label="Añadir un adjunto"
              className="mt-2 max-w-full text-sm file:mr-3 file:min-h-[2.75rem] file:cursor-pointer file:rounded-xl file:border file:border-solid file:border-zinc-300 file:bg-transparent file:px-4 file:font-semibold file:text-inherit dark:file:border-zinc-700"
              disabled={uploadingAdj}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) addAdjunto(f)
                e.target.value = ''
              }}
            />
            {uploadingAdj && <p className="ayuda">Subiendo…</p>}
          </div>
          <label className="block">
            <span className="label">Fecha de publicación</span>
            <input
              type="datetime-local"
              className="input"
              value={form.fecha_local}
              onChange={(e) => setForm({ ...form, fecha_local: e.target.value })}
            />
          </label>
          <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={form.destacada}
              onChange={(e) => setForm({ ...form, destacada: e.target.checked })}
            />
            <span>Destacada</span>
          </label>
          <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={form.publicada}
              onChange={(e) => setForm({ ...form, publicada: e.target.checked })}
            />
            <span>Publicada</span>
          </label>
          {error && <p className="alert-error">{error}</p>}
        </div>
      </Modal>
    </div>
  )
}
