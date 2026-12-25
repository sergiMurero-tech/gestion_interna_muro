import { avisar, confirmar } from '../../components/Dialogos'
import { normaliza } from '../../lib/inscripciones'
import { Avatar, BotonEliminar, Encabezado, Fila, Lista } from '../../components/admin/ui'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { removeLicenseFile } from '../../lib/storage'
import type { Equipo, Jugador } from '../../types/db'
import Spinner from '../../components/Spinner'
import Modal from '../../components/Modal'
import ImageUploader from '../../components/admin/ImageUploader'

const EMPTY = {
  nombre_completo: '',
  equipo_id: '',
  temporada: '',
  activo: true,
  foto_url: null as string | null,
  dorsal: '' as string,
}

export default function AdminPlayersPage() {
  const [players, setPlayers] = useState<Jugador[]>([])
  const [teams, setTeams] = useState<Equipo[]>([])
  const [loading, setLoading] = useState(true)
  const [filterTeam, setFilterTeam] = useState('')
  const [busca, setBusca] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Jugador | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const [{ data: p }, { data: t }] = await Promise.all([
      supabase.from('jugadores').select('*').order('nombre_completo'),
      supabase.from('equipos').select('*').order('nombre'),
    ])
    setPlayers(p ?? [])
    setTeams(t ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.nombre ?? '—'

  const visible = useMemo(
    () => players.filter((p) => (!filterTeam || p.equipo_id === filterTeam) && normaliza(p.nombre_completo).includes(normaliza(busca))),
    [players, filterTeam, busca],
  )

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY, equipo_id: filterTeam })
    setError(null)
    setOpen(true)
  }

  function openEdit(p: Jugador) {
    setEditing(p)
    setForm({
      nombre_completo: p.nombre_completo,
      equipo_id: p.equipo_id ?? '',
      temporada: p.temporada,
      activo: p.activo,
      foto_url: p.foto_url ?? null,
      dorsal: p.dorsal != null ? String(p.dorsal) : '',
    })
    setError(null)
    setOpen(true)
  }

  async function save() {
    setSaving(true)
    setError(null)
    const team = teams.find((t) => t.id === form.equipo_id)
    const payload = {
      nombre_completo: form.nombre_completo.trim(),
      equipo_id: form.equipo_id || null,
      temporada: form.temporada.trim() || team?.temporada || '',
      activo: form.activo,
      foto_url: form.foto_url,
      dorsal: form.dorsal.trim() === '' ? null : Number(form.dorsal),
    }
    const { error } = editing
      ? await supabase.from('jugadores').update(payload).eq('id', editing.id)
      : await supabase.from('jugadores').insert(payload)
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setOpen(false)
    setLoading(true)
    await load()
  }

  async function remove(p: Jugador) {
    const detalle = 'Se borrará también su licencia y desaparecerá de los listados. No se puede deshacer.'
    if (!(await confirmar(`¿Eliminar a ${p.nombre_completo}?`, { detalle, boton: 'Eliminar', peligro: true }))) return
    // Borra primero el PDF de la licencia (si existe) para no dejar ficheros huérfanos.
    const { data: lic } = await supabase
      .from('licencias')
      .select('url_archivo')
      .eq('jugador_id', p.id)
      .maybeSingle()
    if (lic?.url_archivo) await removeLicenseFile(lic.url_archivo)

    const { error } = await supabase.from('jugadores').delete().eq('id', p.id)
    if (error) {
      avisar(error.message)
      return
    }
    setLoading(true)
    await load()
  }

  if (loading) return <Spinner label="Cargando jugadores…" />

  return (
    <div>
      <Encabezado titulo="Jugadores">
        <button className="btn-primary" onClick={openNew}>+ Nuevo jugador</button>
      </Encabezado>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_2fr]">
        <select aria-label="Equipo" className="input" value={filterTeam} onChange={(e) => setFilterTeam(e.target.value)}>
          <option value="">Todos los equipos</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <input type="search" aria-label="Buscar" className="input" placeholder="Buscar por nombre" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {visible.length > 0 && <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-400">{visible.length === 1 ? '1 jugador' : `${visible.length} jugadores`}</p>}

      <Lista vacia={visible.length === 0 && (players.length === 0 ? 'Todavía no hay jugadores.' : 'Nadie coincide con la búsqueda.')}>
        {visible.map((p) => (
          <Fila
            key={p.id}
            compacta
            imagen={<Avatar src={p.foto_url} nombre={p.nombre_completo} />}
            titulo={p.nombre_completo}
            etiquetas={!p.activo && <span className="etiqueta-gris">Inactivo</span>}
            detalle={[p.equipo_id ? teamName(p.equipo_id) : 'Sin equipo', p.temporada, p.dorsal != null && `Dorsal ${p.dorsal}`].filter(Boolean).join(' · ')}
          >
            <button className="btn-secondary" onClick={() => openEdit(p)}>Editar</button>
            <BotonEliminar que={p.nombre_completo} onClick={() => remove(p)} />
          </Fila>
        ))}
      </Lista>

      <Modal
        open={open}
        title={editing ? 'Editar jugador' : 'Nuevo jugador'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={save} disabled={saving || !form.nombre_completo.trim()}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="label">Nombre completo</span>
            <input
              className="input"
              value={form.nombre_completo}
              onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Equipo</span>
            <select className="input" value={form.equipo_id} onChange={(e) => setForm({ ...form, equipo_id: e.target.value })}>
              <option value="">— Sin equipo —</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">Temporada</span>
              <input
                className="input"
                placeholder="La del equipo"
                value={form.temporada}
                onChange={(e) => setForm({ ...form, temporada: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="label">Dorsal (opcional)</span>
              <input
                type="number"
                className="input"
                value={form.dorsal}
                onChange={(e) => setForm({ ...form, dorsal: e.target.value })}
              />
            </label>
          </div>
          <ImageUploader
            label="Foto del jugador (opcional)"
            value={form.foto_url}
            onChange={(url) => setForm({ ...form, foto_url: url })}
            folder="jugadores"
          />
          <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3">
            <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />
            Jugador activo
          </label>
          {error && <p className="alert-error">{error}</p>}
        </div>
      </Modal>
    </div>
  )
}
