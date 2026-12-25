import { avisar, confirmar } from '../../components/Dialogos'
import { normaliza } from '../../lib/inscripciones'
import { Avatar, BotonEliminar, Encabezado, Fila, Filtros, Lista } from '../../components/admin/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import type { Equipo, Jugador, Licencia } from '../../types/db'
import Spinner from '../../components/Spinner'
import LicenseBadge from '../../components/LicenseBadge'
import { uploadLicense, downloadLicenseBlob, removeLicenseFile } from '../../lib/storage'
import { downloadBlob } from '../../lib/pdf'

export default function AdminLicensesPage() {
  const { profile } = useAuth()
  const [params] = useSearchParams()
  const [players, setPlayers] = useState<Jugador[]>([])
  const [teams, setTeams] = useState<Equipo[]>([])
  const [licenses, setLicenses] = useState<Map<string, Licencia>>(new Map())
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [filterTeam, setFilterTeam] = useState('')
  const [filterCat, setFilterCat] = useState('')
  const [filterSeason, setFilterSeason] = useState('')
  const [tipo, setTipo] = useState<'' | 'sin' | 'con'>(params.get('filtro') === 'sin' ? 'sin' : '')
  const [busca, setBusca] = useState('')

  const fileInputs = useRef<Map<string, HTMLInputElement>>(new Map())

  async function load() {
    const [{ data: p }, { data: t }, { data: l }] = await Promise.all([
      supabase.from('jugadores').select('*').eq('activo', true).order('nombre_completo'),
      supabase.from('equipos').select('*').order('nombre'),
      supabase.from('licencias').select('*'),
    ])
    setPlayers(p ?? [])
    setTeams(t ?? [])
    setLicenses(new Map((l ?? []).map((x) => [x.jugador_id, x])))
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const teamById = (id: string | null) => teams.find((t) => t.id === id)
  const categories = useMemo(() => [...new Set(teams.map((t) => t.categoria).filter(Boolean))].sort(), [teams])
  const seasons = useMemo(() => [...new Set(teams.map((t) => t.temporada).filter(Boolean))].sort(), [teams])

  const filtrados = useMemo(() => {
    return players.filter((p) => {
      const team = teamById(p.equipo_id)
      if (filterTeam && p.equipo_id !== filterTeam) return false
      if (filterCat && team?.categoria !== filterCat) return false
      if (filterSeason && (p.temporada || team?.temporada) !== filterSeason) return false
      if (!normaliza(p.nombre_completo).includes(normaliza(busca))) return false
      return true
    })
  }, [players, teams, filterTeam, filterCat, filterSeason, busca])
  const sin = filtrados.filter((p) => !licenses.has(p.id))
  const visible = tipo === 'sin' ? sin : tipo === 'con' ? filtrados.filter((p) => licenses.has(p.id)) : filtrados

  async function onUpload(player: Jugador, file: File) {
    if (file.type !== 'application/pdf') {
      avisar('La licencia debe ser un PDF.')
      return
    }
    setBusyId(player.id)
    try {
      const existing = licenses.get(player.id)
      const path = await uploadLicense(player.id, file)
      // Si el nombre del fichero cambió, borra el antiguo para no dejar huérfanos.
      if (existing && existing.url_archivo !== path) await removeLicenseFile(existing.url_archivo)

      const team = teamById(player.equipo_id)
      const row = {
        jugador_id: player.id,
        temporada: player.temporada || team?.temporada || '',
        nombre_archivo: file.name,
        url_archivo: path,
        usuario_subida: profile?.id ?? null,
        fecha_subida: new Date().toISOString(),
      }
      const { error } = await supabase.from('licencias').upsert(row, { onConflict: 'jugador_id' })
      if (error) throw new Error(error.message)
      await load()
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Error al subir la licencia.')
    } finally {
      setBusyId(null)
    }
  }

  async function onDownload(lic: Licencia) {
    try {
      const blob = await downloadLicenseBlob(lic.url_archivo)
      downloadBlob(blob, lic.nombre_archivo)
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Error al descargar.')
    }
  }

  async function onDelete(player: Jugador, lic: Licencia) {
    if (!(await confirmar(`¿Eliminar la licencia de ${player.nombre_completo}?`, { boton: 'Eliminar', peligro: true }))) return
    setBusyId(player.id)
    try {
      await removeLicenseFile(lic.url_archivo)
      const { error } = await supabase.from('licencias').delete().eq('id', lic.id)
      if (error) throw new Error(error.message)
      await load()
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Error al eliminar.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <Spinner label="Cargando licencias…" />

  return (
    <div>
      <Encabezado titulo="Licencias" texto="Una por jugador, en PDF. Los entrenadores las necesitan para preparar un parte de lesión." />

      <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.6fr]">
        <select aria-label="Equipo" className="input" value={filterTeam} onChange={(e) => setFilterTeam(e.target.value)}>
          <option value="">Todos los equipos</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <select aria-label="Categoría" className="input" value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Temporada" className="input" value={filterSeason} onChange={(e) => setFilterSeason(e.target.value)}>
          <option value="">Todas las temporadas</option>
          {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input type="search" aria-label="Buscar" className="input" placeholder="Buscar por nombre" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <Filtros
        nombre="Licencia"
        valor={tipo}
        onChange={setTipo}
        opciones={[
          { valor: '', texto: 'Todos', cuantos: filtrados.length },
          { valor: 'sin', texto: 'Sin licencia', cuantos: sin.length },
          { valor: 'con', texto: 'Con licencia', cuantos: filtrados.length - sin.length },
        ]}
      />

      <Lista vacia={visible.length === 0 && 'No hay jugadores con estos filtros.'}>
        {visible.map((p) => {
          const lic = licenses.get(p.id)
          const busy = busyId === p.id
          return (
            <Fila
              key={p.id}
              imagen={<Avatar src={p.foto_url} nombre={p.nombre_completo} />}
              titulo={p.nombre_completo}
              etiquetas={<LicenseBadge has={!!lic} />}
              detalle={[teamById(p.equipo_id)?.nombre ?? 'Sin equipo', lic?.nombre_archivo].filter(Boolean).join(' · ')}
            >
              <input
                ref={(el) => {
                  if (el) fileInputs.current.set(p.id, el)
                }}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) onUpload(p, f)
                  e.target.value = ''
                }}
              />
              <button className={lic ? 'btn-secondary' : 'btn-primary'} disabled={busy} onClick={() => fileInputs.current.get(p.id)?.click()}>
                {busy ? 'Un momento…' : lic ? 'Sustituir' : 'Subir PDF'}
              </button>
              {lic && (
                <>
                  <button className="btn-secondary" disabled={busy} onClick={() => onDownload(lic)}>Descargar</button>
                  <BotonEliminar que={`la licencia de ${p.nombre_completo}`} disabled={busy} onClick={() => onDelete(p, lic)} />
                </>
              )}
            </Fila>
          )
        })}
      </Lista>
    </div>
  )
}
