import { Encabezado, Fila, Lista } from '../../components/admin/ui'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import Spinner from '../../components/Spinner'

interface Row {
  id: string
  fecha_generacion: string
  tipo_documento: string
  jugador: string
  equipo: string
  usuario: string
}

export default function HistoryPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase
        .from('documentos_generados')
        .select('id, fecha_generacion, tipo_documento, jugadores(nombre_completo), equipos(nombre), profiles(nombre, email)')
        .order('fecha_generacion', { ascending: false })
        .limit(300)

      setRows(
        (data ?? []).map((d: Record<string, unknown>) => ({
          id: d.id as string,
          fecha_generacion: d.fecha_generacion as string,
          tipo_documento: d.tipo_documento as string,
          jugador: (d.jugadores as { nombre_completo?: string } | null)?.nombre_completo ?? '—',
          equipo: (d.equipos as { nombre?: string } | null)?.nombre ?? '—',
          usuario:
            (d.profiles as { nombre?: string } | null)?.nombre ||
            (d.profiles as { email?: string } | null)?.email ||
            '—',
        })),
      )
      setLoading(false)
    })()
  }, [])

  if (loading) return <Spinner label="Cargando historial…" />

  return (
    <div>
      <Encabezado titulo="Historial" texto="Quién ha preparado documentos, de qué jugador y cuándo. Se ven los 300 últimos." />
      <Lista vacia={rows.length === 0 && 'Todavía no se ha preparado ningún documento.'}>
        {rows.map((r) => (
          <Fila key={r.id} titulo={r.jugador} detalle={`${r.tipo_documento === 'parte_lesion' ? 'Parte de lesión' : r.tipo_documento} · ${r.equipo} · por ${r.usuario}`}>
            <time dateTime={r.fecha_generacion} className="text-sm text-zinc-600 dark:text-zinc-400">
              {new Date(r.fecha_generacion).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </Fila>
        ))}
      </Lista>
    </div>
  )
}
