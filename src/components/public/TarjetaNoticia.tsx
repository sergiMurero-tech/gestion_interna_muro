import { Link } from 'react-router-dom'
import { useIdioma } from '../../lib/idioma'
import type { Noticia } from '../../types/db'
import SinFoto from './SinFoto'

export default function TarjetaNoticia({ noticia: n, nivel: Titulo = 'h2' }: { noticia: Noticia; nivel?: 'h2' | 'h3' }) {
  const { fechaLarga } = useIdioma()
  return (
    <Link to={`/noticias/${n.slug}`} className="group">
      {n.imagen_url
        ? <img src={n.imagen_url} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-2xl object-cover" />
        : <SinFoto className="aspect-[16/10] rounded-2xl" />}
      <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">{fechaLarga(n.fecha_publicacion)}</p>
      <Titulo className="mt-1 text-xl font-bold leading-snug decoration-gold decoration-2 underline-offset-4 group-hover:underline">{n.titulo}</Titulo>
      {n.resumen && <p className="mt-2 line-clamp-2 text-zinc-600 dark:text-zinc-300">{n.resumen}</p>}
    </Link>
  )
}
