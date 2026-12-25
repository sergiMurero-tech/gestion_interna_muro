import { Encabezado } from '../../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { ContactoInfo, EstadioInfo } from '../../../types/db'
import Spinner from '../../../components/Spinner'
import GalleryUploader from '../../../components/admin/GalleryUploader'
import RichTextEditor from '../../../components/admin/RichTextEditor'

export default function WebConfigPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  const [inscripcionesUrl, setInscripcionesUrl] = useState('')
  const [propias, setPropias] = useState(false)
  const [contacto, setContacto] = useState<ContactoInfo>({ redes: {} })
  const [estadio, setEstadio] = useState<EstadioInfo>({ fotos: [] })

  async function load() {
    const { data } = await supabase.from('site_config').select('*').eq('id', 1).maybeSingle()
    if (data) {
      setInscripcionesUrl(data.inscripciones_url ?? '')
      setPropias(!!data.inscripciones_propias)
      const c = data.contacto ?? {}
      setContacto({ ...c, redes: { ...(c.redes ?? {}) } })
      const e = data.estadio ?? {}
      setEstadio({ ...e, fotos: e.fotos ?? [] })
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function save() {
    setError(null)
    setOk(false)
    setSaving(true)
    const { error: err } = await supabase
      .from('site_config')
      .update({ inscripciones_url: inscripcionesUrl, inscripciones_propias: propias, contacto, estadio })
      .eq('id', 1)
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    setOk(true)
  }

  function setRed(key: keyof NonNullable<ContactoInfo['redes']>, value: string) {
    setContacto((c) => ({ ...c, redes: { ...c.redes, [key]: value } }))
  }

  if (loading) return <Spinner label="Cargando configuración…" />

  return (
    <div>
      <Encabezado volver={{ to: '/gestion/web', texto: 'Página web' }} titulo="Configuración">
        <button className="btn-primary" onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </Encabezado>

      {ok && <p className="alert-ok mb-4" role="status">Guardado. Ya se ve en la web.</p>}
      {error && <p className="alert-error mb-4">{error}</p>}

      <div className="max-w-3xl space-y-6">
        <section className="card space-y-4 p-5 sm:p-7">
          <h2 className="text-lg font-bold">Inscripciones</h2>
          <label className="block">
            <span className="label">Enlace a las inscripciones</span>
            <input
              className="input"
              placeholder="https://…"
              value={inscripcionesUrl}
              onChange={(e) => setInscripcionesUrl(e.target.value)}
              disabled={propias}
            />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={propias}
              onChange={(e) => setPropias(e.target.checked)}
            />
            <span>
              Usar las inscripciones de esta web en lugar del enlace de arriba. Antes de marcarlo puedes probarlas en <code>/inscripciones/familias</code>.
            </span>
          </label>
        </section>

        <section className="card space-y-4 p-5 sm:p-7">
          <h2 className="text-lg font-bold">Contacto</h2>
          <label className="block">
            <span className="label">Dirección</span>
            <input
              className="input"
              value={contacto.direccion ?? ''}
              onChange={(e) => setContacto({ ...contacto, direccion: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Teléfono</span>
            <input
              className="input"
              value={contacto.telefono ?? ''}
              onChange={(e) => setContacto({ ...contacto, telefono: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Correo</span>
            <input
              className="input"
              value={contacto.email ?? ''}
              onChange={(e) => setContacto({ ...contacto, email: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Facebook</span>
            <input className="input" value={contacto.redes?.facebook ?? ''} onChange={(e) => setRed('facebook', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Instagram</span>
            <input className="input" value={contacto.redes?.instagram ?? ''} onChange={(e) => setRed('instagram', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">X (Twitter)</span>
            <input className="input" value={contacto.redes?.x ?? ''} onChange={(e) => setRed('x', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">YouTube</span>
            <input className="input" value={contacto.redes?.youtube ?? ''} onChange={(e) => setRed('youtube', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Mapa</span>
            <textarea
              className="input"
              rows={4}
              placeholder="<iframe …>"
              value={contacto.mapa_embed ?? ''}
              onChange={(e) => setContacto({ ...contacto, mapa_embed: e.target.value })}
            />
            <span className="ayuda">
              En Google Maps: Compartir → Insertar un mapa → Copiar HTML, y pégalo aquí. Con un enlace normal se verá un botón en lugar del mapa.
            </span>
          </label>
        </section>

        <section className="card space-y-4 p-5 sm:p-7">
          <h2 className="text-lg font-bold">Estadio</h2>
          <label className="block">
            <span className="label">Nombre</span>
            <input
              className="input"
              value={estadio.nombre ?? ''}
              onChange={(e) => setEstadio({ ...estadio, nombre: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">Dirección</span>
            <input
              className="input"
              value={estadio.direccion ?? ''}
              onChange={(e) => setEstadio({ ...estadio, direccion: e.target.value })}
            />
          </label>
          <RichTextEditor
            label="Información"
            value={estadio.info ?? ''}
            onChange={(html) => setEstadio({ ...estadio, info: html })}
          />
          <GalleryUploader
            value={estadio.fotos ?? []}
            onChange={(urls) => setEstadio({ ...estadio, fotos: urls })}
            folder="estadio"
            label="Fotos del estadio"
          />
        </section>
      </div>
    </div>
  )
}
