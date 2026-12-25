import { avisar, confirmar } from '../../components/Dialogos'
import { Avatar, BotonEliminar, Encabezado, Fila, Lista } from '../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Equipo, Profile } from '../../types/db'
import Spinner from '../../components/Spinner'
import Modal from '../../components/Modal'
import ImageUploader from '../../components/admin/ImageUploader'
import TeamStaffModal from './TeamStaffModal'

const EMPTY = {
  nombre: '',
  categoria: '',
  temporada: '',
  entrenador_id: '',
  activo: true,
  foto_url: null as string | null,
  descripcion: '',
}

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<Equipo[]>([])
  const [coaches, setCoaches] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Equipo | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [staffTeam, setStaffTeam] = useState<Equipo | null>(null)

  async function load() {
    const [{ data: t }, { data: c }] = await Promise.all([
      supabase.from('equipos').select('*').order('nombre'),
      supabase.from('profiles').select('*').eq('rol', 'entrenador').eq('activo', true).order('nombre'),
    ])
    setTeams(t ?? [])
    setCoaches(c ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  function openNew() {
    setEditing(null)
    setForm(EMPTY)
    setError(null)
    setOpen(true)
  }

  function openEdit(t: Equipo) {
    setEditing(t)
    setForm({
      nombre: t.nombre,
      categoria: t.categoria,
      temporada: t.temporada,
      entrenador_id: t.entrenador_id ?? '',
      activo: t.activo,
      foto_url: t.foto_url ?? null,
      descripcion: t.descripcion ?? '',
    })
    setError(null)
    setOpen(true)
  }

  async function save() {
    setSaving(true)
    setError(null)
    const payload = {
      nombre: form.nombre.trim(),
      categoria: form.categoria.trim(),
      temporada: form.temporada.trim(),
      entrenador_id: form.entrenador_id || null,
      activo: form.activo,
      foto_url: form.foto_url,
      descripcion: form.descripcion.trim(),
    }
    const { error } = editing
      ? await supabase.from('equipos').update(payload).eq('id', editing.id)
      : await supabase.from('equipos').insert(payload)
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setOpen(false)
    setLoading(true)
    await load()
  }

  async function remove(t: Equipo) {
    if (!(await confirmar(`¿Eliminar el equipo ${t.nombre}?`, { detalle: 'Sus jugadores quedarán sin equipo asignado.', boton: 'Eliminar', peligro: true }))) return
    const { error } = await supabase.from('equipos').delete().eq('id', t.id)
    if (error) {
      avisar(error.message)
      return
    }
    setLoading(true)
    await load()
  }

  if (loading) return <Spinner label="Cargando equipos…" />

  const coachName = (id: string | null) => coaches.find((c) => c.id === id)?.nombre ?? '—'

  return (
    <div>
      <Encabezado titulo="Editar equipos">
        <button className="btn-primary" onClick={openNew}>+ Nuevo equipo</button>
      </Encabezado>

      <Lista vacia={teams.length === 0 && 'Todavía no hay equipos.'}>
        {teams.map((t) => (
          <Fila
            key={t.id}
            imagen={<Avatar src={t.foto_url} nombre={t.nombre} />}
            titulo={t.nombre}
            etiquetas={!t.activo && <span className="etiqueta-gris">Inactivo</span>}
            detalle={[t.categoria, t.temporada, t.entrenador_id ? `Entrena ${coachName(t.entrenador_id)}` : 'Sin entrenador'].filter(Boolean).join(' · ')}
          >
            <button className="btn-secondary" onClick={() => setStaffTeam(t)}>Cuerpo técnico</button>
            <button className="btn-secondary" onClick={() => openEdit(t)}>Editar</button>
            <BotonEliminar que={t.nombre} onClick={() => remove(t)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editing ? 'Editar equipo' : 'Nuevo equipo'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={save} disabled={saving || !form.nombre.trim()}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="label">Nombre</span>
            <input className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Categoría</span>
            <input className="input" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Temporada</span>
            <input
              className="input"
              placeholder="2025/2026"
              value={form.temporada}
              onChange={(e) => setForm({ ...form, temporada: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Entrenador principal</span>
            <select
              className="input"
              value={form.entrenador_id}
              onChange={(e) => setForm({ ...form, entrenador_id: e.target.value })}
            >
              <option value="">— Sin asignar —</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre || c.email}
                </option>
              ))}
            </select>
          </label>
          <ImageUploader
            label="Foto del equipo (opcional)"
            value={form.foto_url}
            onChange={(url) => setForm({ ...form, foto_url: url })}
            folder="equipos"
          />
          <label className="block">
            <span className="label">Descripción (opcional)</span>
            <textarea
              className="input"
              rows={3}
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            />
          </label>
          <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3">
            <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />
            Equipo activo
          </label>
          {error && <p className="alert-error">{error}</p>}
        </div>
      </Modal>

      {staffTeam && <TeamStaffModal team={staffTeam} onClose={() => setStaffTeam(null)} />}
    </div>
  )
}
