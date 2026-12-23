import { supabase } from './supabase'
import { esMenor } from './inscripciones'
import type { DocumentoRequerido, Inscripcion, InscripcionDocumento } from '../types/db'

const BUCKET = 'inscripciones'
const MAX_BYTES = 10 * 1024 * 1024
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

export const DOCUMENTOS_HABITUALES = [
  { nombre: 'Foto tipo carnet', ayuda: 'Reciente, de frente y con fondo liso.', solo_menores: false },
  { nombre: 'DNI o NIE del jugador (delante)', ayuda: 'Si no tiene, sube la hoja del libro de familia.', solo_menores: false },
  { nombre: 'DNI o NIE del jugador (detrás)', ayuda: 'Si no tiene, repite la hoja del libro de familia.', solo_menores: false },
  { nombre: 'DNI o NIE del tutor (delante)', ayuda: '', solo_menores: true },
  { nombre: 'DNI o NIE del tutor (detrás)', ayuda: '', solo_menores: true },
]

/** Documentos de la temporada que corresponden a este jugador. */
export function requeridosDe(i: Inscripcion, reqs: DocumentoRequerido[]): DocumentoRequerido[] {
  return reqs.filter((r) => r.temporada_id === i.temporada_id && (!r.solo_menores || esMenor(i.fecha_nacimiento)))
}

/** Obligatorios sin entregar o rechazados. */
export function documentosQueFaltan(
  i: Inscripcion,
  reqs: DocumentoRequerido[],
  docs: InscripcionDocumento[],
): DocumentoRequerido[] {
  return requeridosDe(i, reqs).filter((r) => {
    const d = docs.find((x) => x.inscripcion_id === i.id && x.requerido_id === r.id)
    return r.obligatorio && (!d || d.estado === 'rechazado')
  })
}

/** Reduce las fotos del móvil. Al redibujarlas también se eliminan sus metadatos (ubicación GPS). */
async function prepararArchivo(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_BYTES) throw new Error('El PDF supera los 10 MB.')
    return file
  }
  if (!file.type.startsWith('image/')) throw new Error('Sube una foto (JPG o PNG) o un PDF.')
  let img: ImageBitmap
  try {
    img = await createImageBitmap(file)
  } catch {
    throw new Error('No se puede leer esta imagen. Prueba con una foto JPG o PNG, o con un PDF.')
  }
  const escala = Math.min(1, 2000 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * escala)
  canvas.height = Math.round(img.height * escala)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85))
  if (!blob) throw new Error('No se ha podido preparar la imagen.')
  return blob
}

export async function subirDocumento(inscripcionId: string, requeridoId: string, file: File): Promise<void> {
  const blob = await prepararArchivo(file)
  const path = `${inscripcionId}/${crypto.randomUUID()}.${EXT[blob.type]}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type })
  if (error) throw new Error('No se ha podido subir el archivo. Comprueba la conexión e inténtalo de nuevo.')
  const { data: anterior, error: err } = await supabase.rpc('registrar_documento', {
    p_inscripcion: inscripcionId,
    p_requerido: requeridoId,
    p_path: path,
    p_nombre: file.name,
  })
  // Se borra lo que haya quedado suelto: el archivo sustituido o el que no se pudo registrar.
  const suelto = err ? path : (anterior as string | null)
  if (suelto) await supabase.storage.from(BUCKET).remove([suelto])
  if (err) throw new Error(err.message)
}

/** Abre el archivo con un enlace privado que caduca en un minuto. */
export async function abrirDocumento(path: string): Promise<void> {
  // La pestaña se abre antes de esperar para que el navegador no la bloquee.
  const w = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60)
  if (error || !data) {
    w?.close()
    throw new Error('No se ha podido abrir el archivo.')
  }
  if (w) {
    w.opener = null
    w.location.replace(data.signedUrl)
  } else window.location.assign(data.signedUrl)
}

async function borrar(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { data, error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error || (data?.length ?? 0) < paths.length) throw new Error('No se han podido borrar los archivos. Inténtalo de nuevo.')
}

/** Borra todos los archivos de una solicitud, incluidos los que quedaran sueltos. */
export async function borrarArchivosDe(inscripcionId: string): Promise<void> {
  const { data, error } = await supabase.storage.from(BUCKET).list(inscripcionId, { limit: 1000 })
  if (error) throw new Error('No se han podido consultar los archivos de la solicitud.')
  await borrar((data ?? []).map((f) => `${inscripcionId}/${f.name}`))
}

/** Elimina la copia de un documento ya validado y conserva que se validó. */
export async function olvidarArchivo(d: InscripcionDocumento): Promise<void> {
  // Si un intento anterior borró el archivo pero no llegó a anotarlo, borrar() devolvería 0: no es un error.
  if (d.path) {
    const { error } = await supabase.storage.from(BUCKET).remove([d.path])
    if (error) throw new Error('No se ha podido borrar el archivo. Inténtalo de nuevo.')
  }
  const { error } = await supabase.rpc('olvidar_archivo', { p_id: d.id })
  if (error) throw new Error(error.message)
}
