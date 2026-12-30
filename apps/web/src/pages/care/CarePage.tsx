import { useParams } from 'react-router-dom'
import type { Anamnesis, Care } from '@favo/shared'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { useCareQuery } from '@/hooks/queries/useCare'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { CareOverview } from './CareOverview'
import { CareStart, stepsDone } from './CareStart'
import { isClosed } from './care-status'

/** Neither the contract nor the goals are mandatory: anything else that happened takes the page to the history (AC-5). */
function isStarting(care: Care, anamnesis: Anamnesis) {
  const nothingHappened = !care.firstSession && [care.missed, care.referrals, care.closings].every((list) => list.length === 0)
  return !isClosed(care) && nothingHappened && stepsDone(care, anamnesis) < 3
}

/** `/patients/:id/care`: the care of a patient, from the contract to the closing (SPEC-025). */
export function CarePage() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const care = useCareQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  if (!patient.data || !care.data || !anamnesis.data) return <RecordLoading patientId={id} queries={[patient, care, anamnesis]} />
  return (
    <PatientPageLayout patient={patient.data} title="Acompanhamento">
      {isStarting(care.data, anamnesis.data) ? (
        <CareStart patientId={id} care={care.data} anamnesis={anamnesis.data} />
      ) : (
        <CareOverview patientId={id} care={care.data} />
      )}
    </PatientPageLayout>
  )
}
