import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import type { Patient } from '@favo/shared'

interface PatientPageLayoutProps {
  patient: Patient
  title: string
  /** In place of the name of the patient. */
  subtitle?: ReactNode
  /** Where the page came from; the record of the patient when left out. */
  back?: { to: string; label: string }
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

/** The frame of a page about one patient: the way back, the title and who it is about. */
export function PatientPageLayout({ patient, title, subtitle, back, titleRef, children }: Readonly<PatientPageLayoutProps>) {
  const { to, label } = back ?? { to: `/patients/${patient.id}`, label: 'Voltar para o paciente' }
  return (
    <div className="space-y-5">
      <Link to={to} className="text-sm text-link hover:underline print:hidden">
        {label}
      </Link>
      <div className="print:hidden">
        <h1 ref={titleRef} tabIndex={-1} className="page-title break-words focus:outline-none">
          {title}
        </h1>
        <p className="break-words text-sm text-muted">{subtitle ?? patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
