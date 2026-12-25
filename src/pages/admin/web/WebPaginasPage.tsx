import { avisar, confirmar } from '../../../components/Dialogos'
import { BotonEliminar, Encabezado, Fila, Lista } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { Pagina } from '../../../types/db'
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

interface FormState {
  titulo: string
  slug: string
  contenido: string
  imagen_url: string | null
  galeria: string[]
  publicada: boolean
  orden: number
}

const empty: FormState = {
  titulo: '',
  slug: '',
  contenido: '',
  imagen_url: null,
  galeria: [],
  publicada: false,
  orden: 0,
}

export default function WebPaginasPage() {
  const [items, setItems] = useState<Pagina[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const { data } = await supabase
      .from('paginas')
      .select('*')
      .order('orden', { ascending: true })
      .order('titulo', { ascending: true })
    setItems(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  function openNew() {
    setEditId(null)
    setForm(empty)
    setError(null)
    setOpen(true)
  }

  function openEdit(p: Pagina) {
    setEditId(p.id)
    setForm({
      titulo: p.titulo,
      slug: p.slug,
      contenido: p.contenido ?? '',
      imagen_url: p.imagen_url,
      galeria: p.galeria ?? [],
      publicada: p.publicada,
      orden: p.orden ?? 0,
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
    const payload = {
      titulo: form.titulo.trim(),
      slug: form.slug.trim() || slugify(form.titulo),
      contenido: form.contenido,
      imagen_url: form.imagen_url,
      galeria: form.galeria,
      publicada: form.publicada,
      orden: form.orden,
    }
    let err
    if (editId) {
      ;({ error: err } = await supabase.from('paginas').update(payload).eq('id', editId))
    } else {
      ;({ error: err } = await supabase.from('paginas').insert(payload))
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

  async function remove(p: Pagina) {
    if (!(await confirmar(`¿Eliminar la página «${p.titulo}»?`, { detalle: 'No se puede deshacer.', boton: 'Eliminar', peligro: true }))) return
    const { error: err } = await supabase.from('paginas').delete().eq('id', p.id)
    if (err) return avisar(err.message)
    load()
  }

  if (loading) return <Spinner label="Cargando páginas…" />

  const currentSlug = (form.slug.trim() || slugify(form.titulo)).trim()

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Páginas" texto="La historia del club y otras páginas de texto.">
        <button className="btn-primary" onClick={openNew}>+ Nueva página</button>
      </Encabezado>

      <Lista vacia={items.length === 0 && 'Todavía no hay páginas.'}>
        {items.map((p) => (
          <Fila
            key={p.id}
            compacta
            titulo={p.titulo}
            etiquetas={p.publicada ? <span className="etiqueta-verde">Publicada</span> : <span className="etiqueta-gris">Borrador</span>}
            detalle={p.slug === 'historia' ? 'Se ve en Club → Historia' : `Se ve en /p/${p.slug}`}
          >
            <button className="btn-secondary" onClick={() => openEdit(p)}>Editar</button>
            <BotonEliminar que={p.titulo} onClick={() => remove(p)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editId ? 'Editar página' : 'Nueva página'}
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
            {currentSlug === 'historia' && (
              <p className="mt-1 alert-info">Esta es la página de Club → Historia. Puedes editarla con normalidad.</p>
            )}
          </label>
          <RichTextEditor
            label="Contenido"
            value={form.contenido}
            onChange={(html) => setForm({ ...form, contenido: html })}
          />
          <ImageUploader
            value={form.imagen_url}
            onChange={(url) => setForm({ ...form, imagen_url: url })}
            folder="paginas"
            label="Imagen principal"
          />
          <GalleryUploader
            value={form.galeria}
            onChange={(urls) => setForm({ ...form, galeria: urls })}
            folder="paginas"
            label="Galería"
          />
          <label className="block">
            <span className="label">Posición (la 1 sale antes que la 2)</span>
            <input
              type="number"
              className="input"
              value={form.orden}
              onChange={(e) => setForm({ ...form, orden: Number(e.target.value) })}
            />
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
