import type { ReactNode } from 'react'
import type { Patient } from '@favo/shared'
import { BackLink } from '@/components/BackLink'

interface ProgressNotesLayoutProps {
  patient: Patient
  title: string
  /** The list, for the pages of one note, which come from it. */
  notes?: string
  children: ReactNode
}

/** A page of one note, without the tabs of the patient. */
export function ProgressNotesLayout({ patient, title, notes, children }: Readonly<ProgressNotesLayoutProps>) {
  return (
    <div className="space-y-6">
      <BackLink to={notes ?? `/patients/${patient.id}`}>{notes ? 'Evoluções' : patient.displayName}</BackLink>
      <div>
        <h1 tabIndex={-1} className="page-title">
          {title}
        </h1>
        <p className="mt-1 break-words text-base text-muted">{patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
