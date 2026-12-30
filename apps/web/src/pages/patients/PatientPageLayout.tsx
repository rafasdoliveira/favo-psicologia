import type { ReactNode, Ref } from 'react'
import type { Patient } from '@favo/shared'
import { BackLink } from '@/components/BackLink'

interface PatientPageLayoutProps {
  title: string
  /** In place of the name of the patient. */
  subtitle?: ReactNode
  patient: Patient
  /** Where the page belongs. */
  back: { to: string; label: string }
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

/** The frame of a page about one patient, outside the tabs: the way back, the title and who it is about. */
export function PatientPageLayout({ patient, title, subtitle, back, titleRef, children }: Readonly<PatientPageLayoutProps>) {
  return (
    <div className="space-y-6">
      <BackLink to={back.to}>{back.label}</BackLink>
      <div className="print:hidden">
        <h1 ref={titleRef} tabIndex={-1} className="page-title break-words focus:outline-none">
          {title}
        </h1>
        <p className="mt-1 break-words text-base text-muted">{subtitle ?? patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
