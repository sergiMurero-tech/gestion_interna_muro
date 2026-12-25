import { avisar, confirmar } from '../../../components/Dialogos'
import { Avatar, BotonEliminar, Encabezado, Fila, Lista } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { Directivo } from '../../../types/db'
import Spinner from '../../../components/Spinner'
import Modal from '../../../components/Modal'
import ImageUploader from '../../../components/admin/ImageUploader'

interface FormState {
  nombre: string
  cargo: string
  foto_url: string | null
  descripcion: string
  orden: number
}

const empty: FormState = { nombre: '', cargo: '', foto_url: null, descripcion: '', orden: 0 }

export default function WebDirectivaPage() {
  const [items, setItems] = useState<Directivo[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const { data } = await supabase.from('directiva').select('*').order('orden', { ascending: true })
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

  function openEdit(d: Directivo) {
    setEditId(d.id)
    setForm({
      nombre: d.nombre,
      cargo: d.cargo,
      foto_url: d.foto_url,
      descripcion: d.descripcion ?? '',
      orden: d.orden ?? 0,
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
      cargo: form.cargo.trim(),
      foto_url: form.foto_url,
      descripcion: form.descripcion,
      orden: form.orden,
    }
    let err
    if (editId) {
      ;({ error: err } = await supabase.from('directiva').update(payload).eq('id', editId))
    } else {
      ;({ error: err } = await supabase.from('directiva').insert(payload))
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

  async function remove(d: Directivo) {
    if (!(await confirmar(`¿Eliminar a ${d.nombre}?`, { boton: 'Eliminar', peligro: true }))) return
    const { error: err } = await supabase.from('directiva').delete().eq('id', d.id)
    if (err) return avisar(err.message)
    load()
  }

  if (loading) return <Spinner label="Cargando directiva…" />

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Directiva" texto="Las personas que salen en Club → Directiva.">
        <button className="btn-primary" onClick={openNew}>+ Añadir persona</button>
      </Encabezado>

      <Lista vacia={items.length === 0 && 'Todavía no hay nadie en la directiva.'}>
        {items.map((d) => (
          <Fila compacta key={d.id} imagen={<Avatar src={d.foto_url} nombre={d.nombre} />} titulo={d.nombre} detalle={d.cargo}>
            <button className="btn-secondary" onClick={() => openEdit(d)}>Editar</button>
            <BotonEliminar que={d.nombre} onClick={() => remove(d)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editId ? 'Editar persona' : 'Añadir persona'}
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
          <label className="block">
            <span className="label">Cargo</span>
            <input
              className="input"
              value={form.cargo}
              onChange={(e) => setForm({ ...form, cargo: e.target.value })}
            />
          </label>
          <ImageUploader
            value={form.foto_url}
            onChange={(url) => setForm({ ...form, foto_url: url })}
            folder="directiva"
            label="Foto"
          />
          <label className="block">
            <span className="label">Descripción</span>
            <textarea
              className="input"
              rows={4}
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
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
          {error && <p className="alert-error">{error}</p>}
        </div>
      </Modal>
    </div>
  )
}
