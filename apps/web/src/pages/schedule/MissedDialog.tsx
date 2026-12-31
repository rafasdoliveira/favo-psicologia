import { CARE_MESSAGES, currentVersion } from '@favo/shared'
import type { Appointment, MissedData } from '@favo/shared'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  buttonStyles,
} from '@/components/ui/index'
import { useCareQuery } from '@/hooks/queries/useCare'

const OUTLINE = buttonStyles({ variant: 'outline' })

interface MissedDialogProps {
  appointment: Appointment
  pending: boolean
  onChoose: (input: MissedData) => void
}

/** "Paciente faltou": says what the contract says, and she decides the charge (SPEC-025, AC-10). */
export function MissedDialog({ appointment, pending, onChoose }: Readonly<MissedDialogProps>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={OUTLINE} disabled={pending}>
        Paciente faltou
      </AlertDialogTrigger>
      <AlertDialogContent>
        <Question appointment={appointment} onChoose={onChoose} />
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Apart, so the care is only read once the question is open. */
function Question({ appointment, onChoose }: Readonly<Omit<MissedDialogProps, 'pending'>>) {
  const care = useCareQuery(appointment.patientId)
  const contract = currentVersion(care.data?.contracts ?? [])
  const contractText = () => {
    if (care.isPending) return 'Carregando...'
    if (!care.data) return 'Não foi possível consultar o contrato.'
    return contract ? CARE_MESSAGES.contractOnMissed(contract.missedCharged) : CARE_MESSAGES.noContract
  }
  // What the contract says is the one that stands out
  const usual = contract && !contract.missedCharged ? 1 : 0
  // Only with the contract known, or known to be out of reach: an option that arrives later would move the others
  const actions = care.isPending ? [] : [
    { label: 'Sem aviso, cobrar', input: { notified: false, charge: true } },
    ...(!care.data || (contract && !contract.missedCharged) ? [{ label: 'Sem aviso, não cobrar', input: { notified: false, charge: false } }] : []),
    { label: 'Com aviso, não cobrar', input: { notified: true, charge: false } },
  ]
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="break-words">{appointment.patientName} faltou?</AlertDialogTitle>
        <AlertDialogDescription>{contractText()}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="flex flex-col gap-2">
        {actions.map(({ label, input }, index) => (
          <AlertDialogAction key={label} className={buttonStyles({ variant: index === usual ? 'default' : 'outline' })} onClick={() => onChoose(input)}>
            {label}
          </AlertDialogAction>
        ))}
        <AlertDialogCancel className={OUTLINE}>Voltar</AlertDialogCancel>
      </div>
    </>
  )
}
