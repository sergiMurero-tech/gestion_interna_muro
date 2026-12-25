import { useId } from 'react'

/** El rombo del escudo, ampliado y recortado: barras de la senyera, orla blanca y balón. */
export default function Emblema({ className = '' }: { className?: string }) {
  const id = useId()
  const barras = Array.from({ length: 9 }, (_, i) => i)
  return (
    <svg viewBox="0 0 600 600" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`${id}r`}><path d="M300 66 534 300 300 534 66 300Z" /></clipPath>
        <clipPath id={`${id}b`}><circle cx="300" cy="300" r="92" /></clipPath>
      </defs>
      <path d="M300 0 600 300 300 600 0 300Z" fill="#fff" />
      <g clipPath={`url(#${id}r)`}>
        {barras.map((i) => <rect key={i} x={66 + i * 52} y="60" width="52.5" height="480" fill={i % 2 ? '#D81E26' : '#F2A900'} />)}
        <path d="M66 300 300 534 534 300Z" fill="#121110" opacity=".1" />
      </g>
      <path d="M300 66 534 300 300 534 66 300Z" fill="none" stroke="#121110" strokeWidth="7" />
      <circle cx="300" cy="300" r="92" fill="#fff" />
      <g clipPath={`url(#${id}b)`} fill="none" stroke="#121110" strokeWidth="6" strokeLinejoin="round">
        <path d="M230 392c70 22 150-20 168-108l20 80-70 60z" fill="#121110" stroke="none" opacity=".1" />
        <path d="M300 262 336 288 322 331 278 331 264 288Z" fill="#121110" />
        <path d="M300 262v-34M336 288l34-12M322 331l21 29M278 331l-21 29M264 288l-34-12" />
        <path d="M300 228 262 200M300 228l38-28M370 276l-6-44M370 276l30 32M343 360l42-4M343 360l-10 42M257 360l10 42M257 360l-42-4M230 276l-30 32M230 276l6-44" />
      </g>
      <circle cx="300" cy="300" r="92" fill="none" stroke="#121110" strokeWidth="7" />
    </svg>
  )
}

/** Sustituye a la foto cuando el club aún no ha subido ninguna. */
export function SinFoto({ className = '' }: { className?: string }) {
  return (
    <div className={`grid place-items-center bg-zinc-200 dark:bg-zinc-800 ${className}`}>
      <img src="/club-crest.png" alt="" className="h-1/2 max-h-44 object-contain" />
    </div>
  )
}
