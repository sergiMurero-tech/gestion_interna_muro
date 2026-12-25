import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import { categoriaOrientativa, esMenor, normaliza } from '../../lib/inscripciones'
import type { ContactoFamiliar, Inscripcion, Temporada, TemporadaPagos } from '../../types/db'

interface Props {
  temporada: Temporada
  /** Solicitud que se corrige, o null si es nueva. */
  inscripcion: Inscripcion | null
  /** Otra solicitud de la familia, para no volver a escribir dirección y contactos. */
  plantilla: Inscripcion | null
  /** Solicitud de otra temporada que se renueva: rellena los datos del jugador. */
  renueva: Inscripcion | null
  email: string
  /** Cómo se paga la temporada, para avisarlo antes de enviar. Null al corregir. */
  pagos: TemporadaPagos | null
  onDone: () => void
  onCancel: () => void
}

function Campo({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useIdioma()
  return (
    <label className="block">
      <span className="label">
        {label}
        {!props.required && <span className="font-normal text-zinc-500 dark:text-zinc-400"> {t('(opcional)')}</span>}
      </span>
      <input className="input" maxLength={100} {...props} />
    </label>
  )
}

/** El texto en el idioma de la familia, con el original en castellano siempre a mano. */
function TextoLegal({ original, traduccion }: { original: string; traduccion?: string }) {
  const { lang, t } = useIdioma()
  const clase = 'max-h-48 overflow-y-auto whitespace-pre-line text-zinc-600 dark:text-zinc-300'
  if (lang === 'es') return <p className={clase} tabIndex={0}>{original}</p>
  if (!traduccion?.trim()) {
    return (
      <>
        <p className="alert-info mb-2">{t('Este texto solo está disponible en castellano.')}</p>
        <p lang="es" className={clase} tabIndex={0}>{original}</p>
      </>
    )
  }
  return (
    <>
      <p className={clase} tabIndex={0}>{traduccion}</p>
      <details className="mt-2">
        <summary className="cursor-pointer underline">{t('Ver el texto en castellano')}</summary>
        <p lang="es" className={`mt-1 ${clase}`} tabIndex={0}>{original}</p>
      </details>
    </>
  )
}

const contactoVacio = (email = ''): ContactoFamiliar => ({
  nombre: '',
  relacion: '',
  documento: '',
  telefono: '',
  email,
})

export default function InscripcionForm({ temporada, inscripcion, plantilla, renueva, email, pagos, onDone, onCancel }: Props) {
  const { lang, t, tr, dinero } = useIdioma()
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

  const legal = lang === 'es' ? undefined : temporada.traducciones?.[lang]
  const menor = esMenor(d.fecha_nacimiento)
  const categoria = d.fecha_nacimiento ? categoriaOrientativa(d.fecha_nacimiento, temporada.nombre) : ''
  // La reserva solo se pide si la categoría tiene cuota (Amateur, por ejemplo, no).
  const avisarPago = pagos?.tarjeta_activa && pagos.reserva > 0 && categoria
    && pagos.cuotas.some((c) => ['', normaliza(categoria)].includes(normaliza(c.categoria)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    const { error: err } = await supabase.rpc('guardar_inscripcion_idioma', {
      p_id: inscripcion?.id ?? null,
      p_temporada: temporada.id,
      p_datos: { ...d, contactos },
      p_privacidad: privacidad,
      p_imagen: imagen,
      p_idioma: lang,
    })
    setSaving(false)
    if (err) return setError(err.message)
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="title">
        {t(inscripcion ? 'Corregir solicitud' : renueva ? 'Renovar' : 'Nueva solicitud')} · {temporada.nombre}
      </h1>
      {inscripcion?.estado === 'correccion' && inscripcion.mensaje_club && (
        <p className="alert-info whitespace-pre-line">{t('El club te pide:')} {inscripcion.mensaje_club}</p>
      )}

      {renueva && (
        <p className="alert-info">
          {t('Hemos copiado los datos de la última vez. Revísalos y cambia lo que haga falta. Las autorizaciones hay que marcarlas de nuevo.')}
        </p>
      )}

      <fieldset className="card p-5 sm:p-7">
        <legend className="sr-only">{t('Jugador o jugadora')}</legend>
        <h2 className="mb-3 text-lg font-bold">{t('Jugador o jugadora')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label={t('Nombre')} required {...campo('nombre')} />
          <Campo label={t('Apellidos')} required {...campo('apellidos')} />
          <div>
            <Campo label={t('Fecha de nacimiento')} type="date" required {...campo('fecha_nacimiento')} />
            {categoria && (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t('Categoría orientativa: {categoria}. La confirma el club.', { categoria: tr(categoria) })}
              </p>
            )}
          </div>
          <Campo label={t('DNI o NIE')} {...campo('documento')} maxLength={20} />
          <div className="sm:col-span-2">
            <Campo label={t('Dirección')} required autoComplete="street-address" {...campo('direccion')} maxLength={200} />
          </div>
          <Campo
            label={t('Código postal')}
            required
            inputMode="numeric"
            pattern="[0-9]{5}"
            title={t('5 cifras')}
            autoComplete="postal-code"
            {...campo('codigo_postal')}
            maxLength={5}
          />
          <Campo label={t('Localidad')} required {...campo('localidad')} />
        </div>
      </fieldset>

      {contactos.map((c, i) => (
        <fieldset key={i} className="card p-5 sm:p-7">
          <legend className="sr-only">{t('Contacto')} {i + 1}</legend>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">
              {t(menor ? 'Padre, madre o tutor' : 'Contacto')} {contactos.length > 1 ? i + 1 : ''}
            </h2>
            {i > 0 && (
              <button type="button" className="text-sm text-red-600 hover:underline dark:text-red-400" onClick={() => setContactos(contactos.slice(0, 1))}>
                {t('Quitar')}
              </button>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label={t('Nombre y apellidos')} required value={c.nombre} onChange={(e) => setContacto(i, { nombre: e.target.value })} />
            <label className="block">
              <span className="label">{t('Relación')}</span>
              <select className="input" required value={c.relacion} onChange={(e) => setContacto(i, { relacion: e.target.value })}>
                <option value="">{t('Elige…')}</option>
                <option value="Madre">{t('Madre')}</option>
                <option value="Padre">{t('Padre')}</option>
                <option value="Tutor/a legal">{t('Tutor/a legal')}</option>
                {!menor && <option value="Yo mismo/a">{t('Yo mismo/a')}</option>}
                {!menor && <option value="Otro">{t('Otro')}</option>}
              </select>
            </label>
            <Campo label={t('DNI o NIE')} required={menor} value={c.documento} maxLength={20} onChange={(e) => setContacto(i, { documento: e.target.value })} />
            <Campo
              label={t('Teléfono')}
              type="tel"
              required
              pattern="\+?[0-9 ]{9,20}"
              title={t('Al menos 9 cifras, sin guiones')}
              value={c.telefono}
              onChange={(e) => setContacto(i, { telefono: e.target.value })}
            />
            <div className="sm:col-span-2">
              <Campo label={t('Correo')} type="email" required value={c.email} onChange={(e) => setContacto(i, { email: e.target.value })} />
            </div>
          </div>
        </fieldset>
      ))}
      {contactos.length < 2 && (
        <button type="button" className="btn-secondary" onClick={() => setContactos([...contactos, contactoVacio()])}>
          {t('+ Añadir segundo contacto')}
        </button>
      )}

      <div className="card p-5 sm:p-7">
        <label className="block">
          <span className="label">{t('Comentarios para el club (opcional)')}</span>
          <textarea className="input" rows={3} maxLength={1000} {...campo('comentarios')} />
        </label>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {t('No incluyas aquí información médica. Si hay algo que el club deba saber, coméntalo en persona.')}
        </p>
      </div>

      <div className="card space-y-7 p-5 text-sm sm:p-7">
        <div>
          <h2 className="mb-2 text-lg font-bold">{t('Protección de datos')}</h2>
          <TextoLegal original={temporada.texto_privacidad} traduccion={legal?.privacidad} />
          <label className="mt-3 flex items-start gap-2 font-medium">
            <input type="checkbox" required className="mt-0.5" checked={privacidad} onChange={(e) => setPrivacidad(e.target.checked)} />
            <span>
              {t(menor ? 'He leído la información y tengo la patria potestad o tutela del menor.' : 'He leído la información.')}
            </span>
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 text-lg font-bold">{t('Uso de la imagen')}</legend>
          <TextoLegal original={temporada.texto_imagen} traduccion={legal?.imagen} />
          <div className="mt-4 flex flex-col gap-2 font-medium sm:flex-row">
            <label className="flex min-h-[2.75rem] flex-1 cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-300 px-4 transition has-[:checked]:border-gold has-[:checked]:bg-gold/10 dark:border-zinc-700 dark:has-[:checked]:border-gold">
              <input type="radio" name="imagen" required checked={imagen === true} onChange={() => setImagen(true)} /> {t('Sí, autorizo')}
            </label>
            <label className="flex min-h-[2.75rem] flex-1 cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-300 px-4 transition has-[:checked]:border-gold has-[:checked]:bg-gold/10 dark:border-zinc-700 dark:has-[:checked]:border-gold">
              <input type="radio" name="imagen" required checked={imagen === false} onChange={() => setImagen(false)} /> {t('No autorizo')}
            </label>
          </div>
        </fieldset>
      </div>

      {avisarPago && (
        <p className="alert-info">
          {t('Después de enviarla tendrás que pagar con tarjeta la reserva de plaza ({importe}) y autorizar el cobro de los plazos. Ten la tarjeta a mano.', { importe: dinero(pagos.reserva) })}
        </p>
      )}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>{t('Cancelar')}</button>
        <button className="btn-primary" disabled={saving}>{t(saving ? 'Enviando…' : 'Enviar solicitud')}</button>
      </div>
    </form>
  )
}
