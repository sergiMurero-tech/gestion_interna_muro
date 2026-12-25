/** Sustituye a la foto cuando el club aún no ha subido ninguna. */
export default function SinFoto({ className = '' }: { className?: string }) {
  return (
    <div className={`grid place-items-center bg-zinc-200 dark:bg-zinc-800 ${className}`}>
      <img src="/club-crest.png" alt="" className="h-1/2 max-h-44 object-contain" />
    </div>
  )
}
