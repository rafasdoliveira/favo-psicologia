import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import type { Patient } from '@favo/shared'
import { usePrintTitle } from '@/hooks/usePrintTitle'

interface AnamnesisLayoutProps {
  patient: Patient
  title: string
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

export function AnamnesisLayout({ patient, title, titleRef, children }: Readonly<AnamnesisLayoutProps>) {
  usePrintTitle('Anamnese')

  return (
    <div className="space-y-5">
      <Link to={`/patients/${patient.id}`} className="text-sm text-link hover:underline print:hidden">
        Voltar para o paciente
      </Link>
      <div>
        <h1 ref={titleRef} tabIndex={-1} className="page-title focus:outline-none">
          {title}
        </h1>
        <p className="text-sm text-muted print:hidden">{patient.displayName}</p>
      </div>
      {children}
    </div>
  )
}
