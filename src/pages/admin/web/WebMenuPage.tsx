import { avisar, confirmar } from '../../../components/Dialogos'
import { BotonEliminar, Encabezado, Fila, Lista } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MenuItem, MenuTipo } from '../../../types/db'
import Spinner from '../../../components/Spinner'
import Modal from '../../../components/Modal'

interface FormState {
  label: string
  tipo: MenuTipo
  destino: string
  parent_id: string | null
  orden: number
  visible: boolean
}

const empty: FormState = { label: '', tipo: 'ruta', destino: '', parent_id: null, orden: 0, visible: true }

const tipoHelp: Record<MenuTipo, string> = {
  ruta: 'ruta interna p.ej. /club/historia',
  externa: 'URL completa https://…',
  pagina: 'slug de una página CMS',
}

export default function WebMenuPage() {
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const { data } = await supabase.from('menu_items').select('*').order('orden', { ascending: true })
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

  function openEdit(m: MenuItem) {
    setEditId(m.id)
    setForm({
      label: m.label,
      tipo: m.tipo,
      destino: m.destino ?? '',
      parent_id: m.parent_id,
      orden: m.orden ?? 0,
      visible: m.visible,
    })
    setError(null)
    setOpen(true)
  }

  async function save() {
    setError(null)
    if (!form.label.trim()) {
      setError('Indica la etiqueta.')
      return
    }
    setSaving(true)
    const payload = {
      label: form.label.trim(),
      tipo: form.tipo,
      destino: form.destino.trim(),
      parent_id: form.parent_id,
      orden: form.orden,
      visible: form.visible,
    }
    let err
    if (editId) {
      ;({ error: err } = await supabase.from('menu_items').update(payload).eq('id', editId))
    } else {
      ;({ error: err } = await supabase.from('menu_items').insert(payload))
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

  async function remove(m: MenuItem) {
    const isParent = items.some((i) => i.parent_id === m.id)
    const detalle = isParent ? 'También se quitarán los apartados que tiene dentro.' : undefined
    if (!(await confirmar(`¿Quitar «${m.label}» del menú?`, { detalle, boton: 'Quitar', peligro: true }))) return
    const { error: err } = await supabase.from('menu_items').delete().eq('id', m.id)
    if (err) return avisar(err.message)
    load()
  }

  if (loading) return <Spinner label="Cargando menú…" />

  const parents = items.filter((i) => i.parent_id === null)
  const childrenOf = (id: string) => items.filter((i) => i.parent_id === id)
  const parentOptions = parents.filter((p) => p.id !== editId)

  function renderRow(m: MenuItem, indented: boolean) {
    return (
      <Fila
        key={m.id}
            compacta
        className={indented ? '!pl-10 sm:!pl-14' : ''}
        titulo={m.label}
        etiquetas={!m.visible && <span className="etiqueta-gris">Oculto</span>}
        detalle={m.destino}
      >
        <button className="btn-secondary" onClick={() => openEdit(m)}>Editar</button>
        <BotonEliminar que={m.label} onClick={() => remove(m)} />
      </Fila>
    )
  }

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Menú" texto="Los apartados de la cabecera de la web.">
        <button className="btn-primary" onClick={openNew}>+ Nuevo apartado</button>
      </Encabezado>

      <Lista vacia={items.length === 0 && 'El menú está vacío.'}>
        {parents.flatMap((p) => [renderRow(p, false), ...childrenOf(p.id).map((c) => renderRow(c, true))])}
      </Lista>

      <Modal
        open={open}
        title={editId ? 'Editar apartado' : 'Nuevo apartado'}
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
            <span className="label">Nombre del apartado</span>
            <input
              className="input"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Lleva a</span>
            <select
              className="input"
              value={form.tipo}
              onChange={(e) => setForm({ ...form, tipo: e.target.value as MenuTipo })}
            >
              <option value="ruta">Una sección de esta web</option>
              <option value="externa">Otra web</option>
              <option value="pagina">Una página creada en «Páginas»</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Destino</span>
            <input
              className="input"
              value={form.destino}
              onChange={(e) => setForm({ ...form, destino: e.target.value })}
            />
            <span className="ayuda">{tipoHelp[form.tipo]}</span>
          </label>
          <label className="block">
            <span className="label">Dentro de</span>
            <select
              className="input"
              value={form.parent_id ?? ''}
              onChange={(e) => setForm({ ...form, parent_id: e.target.value || null })}
            >
              <option value="">Ninguno: sale en la cabecera</option>
              {parentOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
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
