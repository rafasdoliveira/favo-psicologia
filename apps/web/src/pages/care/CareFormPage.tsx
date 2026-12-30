import { useNavigate, useParams } from 'react-router-dom'
import { CARE_MESSAGES } from '@favo/shared'
import type { Care } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { notifySuccess } from '@/components/ui/sonner'
import { useCareQuery } from '@/hooks/queries/useCare'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { carePath, isClosed } from './care-status'
import { ClosingForm } from './ClosingForm'
import { ContractForm } from './ContractForm'
import { GoalsForm } from './GoalsForm'
import { ReferralForm } from './ReferralForm'

/** What each form of the care receives; where it is shown is up to who shows it. */
export interface CareFormProps {
  patientId: string
  care: Care
  onSaved: (message: string) => void
  onClose: () => void
}

const FORMS = {
  contract: { Form: ContractForm, title: ({ contracts }: Care) => (contracts.length > 0 ? 'Contrato' : 'Registrar contrato') },
  goals: { Form: GoalsForm, title: ({ goals }: Care) => (goals.length > 0 ? 'Rever objetivos' : 'Demanda e objetivos') },
  referral: { Form: ReferralForm, title: () => 'Registrar encaminhamento' },
  closing: { Form: ClosingForm, title: () => 'Encerrar acompanhamento' },
}

/** `/patients/:id/care/<form>`: one form of the care, which goes back to it when saved (SPEC-025). */
export function CareFormPage({ form }: Readonly<{ form: keyof typeof FORMS }>) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const patient = usePatientQuery(id)
  const care = useCareQuery(id)
  if (!patient.data || !care.data) return <RecordLoading patientId={id} queries={[patient, care]} />

  const { Form, title } = FORMS[form]
  const path = carePath(id)
  return (
    <PatientPageLayout patient={patient.data} title={title(care.data)} back={{ to: path, label: 'Voltar para o acompanhamento' }}>
      {isClosed(care.data) ? (
        <FormAlert>{CARE_MESSAGES.closed}</FormAlert>
      ) : (
        <Form
          patientId={id}
          care={care.data}
          onSaved={(message) => {
            notifySuccess(message)
            navigate(path, { replace: true })
          }}
          onClose={() => navigate(path)}
        />
      )}
    </PatientPageLayout>
  )
}
