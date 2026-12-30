import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { CARE_MESSAGES } from '@favo/shared'
import type { Care } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Drawer, DrawerBody } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useCareQuery } from '@/hooks/queries/useCare'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { DrawerLoading } from '@/pages/records/DrawerLoading'
import { carePath, isClosed } from './care-status'
import { ClosingForm } from './ClosingForm'
import { ContractForm } from './ContractForm'
import { GoalsForm } from './GoalsForm'
import { ReferralForm } from './ReferralForm'

/** What each form of the care receives. */
export interface CareFormProps {
  patientId: string
  care: Care
  onSaved: (message: string) => void
}

const FORMS = {
  contract: { Form: ContractForm, title: (care?: Care) => (care?.contracts.length ? 'Contrato' : 'Registrar contrato') },
  goals: { Form: GoalsForm, title: (care?: Care) => (care?.goals.length ? 'Rever objetivos' : 'Demanda e objetivos') },
  referral: { Form: ReferralForm, title: () => 'Registrar encaminhamento' },
  closing: { Form: ClosingForm, title: () => 'Encerrar acompanhamento' },
}

/** `/patients/:id/care/<form>`: one form of the care, over the page it was opened from (SPEC-025). */
export function CareDrawer({ form }: Readonly<{ form: keyof typeof FORMS }>) {
  const { id = '' } = useParams()
  const care = useCareQuery(id)
  const { close, leaveTo } = useDrawerExit(carePath(id))
  const { Form, title } = FORMS[form]
  // As it was found: closing the care here does not take its own form off the screen while it is saved
  const [closed, setClosed] = useState<boolean>()
  if (care.data && closed === undefined) setClosed(isClosed(care.data))
  const saved = (message: string) => {
    notifySuccess(message)
    leaveTo(carePath(id))
  }
  return (
    <Drawer title={title(care.data)} onClose={close}>
      {care.data && closed === false ? (
        <Form patientId={id} care={care.data} onSaved={saved} />
      ) : (
        <DrawerBody>
          {care.data ? <FormAlert>{CARE_MESSAGES.closed}</FormAlert> : <DrawerLoading queries={[care]} />}
        </DrawerBody>
      )}
    </Drawer>
  )
}
