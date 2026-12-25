import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useIdioma } from '../../lib/idioma'
import type { Equipo, Noticia } from '../../types/db'
import SinFoto from '../../components/public/SinFoto'

export default function PublicHome() {
  const { t, tr, fechaLarga } = useIdioma()
  const [noticias, setNoticias] = useState<Noticia[] | null>(null)
  const [equipos, setEquipos] = useState<Equipo[]>([])

  useEffect(() => {
    supabase.from('noticias').select('*').eq('publicada', true).order('fecha_publicacion', { ascending: false }).limit(7)
      .then(({ data }) => setNoticias((data as Noticia[]) ?? []))
    supabase.from('equipos').select('*').eq('activo', true).order('nombre')
      .then(({ data }) => setEquipos((data as Equipo[]) ?? []))
  }, [])

  const principal = noticias?.find((n) => n.destacada) ?? noticias?.[0]
  const resto = noticias?.filter((n) => n.id !== principal?.id) ?? []

  return (
    <>
      <section className="bg-zinc-950 text-white dark:border-b dark:border-zinc-800">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row-reverse md:items-center md:justify-between md:py-20 lg:py-24">
          <img src="/club-crest.png" alt="" className="-ml-4 h-40 w-40 shrink-0 object-contain md:ml-0 md:h-72 md:w-72 lg:h-[25rem] lg:w-[25rem]" />
          <div>
            <h1 className="max-w-[8ch] text-5xl font-black leading-[0.98] sm:text-7xl">Muro Club de Fútbol</h1>
            <p className="mt-5 max-w-sm text-lg text-zinc-200">{t('Fútbol en Muro de Alcoy, desde los más pequeños hasta el primer equipo.')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/inscripciones" className="btn-primary !px-6 !text-base">{t('Inscribir a un jugador')}</Link>
              <Link to="/area-deportiva" className="btn border border-white/40 !px-6 !text-base hover:bg-white/10">{t('Ver los equipos')}</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <Cabecera titulo={t('Últimas noticias')} enlace="/noticias" texto={t('Todas las noticias')} ver={!!principal} />
        {noticias && !principal && <p className="text-lg text-zinc-600 dark:text-zinc-300">{t('Aún no hay noticias. Vuelve pronto.')}</p>}
        {principal && (
          <Link to={`/noticias/${principal.slug}`} className="group grid gap-6 md:grid-cols-[1.35fr_1fr] md:items-center md:gap-10">
            {principal.imagen_url
              ? <img src={principal.imagen_url} alt="" className="aspect-[16/10] w-full rounded-3xl object-cover" />
              : <SinFoto className="aspect-[16/10] rounded-3xl" />}
            <div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{fechaLarga(principal.fecha_publicacion)}</p>
              <h3 className="mt-2 text-3xl font-extrabold leading-tight decoration-gold decoration-4 underline-offset-4 group-hover:underline sm:text-4xl">{principal.titulo}</h3>
              {principal.resumen && <p className="mt-4 line-clamp-4 text-lg text-zinc-600 dark:text-zinc-300">{principal.resumen}</p>}
            </div>
          </Link>
        )}
        {resto.length > 0 && (
          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {resto.map((n) => (
              <Link key={n.id} to={`/noticias/${n.slug}`} className="group">
                {n.imagen_url
                  ? <img src={n.imagen_url} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-2xl object-cover" />
                  : <SinFoto className="aspect-[16/10] rounded-2xl" />}
                <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">{fechaLarga(n.fecha_publicacion)}</p>
                <h3 className="mt-1 text-xl font-bold leading-snug decoration-gold decoration-2 underline-offset-4 group-hover:underline">{n.titulo}</h3>
              </Link>
            ))}
          </div>
        )}
      </section>

      {equipos.length > 0 && (
        <section className="bg-gold text-zinc-950">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <Cabecera titulo={t('Nuestros equipos')} enlace="/area-deportiva" texto={t('Todos los equipos')} ver />
            <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {equipos.slice(0, 12).map((e) => (
                <li key={e.id}>
                  <Link to={`/area-deportiva/${e.id}`} className="group flex items-center justify-between gap-3 border-t-2 border-zinc-950 py-4">
                    <span>
                      <span className="block text-xl font-extrabold leading-tight [font-stretch:114%]">{e.nombre}</span>
                      <span className="text-sm">{tr(e.categoria)}</span>
                    </span>
                    <ArrowRight aria-hidden="true" className="shrink-0 transition group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  )
}

function Cabecera({ titulo, enlace, texto, ver }: { titulo: string; enlace: string; texto: string; ver: boolean }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h2 className="text-3xl font-black sm:text-4xl">{titulo}</h2>
      {ver && <Link to={enlace} className="inline-flex items-center gap-1.5 py-1 font-semibold underline-offset-4 hover:underline">{texto} <ArrowRight size={18} aria-hidden="true" /></Link>}
    </div>
  )
}
