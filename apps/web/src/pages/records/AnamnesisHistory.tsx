import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { formatDateBr, saoPauloParts } from '@favo/shared'
import { useAnamnesisVersionsQuery } from '@/hooks/queries/useAnamnesis'
import { LoadFailure } from '@/pages/finances/parts'

function dateAndTime(instant: string) {
  const { date, time } = saoPauloParts(instant)
  return `${formatDateBr(date)} às ${time}`
}

interface AnamnesisHistoryProps {
  patientId: string
  current: number
  /** The list has a version newer than `current`, made in another tab. */
  onOutdated: () => unknown
}

/** The versions of a corrected anamnesis (SPEC-010, AC-8). */
export function AnamnesisHistory({ patientId, current, onOutdated }: Readonly<AnamnesisHistoryProps>) {
  const { data, isPending, isError, refetch } = useAnamnesisVersionsQuery(patientId)
  const newest = data?.versions[0]?.number ?? current
  useEffect(() => {
    if (newest > current) onOutdated()
  }, [newest, current, onOutdated])

  return (
    <section aria-labelledby="anamnesis-history" className="space-y-2 print:hidden">
      <h2 id="anamnesis-history" className="text-sm font-semibold text-slate-900">
        Histórico
      </h2>
      {isPending && <p className="text-sm text-slate-500">Carregando...</p>}
      {isError && <LoadFailure onRetry={() => void refetch()} />}
      {data && (
        <ul className="space-y-1 text-sm text-slate-700">
          {data.versions.map(({ number, savedAt }) => (
            <li key={number}>
              {number === current ? (
                `Versão ${number} (atual)`
              ) : (
                <Link to={`/patients/${patientId}/anamnesis/versions/${number}`} className="text-verde hover:underline">
                  Versão {number}
                </Link>
              )}
              {` · ${dateAndTime(savedAt)}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
