export type Rol = 'admin' | 'entrenador' | 'coordinador' | 'familia'

export interface Profile {
  id: string
  nombre: string
  email: string
  dni: string | null
  /** Idioma de los correos de una familia; null = no lo ha elegido. */
  idioma?: string | null
  rol: Rol
  activo: boolean
  created_at: string
}

export interface Equipo {
  id: string
  nombre: string
  categoria: string
  temporada: string
  entrenador_id: string | null
  activo: boolean
  foto_url: string | null
  descripcion: string
  created_at: string
}

export interface Jugador {
  id: string
  nombre_completo: string
  equipo_id: string | null
  temporada: string
  activo: boolean
  foto_url: string | null
  dorsal: number | null
  publicar_web: boolean
  created_at: string
}

export interface CuerpoTecnico {
  id: string
  equipo_id: string | null
  nombre: string
  cargo: string
  foto_url: string | null
  orden: number
  created_at: string
}

export interface Adjunto {
  nombre: string
  url: string
}

export interface Noticia {
  id: string
  titulo: string
  slug: string
  resumen: string
  contenido: string
  imagen_url: string | null
  galeria: string[]
  adjuntos: Adjunto[]
  destacada: boolean
  publicada: boolean
  fecha_publicacion: string
  autor_id: string | null
  created_at: string
}

export interface Pagina {
  id: string
  slug: string
  titulo: string
  contenido: string
  imagen_url: string | null
  galeria: string[]
  publicada: boolean
  orden: number
  created_at: string
}

export interface Patrocinador {
  id: string
  nombre: string
  logo_url: string | null
  enlace: string | null
  orden: number
  visible: boolean
  created_at: string
}

export interface Directivo {
  id: string
  cargo: string
  nombre: string
  foto_url: string | null
  descripcion: string
  orden: number
  created_at: string
}

export type MenuTipo = 'ruta' | 'externa' | 'pagina'

export interface MenuItem {
  id: string
  label: string
  tipo: MenuTipo
  destino: string
  parent_id: string | null
  orden: number
  visible: boolean
  created_at: string
}

export interface ContactoInfo {
  direccion?: string
  telefono?: string
  email?: string
  redes?: { facebook?: string; instagram?: string; x?: string; youtube?: string }
  mapa_embed?: string
}

export interface EstadioInfo {
  nombre?: string
  direccion?: string
  info?: string
  fotos?: string[]
}

export interface SiteConfig {
  id: number
  inscripciones_url: string
  inscripciones_propias?: boolean
  contacto: ContactoInfo
  estadio: EstadioInfo
}

export type TraduccionesLegales = Partial<Record<'va' | 'fr' | 'en', { privacidad?: string; imagen?: string }>>

export interface Temporada {
  id: string
  nombre: string
  abierta: boolean
  texto_privacidad: string
  texto_imagen: string
  traducciones: TraduccionesLegales
  created_at: string
}

export type EstadoInscripcion = 'enviada' | 'correccion' | 'espera' | 'aceptada' | 'rechazada'

export interface ContactoFamiliar {
  nombre: string
  relacion: string
  documento: string
  telefono: string
  email: string
}

export interface Inscripcion {
  id: string
  temporada_id: string
  usuario_id: string | null
  estado: EstadoInscripcion
  nombre: string
  apellidos: string
  fecha_nacimiento: string
  documento: string
  direccion: string
  codigo_postal: string
  localidad: string
  contactos: ContactoFamiliar[]
  comentarios: string
  mensaje_club: string
  equipo_id: string | null
  jugador_id: string | null
  /** null = cuota normal · 0 = becado · otro importe = cuota reducida */
  cuota_especial: number | null
  privacidad_at: string
  privacidad_texto: string
  autoriza_imagen: boolean
  imagen_texto: string
  created_at: string
  updated_at: string
}

export interface DocumentoRequerido {
  id: string
  temporada_id: string
  nombre: string
  ayuda: string
  obligatorio: boolean
  solo_menores: boolean
  orden: number
  created_at: string
}

