import { avisar, confirmar } from '../../components/Dialogos'
import { Avatar, BotonEliminar, Fila, Lista } from '../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { CuerpoTecnico, Equipo } from '../../types/db'
import Modal from '../../components/Modal'
import ImageUploader from '../../components/admin/ImageUploader'

interface Props {
  team: Equipo
  onClose: () => void
}

const EMPTY = { nombre: '', cargo: '', foto_url: null as string | null, orden: 0 }

export default function TeamStaffModal({ team, onClose }: Props) {
  const [staff, setStaff] = useState<CuerpoTecnico[]>([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function load() {
    const { data } = await supabase
      .from('cuerpo_tecnico')
      .select('*')
      .eq('equipo_id', team.id)
      .order('orden')
    setStaff((data ?? []) as CuerpoTecnico[])
  }

  useEffect(() => {
    load()
  }, [team.id])

  function reset() {
    setForm(EMPTY)
    setEditingId(null)
  }

  async function save() {
    if (!form.nombre.trim()) return
    setSaving(true)
    const payload = {
      equipo_id: team.id,
      nombre: form.nombre.trim(),
      cargo: form.cargo.trim(),
      foto_url: form.foto_url,
      orden: form.orden,
    }
    const { error } = editingId
      ? await supabase.from('cuerpo_tecnico').update(payload).eq('id', editingId)
      : await supabase.from('cuerpo_tecnico').insert(payload)
    setSaving(false)
    if (error) return avisar(error.message)
    reset()
    await load()
  }

  async function remove(id: string) {
    if (!(await confirmar('¿Eliminar a esta persona del cuerpo técnico?', { boton: 'Eliminar', peligro: true }))) return
    const { error } = await supabase.from('cuerpo_tecnico').delete().eq('id', id)
    if (error) return avisar(error.message)
    await load()
  }

  return (
    <Modal open title={`Cuerpo técnico · ${team.nombre}`} onClose={onClose}>
      <div className="space-y-4">
        <Lista vacia={staff.length === 0 && 'Aún no hay nadie.'}>
          {staff.map((m) => (
            <Fila compacta key={m.id} imagen={<Avatar src={m.foto_url} nombre={m.nombre} />} titulo={m.nombre} detalle={m.cargo}>
              <button
                className="btn-secondary"
                onClick={() => {
                  setEditingId(m.id)
                  setForm({ nombre: m.nombre, cargo: m.cargo, foto_url: m.foto_url, orden: m.orden })
                }}
              >
                Editar
              </button>
              <BotonEliminar que={m.nombre} onClick={() => remove(m.id)} />
            </Fila>
          ))}
        </Lista>

        <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <h3 className="text-lg font-bold">{editingId ? 'Editar' : 'Añadir a alguien'}</h3>
          <label className="block">
            <span className="label">Nombre</span>
            <input className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Cargo</span>
            <input
              className="input"
              placeholder="Entrenador, 2º entrenador, delegado…"
              value={form.cargo}
              onChange={(e) => setForm({ ...form, cargo: e.target.value })}
            />
          </label>
          <ImageUploader
            label="Foto (opcional)"
            value={form.foto_url}
            onChange={(url) => setForm({ ...form, foto_url: url })}
            folder="cuerpo-tecnico"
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
          <div className="flex gap-2">
            <button className="btn-primary" onClick={save} disabled={saving || !form.nombre.trim()}>
              {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Añadir'}
            </button>
            {editingId && (
              <button className="btn-secondary" onClick={reset}>
                Cancelar edición
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
