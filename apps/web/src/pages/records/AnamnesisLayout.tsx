import type { ReactNode, Ref } from 'react'
import type { Patient } from '@favo/shared'
import { BackLink } from '@/components/BackLink'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

/** The browser suggests it as the name of the PDF: never the patient's name (SPEC-010, AC-16). */
export const ANAMNESIS_DOCUMENT_TITLE = 'Anamnese'

interface AnamnesisLayoutProps {
  patient: Patient
  title: string
  /** After the name of the patient: "Seção 2 de 12." */
  detail?: string
  titleRef?: Ref<HTMLHeadingElement>
  /** Beside the title. */
  action?: ReactNode
  children: ReactNode
}

/** A page of the anamnesis without the tabs of the patient: chosen, filled in, corrected or in an older version. */
export function AnamnesisLayout({ patient, title, detail, titleRef, action, children }: Readonly<AnamnesisLayoutProps>) {
  useDocumentTitle(ANAMNESIS_DOCUMENT_TITLE)
  return (
    <div className="space-y-6">
      <BackLink to={`/patients/${patient.id}`}>{patient.displayName}</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 ref={titleRef} tabIndex={-1} className="page-title">
            {title}
          </h1>
          <p className="mt-1 break-words text-base text-muted print:hidden">
            {patient.displayName}
            {detail && `. ${detail}`}
          </p>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
