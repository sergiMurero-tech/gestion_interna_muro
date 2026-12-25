import { avisar, confirmar } from '../../../components/Dialogos'
import { Avatar, BotonEliminar, Encabezado, Fila, Lista } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { Patrocinador } from '../../../types/db'
import Spinner from '../../../components/Spinner'
import Modal from '../../../components/Modal'
import ImageUploader from '../../../components/admin/ImageUploader'

interface FormState {
  nombre: string
  logo_url: string | null
  enlace: string
  orden: number
  visible: boolean
}

const empty: FormState = { nombre: '', logo_url: null, enlace: '', orden: 0, visible: true }

export default function WebPatrocinadoresPage() {
  const [items, setItems] = useState<Patrocinador[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const { data } = await supabase.from('patrocinadores').select('*').order('orden', { ascending: true })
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

  function openEdit(p: Patrocinador) {
    setEditId(p.id)
    setForm({
      nombre: p.nombre,
      logo_url: p.logo_url,
      enlace: p.enlace ?? '',
      orden: p.orden ?? 0,
      visible: p.visible,
    })
    setError(null)
    setOpen(true)
  }

  async function save() {
    setError(null)
    if (!form.nombre.trim()) {
      setError('Indica el nombre.')
      return
    }
    setSaving(true)
    const payload = {
      nombre: form.nombre.trim(),
      logo_url: form.logo_url,
      enlace: form.enlace.trim() || null,
      orden: form.orden,
      visible: form.visible,
    }
    let err
    if (editId) {
      ;({ error: err } = await supabase.from('patrocinadores').update(payload).eq('id', editId))
    } else {
      ;({ error: err } = await supabase.from('patrocinadores').insert(payload))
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

  async function remove(p: Patrocinador) {
    if (!(await confirmar(`¿Eliminar a ${p.nombre}?`, { boton: 'Eliminar', peligro: true }))) return
    const { error: err } = await supabase.from('patrocinadores').delete().eq('id', p.id)
    if (err) return avisar(err.message)
    load()
  }

  if (loading) return <Spinner label="Cargando patrocinadores…" />

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Patrocinadores" texto="Salen en el pie de la web y en su propia página.">
        <button className="btn-primary" onClick={openNew}>+ Nuevo patrocinador</button>
      </Encabezado>

      <Lista vacia={items.length === 0 && 'Todavía no hay patrocinadores.'}>
        {items.map((p) => (
          <Fila
            key={p.id}
            compacta
            imagen={<Avatar logo src={p.logo_url} nombre={p.nombre} />}
            titulo={p.nombre}
            etiquetas={!p.visible && <span className="etiqueta-gris">Oculto</span>}
            detalle={p.enlace}
          >
            <button className="btn-secondary" onClick={() => openEdit(p)}>Editar</button>
            <BotonEliminar que={p.nombre} onClick={() => remove(p)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editId ? 'Editar patrocinador' : 'Nuevo patrocinador'}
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
            <span className="label">Nombre</span>
            <input
              className="input"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            />
          </label>
          <ImageUploader
            value={form.logo_url}
            onChange={(url) => setForm({ ...form, logo_url: url })}
            folder="patrocinadores"
            label="Logo"
          />
          <label className="block">
            <span className="label">Enlace</span>
            <input
              className="input"
              placeholder="https://…"
              value={form.enlace}
              onChange={(e) => setForm({ ...form, enlace: e.target.value })}
            />
          </label>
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
              checked={form.visible}
              onChange={(e) => setForm({ ...form, visible: e.target.checked })}
            />
            <span>Visible</span>
          </label>
          {error && <p className="alert-error">{error}</p>}
        </div>
      </Modal>
    </div>
  )
}
