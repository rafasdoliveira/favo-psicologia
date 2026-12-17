import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import type { Patient } from '@favo/shared'

interface ProgressNotesLayoutProps {
  patient: Patient
  title: string
  /** The list, for the pages of one note, which come from it. */
  notes?: string
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

export function ProgressNotesLayout({ patient, title, notes, titleRef, children }: Readonly<ProgressNotesLayoutProps>) {
  return (
    <div className="max-w-4xl space-y-5">
      <Link to={notes ?? `/patients/${patient.id}`} className="text-sm text-primary hover:underline">
        {notes ? 'Voltar para as evoluções' : 'Voltar para o paciente'}
      </Link>
      <div>
        <h1 ref={titleRef} tabIndex={-1} className="text-xl font-semibold text-ink focus:outline-none">
          {title}
        </h1>
        <p className="text-sm text-muted">{patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
