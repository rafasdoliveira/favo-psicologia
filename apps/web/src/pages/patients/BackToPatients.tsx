import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useWayBack } from '@/hooks/useListMemory'

/** To the list of patients as she left it: page, size, inactive ones and search. */
export function BackToPatients({ className = 'text-sm text-primary hover:underline', children = 'Voltar para pacientes' }: Readonly<{ className?: string; children?: ReactNode }>) {
  return (
    <Link {...useWayBack('/patients')} className={className}>
      {children}
    </Link>
  )
}
