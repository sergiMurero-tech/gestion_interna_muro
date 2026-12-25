import { avisar } from '../../components/Dialogos'
import { Avatar, Encabezado, Fila, Lista } from '../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { isValidDni, normalizeDni } from '../../lib/dni'
import type { Equipo, EntrenadorEquipo, Profile, Rol } from '../../types/db'
import Spinner from '../../components/Spinner'
import Modal from '../../components/Modal'

export default function AdminCoachesPage() {
  const { profile: me, createCoach } = useAuth()
  const [people, setPeople] = useState<Profile[]>([])
  const [teams, setTeams] = useState<Equipo[]>([])
  const [assigns, setAssigns] = useState<EntrenadorEquipo[]>([])
  const [loading, setLoading] = useState(true)

  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<Profile | null>(null)
  const [selectedTeams, setSelectedTeams] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  // Alta de nuevo entrenador.
  const [newOpen, setNewOpen] = useState(false)
  const [newDni, setNewDni] = useState('')
  const [newNombre, setNewNombre] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  async function load() {
    const [{ data: p }, { data: t }, { data: a }] = await Promise.all([
      supabase.from('profiles').select('*').neq('rol', 'familia').order('nombre'),
      supabase.from('equipos').select('*').order('nombre'),
      supabase.from('entrenador_equipos').select('*'),
    ])
    setPeople(p ?? [])
    setTeams(t ?? [])
    setAssigns(a ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function setRole(p: Profile, rol: Rol) {
    const { error } = await supabase.from('profiles').update({ rol }).eq('id', p.id)
    if (error) return avisar(error.message)
    load()
  }

  async function setActive(p: Profile, activo: boolean) {
    const { error } = await supabase.from('profiles').update({ activo }).eq('id', p.id)
    if (error) return avisar(error.message)
    load()
  }

  function openNew() {
    setNewDni('')
    setNewNombre('')
    setCreateError(null)
    setNewOpen(true)
  }

  async function createNewCoach() {
    setCreateError(null)
    if (!isValidDni(newDni)) {
      setCreateError('El DNI debe tener 9 caracteres (8 cifras + letra, o NIE).')
      return
    }
    if (!newNombre.trim()) {
      setCreateError('Indica el nombre del entrenador.')
      return
    }
    setCreating(true)
    const { error } = await createCoach(newDni, newNombre.trim())
    setCreating(false)
    if (error) {
      setCreateError(error)
      return
    }
    setNewOpen(false)
    setLoading(true)
    await load()
  }

  function openAssign(p: Profile) {
    setTarget(p)
    setSelectedTeams(new Set(assigns.filter((a) => a.entrenador_id === p.id).map((a) => a.equipo_id)))
    setOpen(true)
  }

  async function saveAssign() {
    if (!target) return
    setSaving(true)
    const current = new Set(assigns.filter((a) => a.entrenador_id === target.id).map((a) => a.equipo_id))
    const toAdd = [...selectedTeams].filter((id) => !current.has(id))
    const toRemove = [...current].filter((id) => !selectedTeams.has(id))

    if (toAdd.length) {
      const { error } = await supabase
        .from('entrenador_equipos')
        .insert(toAdd.map((equipo_id) => ({ entrenador_id: target.id, equipo_id })))
      if (error) {
        setSaving(false)
        return avisar(error.message)
      }
    }
    for (const equipo_id of toRemove) {
      const { error } = await supabase
        .from('entrenador_equipos')
        .delete()
        .eq('entrenador_id', target.id)
        .eq('equipo_id', equipo_id)
      if (error) {
        setSaving(false)
        return avisar(error.message)
      }
    }
    setSaving(false)
    setOpen(false)
    load()
  }

  if (loading) return <Spinner label="Cargando entrenadores…" />

  const teamCount = (id: string) => assigns.filter((a) => a.entrenador_id === id).length

  return (
    <div>
      <Encabezado titulo="Entrenadores" texto="Da de alta a cada persona con su nombre y su DNI: entrará escribiendo solo el DNI. Después asígnale sus equipos.">
        <button className="btn-primary" onClick={openNew}>+ Nuevo entrenador</button>
      </Encabezado>

      <Lista vacia={people.length === 0 && 'Todavía no hay nadie dado de alta.'}>
        {people.map((p) => {
          const nombre = p.nombre || p.email || 'Sin nombre'
          const yo = p.id === me?.id
          const equipos = teamCount(p.id)
          return (
            <Fila
              key={p.id}
              imagen={<Avatar nombre={nombre} />}
              titulo={nombre}
              etiquetas={<>
                {yo && <span className="etiqueta-oro">Tu cuenta</span>}
                {!p.activo && <span className="etiqueta-gris">Desactivada</span>}
              </>}
              detalle={p.rol === 'admin' ? p.email
                : `DNI ${p.dni ?? '—'} · ${p.rol === 'coordinador' ? 've todos los equipos' : equipos === 0 ? 'sin equipos' : equipos === 1 ? '1 equipo' : `${equipos} equipos`}`}
            >
              {p.rol === 'entrenador' && <button className="btn-secondary" onClick={() => openAssign(p)}>Asignar equipos</button>}
              <select aria-label={`Función de ${nombre}`} className="input !w-44" value={p.rol} disabled={yo} onChange={(e) => setRole(p, e.target.value as Rol)}>
                <option value="entrenador">Entrenador</option>
                <option value="coordinador">Coordinador</option>
                <option value="admin">Administrador</option>
              </select>
              <button className="btn-secondary" disabled={yo} onClick={() => setActive(p, !p.activo)}>{p.activo ? 'Desactivar' : 'Activar'}</button>
            </Fila>
          )
        })}
      </Lista>

      <Modal
        open={open}
        title={`Equipos de ${target?.nombre || target?.email || ''}`}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={saveAssign} disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      >
        <div className="space-y-1">
          {teams.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">No hay equipos.</p>}
          {teams.map((t) => (
            <label key={t.id} className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 rounded-xl px-3 hover:bg-zinc-500/10">
              <input
                type="checkbox"
                checked={selectedTeams.has(t.id)}
                onChange={(e) => {
                  const next = new Set(selectedTeams)
                  if (e.target.checked) next.add(t.id)
                  else next.delete(t.id)
                  setSelectedTeams(next)
                }}
              />
              <span>{t.nombre} <span className="text-zinc-600 dark:text-zinc-400">· {t.categoria}</span></span>
            </label>
          ))}
        </div>
      </Modal>

      <Modal
        open={newOpen}
        title="Nuevo entrenador"
        onClose={() => setNewOpen(false)}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setNewOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={createNewCoach} disabled={creating}>
              {creating ? 'Creando…' : 'Dar de alta'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="label">DNI</span>
            <input
              className="input uppercase"
              placeholder="12345678Z"
              value={newDni}
              onChange={(e) => setNewDni(e.target.value)}
            />
            <span className="ayuda">
              {newDni ? `Entrará con el DNI: ${normalizeDni(newDni)}` : 'Con este DNI accederá a la app (sin contraseña).'}
            </span>
          </label>
          <label className="block">
            <span className="label">Nombre completo</span>
            <input className="input" value={newNombre} onChange={(e) => setNewNombre(e.target.value)} />
          </label>
          {createError && <p className="alert-error">{createError}</p>}
        </div>
      </Modal>
    </div>
  )
}
