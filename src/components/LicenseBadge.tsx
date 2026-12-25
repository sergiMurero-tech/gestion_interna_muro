export default function LicenseBadge({ has }: { has: boolean }) {
  return (
    <span
      className={`badge ${
        has ? 'bg-green-500/15 text-green-800 dark:text-green-300' : 'bg-red-500/15 text-red-800 dark:text-red-300'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${has ? 'bg-green-500' : 'bg-red-500'}`} />
      {has ? 'Licencia disponible' : 'Sin licencia'}
    </span>
  )
}
