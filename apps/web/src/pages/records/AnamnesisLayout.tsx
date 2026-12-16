import { useEffect, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import type { Patient } from '@favo/shared'

interface AnamnesisLayoutProps {
  patient: Patient
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

export function AnamnesisLayout({ patient, titleRef, children }: Readonly<AnamnesisLayoutProps>) {
  // The browser suggests the title as the name of the PDF: never the patient's name (SPEC-010, AC-16)
  useEffect(() => {
    const previous = document.title
    document.title = 'Anamnese'
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to={`/patients/${patient.id}`} className="text-sm text-verde hover:underline print:hidden">
        Voltar para o paciente
      </Link>
      <div>
        <h1 ref={titleRef} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
          Anamnese infantojuvenil
        </h1>
        <p className="text-sm text-slate-600 print:hidden">{patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
