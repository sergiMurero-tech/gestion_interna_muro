import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { supabase } from '../../lib/supabase'
import { categoriaOrientativa, esMenor } from '../../lib/inscripciones'
import type { ContactoFamiliar, Inscripcion, Temporada } from '../../types/db'

interface Props {
  temporada: Temporada
  /** Solicitud que se corrige, o null si es nueva. */
  inscripcion: Inscripcion | null
  /** Otra solicitud de la familia, para no volver a escribir dirección y contactos. */
  plantilla: Inscripcion | null
  /** Solicitud de otra temporada que se renueva: rellena los datos del jugador. */
  renueva: Inscripcion | null
  email: string
  onDone: () => void
  onCancel: () => void
}

function Campo({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {!props.required && <span className="font-normal text-zinc-500 dark:text-zinc-400"> (opcional)</span>}
      </span>
      <input className="input" maxLength={100} {...props} />
    </label>
  )
}

const contactoVacio = (email = ''): ContactoFamiliar => ({
  nombre: '',
  relacion: '',
  documento: '',
  telefono: '',
  email,
})

export default function InscripcionForm({ temporada, inscripcion, plantilla, renueva, email, onDone, onCancel }: Props) {
  const jugador = inscripcion ?? renueva
  const familia = jugador ?? plantilla
  const [d, setD] = useState({
    nombre: jugador?.nombre ?? '',
    apellidos: jugador?.apellidos ?? '',
    fecha_nacimiento: jugador?.fecha_nacimiento ?? '',
    documento: jugador?.documento ?? '',
    direccion: familia?.direccion ?? '',
    codigo_postal: familia?.codigo_postal ?? '',
    localidad: familia?.localidad ?? '',
    comentarios: inscripcion?.comentarios ?? '',
  })
  const [contactos, setContactos] = useState<ContactoFamiliar[]>(familia?.contactos ?? [contactoVacio(email)])
  const [privacidad, setPrivacidad] = useState(false)
  const [imagen, setImagen] = useState<boolean | null>(inscripcion?.autoriza_imagen ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const campo = (k: keyof typeof d) => ({
    value: d[k],
    onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }),
  })
  const setContacto = (i: number, cambios: Partial<ContactoFamiliar>) =>
    setContactos((cs) => cs.map((c, k) => (k === i ? { ...c, ...cambios } : c)))

  const menor = esMenor(d.fecha_nacimiento)
  const categoria = d.fecha_nacimiento ? categoriaOrientativa(d.fecha_nacimiento, temporada.nombre) : ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    const { error: err } = await supabase.rpc('guardar_inscripcion', {
      p_id: inscripcion?.id ?? null,
      p_temporada: temporada.id,
      p_datos: { ...d, contactos },
      p_privacidad: privacidad,
      p_imagen: imagen,
    })
    setSaving(false)
    if (err) return setError(err.message)
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-bold">
        {inscripcion ? 'Corregir solicitud' : renueva ? 'Renovar' : 'Nueva solicitud'} · {temporada.nombre}
      </h1>
      {inscripcion?.estado === 'correccion' && inscripcion.mensaje_club && (
        <p className="alert-info whitespace-pre-line">El club te pide: {inscripcion.mensaje_club}</p>
      )}

      {renueva && (
        <p className="alert-info">
          Hemos copiado los datos de la última vez. Revísalos y cambia lo que haga falta. Las autorizaciones hay que marcarlas de nuevo.
        </p>
      )}

      <fieldset className="card p-5">
        <legend className="sr-only">Datos del jugador o jugadora</legend>
        <h2 className="mb-3 text-lg font-semibold">Jugador o jugadora</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Nombre" required {...campo('nombre')} />
          <Campo label="Apellidos" required {...campo('apellidos')} />
          <div>
            <Campo label="Fecha de nacimiento" type="date" required {...campo('fecha_nacimiento')} />
            {categoria && (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Categoría orientativa: {categoria}. La confirma el club.
              </p>
            )}
          </div>
          <Campo label="DNI o NIE" {...campo('documento')} maxLength={20} />
          <div className="sm:col-span-2">
            <Campo label="Dirección" required autoComplete="street-address" {...campo('direccion')} maxLength={200} />
          </div>
          <Campo
            label="Código postal"
            required
            inputMode="numeric"
            pattern="[0-9]{5}"
            title="5 cifras"
            autoComplete="postal-code"
            {...campo('codigo_postal')}
            maxLength={5}
          />
          <Campo label="Localidad" required {...campo('localidad')} />
        </div>
      </fieldset>

      {contactos.map((c, i) => (
        <fieldset key={i} className="card p-5">
          <legend className="sr-only">Contacto {i + 1}</legend>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {menor ? 'Padre, madre o tutor' : 'Contacto'} {contactos.length > 1 ? i + 1 : ''}
            </h2>
            {i > 0 && (
              <button type="button" className="text-sm text-red-600 hover:underline dark:text-red-400" onClick={() => setContactos(contactos.slice(0, 1))}>
                Quitar
              </button>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Nombre y apellidos" required value={c.nombre} onChange={(e) => setContacto(i, { nombre: e.target.value })} />
            <label className="block">
              <span className="label">Relación</span>
              <select className="input" required value={c.relacion} onChange={(e) => setContacto(i, { relacion: e.target.value })}>
                <option value="">Elige…</option>
                <option>Madre</option>
                <option>Padre</option>
                <option>Tutor/a legal</option>
                {!menor && <option>Yo mismo/a</option>}
                {!menor && <option>Otro</option>}
              </select>
            </label>
            <Campo label="DNI o NIE" required={menor} value={c.documento} maxLength={20} onChange={(e) => setContacto(i, { documento: e.target.value })} />
            <Campo
              label="Teléfono"
              type="tel"
              required
              pattern="\+?[0-9 ]{9,20}"
              title="Al menos 9 cifras, sin guiones"
              value={c.telefono}
              onChange={(e) => setContacto(i, { telefono: e.target.value })}
            />
            <div className="sm:col-span-2">
              <Campo label="Correo" type="email" required value={c.email} onChange={(e) => setContacto(i, { email: e.target.value })} />
            </div>
          </div>
        </fieldset>
      ))}
      {contactos.length < 2 && (
        <button type="button" className="btn-secondary" onClick={() => setContactos([...contactos, contactoVacio()])}>
          + Añadir segundo contacto
        </button>
      )}

      <div className="card p-5">
        <label className="block">
          <span className="label">Comentarios para el club (opcional)</span>
          <textarea className="input" rows={3} maxLength={1000} {...campo('comentarios')} />
        </label>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          No incluyas aquí información médica. Si hay algo que el club deba saber, coméntalo en persona.
        </p>
      </div>

      <div className="card space-y-5 p-5 text-sm">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Protección de datos</h2>
          <p className="max-h-48 overflow-y-auto whitespace-pre-line text-zinc-600 dark:text-zinc-300" tabIndex={0}>
            {temporada.texto_privacidad}
          </p>
          <label className="mt-3 flex items-start gap-2 font-medium">
            <input type="checkbox" required className="mt-0.5" checked={privacidad} onChange={(e) => setPrivacidad(e.target.checked)} />
            <span>
              He leído la información{menor ? ' y tengo la patria potestad o tutela del menor' : ''}.
            </span>
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Uso de la imagen</legend>
          <p className="whitespace-pre-line text-zinc-600 dark:text-zinc-300">{temporada.texto_imagen}</p>
          <div className="mt-3 flex gap-6 font-medium">
            <label className="flex items-center gap-2">
              <input type="radio" name="imagen" required checked={imagen === true} onChange={() => setImagen(true)} /> Sí, autorizo
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="imagen" required checked={imagen === false} onChange={() => setImagen(false)} /> No autorizo
            </label>
          </div>
        </fieldset>
      </div>

      {error && <p role="alert" className="alert-error">{error}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>
        <button className="btn-primary" disabled={saving}>{saving ? 'Enviando…' : 'Enviar solicitud'}</button>
      </div>
    </form>
  )
}