export interface InscripcionDocumento {
  id: string
  inscripcion_id: string
  requerido_id: string
  path: string | null
  nombre_archivo: string
  estado: 'pendiente' | 'valido' | 'rechazado'
  motivo: string
  updated_at: string
}

export interface Aviso {
  id: string
  inscripcion_id: string
  tipo: string
  estado: 'pendiente' | 'enviando' | 'enviado' | 'error' | 'caducado'
  error: string
  created_at: string
}

export interface CuotaCategoria {
  /** Vacía = el resto de categorías. */
  categoria: string
  importe: number
}

export interface Plazo {
  nombre: string
  porcentaje: number
  vence: string
}

export interface TemporadaPagos {
  temporada_id: string
  cuotas: CuotaCategoria[]
  plazos: Plazo[]
  descuento_hermano: number
  instrucciones: string
  /** Se paga al enviar la solicitud y se descuenta de la cuota. 0 = no hay. */
  reserva: number
  tarjeta_activa: boolean
}

export interface Recibo {
  id: string
  temporada_id: string
  inscripcion_id: string
  concepto: string
  importe: number
  vence: string
  estado: 'pendiente' | 'pagado' | 'anulado'
  metodo: string | null
  /** Solo los de tipo «cuota» se cobran solos. */
  tipo: 'reserva' | 'cuota' | 'suelto'
  cobro_error: string
  pagado_el: string | null
  created_at: string
  updated_at: string
}

/** Tarjeta que la familia ha autorizado para los plazos. Nunca incluye el número. */
export interface PagoTarjeta {
  inscripcion_id: string
  temporada_id: string
  prueba: boolean
  marca: string
  ultimos4: string
  activa: boolean
  tope: number
  autorizado_at: string
}
export const COLUMNAS_TARJETA = 'inscripcion_id,temporada_id,prueba,marca,ultimos4,activa,tope,autorizado_at'

/** Intento de cobro con tarjeta. */
export interface Pago {
  id: string
  temporada_id: string
  inscripcion_id: string
  recibo_id: string | null
  origen: 'web' | 'automatico'
  estado: 'abierto' | 'cobrando' | 'revisar' | 'pagado' | 'fallido' | 'caducado' | 'sobrante' | 'devuelto'
  importe: number
  devuelto: number
  reclamado: boolean
  prueba: boolean
  intento: string | null
  error: string
  created_at: string
}
export const COLUMNAS_PAGO = 'id,temporada_id,inscripcion_id,recibo_id,origen,estado,importe,devuelto,reclamado,prueba,intento,error,created_at'

export interface JugadorTemporada {
  jugador_id: string
  temporada: string
  equipo: string
}

export interface Licencia {
  id: string
  jugador_id: string
  temporada: string
  nombre_archivo: string
  url_archivo: string
  fecha_subida: string
  usuario_subida: string | null
}

export interface DocumentoGenerado {
  id: string
  jugador_id: string | null
  equipo_id: string | null
  usuario_id: string | null
  fecha_generacion: string
  tipo_documento: string
}

export interface EntrenadorEquipo {
  entrenador_id: string
  equipo_id: string
  created_at: string
}

// Minimal typing for the supabase-js generic. The app reads/writes these tables.
export interface Database {
  public: {
    Tables: {
      profiles: { Row: Profile; Insert: Partial<Profile> & { id: string }; Update: Partial<Profile> }
      equipos: { Row: Equipo; Insert: Partial<Equipo>; Update: Partial<Equipo> }
      jugadores: { Row: Jugador; Insert: Partial<Jugador>; Update: Partial<Jugador> }
      licencias: { Row: Licencia; Insert: Partial<Licencia>; Update: Partial<Licencia> }
      documentos_generados: {
        Row: DocumentoGenerado
        Insert: Partial<DocumentoGenerado>
        Update: Partial<DocumentoGenerado>
      }
      entrenador_equipos: {
        Row: EntrenadorEquipo
        Insert: Partial<EntrenadorEquipo>
        Update: Partial<EntrenadorEquipo>
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}
