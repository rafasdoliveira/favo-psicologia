import { Link } from 'react-router-dom'
import { ANAMNESIS_STATUS_LABELS, contractStep, currentVersion, formatDateBr, saoPauloParts } from '@favo/shared'
import type { Anamnesis, Care } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { carePath } from './care-status'

interface CareStartProps {
  patientId: string
  care: Care
  anamnesis: Anamnesis
}

export function stepsDone({ contracts, goals }: Care, { status }: Anamnesis) {
  return [contracts.length > 0, goals.length > 0, status === 'finished'].filter(Boolean).length
}

/** "Para começar": what a new care usually has, none of it mandatory (SPEC-025, AC-1 to AC-3). */
export function CareStart({ patientId, care, anamnesis }: Readonly<CareStartProps>) {
  const path = carePath(patientId)
  const closing = useDrawerLink(`${path}/closing`)
  const contract = currentVersion(care.contracts)
  const goals = currentVersion(care.goals)
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,23.75rem)] lg:gap-12">
      <section aria-labelledby="care-steps" className="min-w-0">
        <h2 id="care-steps" className="text-lg font-bold text-ink">
          Para começar
        </h2>
        <ol className="mt-2 divide-y divide-line border-b border-line">
          <Step
            title="Contrato"
            text={contract ? contractStep(contract) : 'O que foi combinado: valor, frequência, faltas e sigilo.'}
            done={contract && 'Registrado'}
            to={`${path}/contract`}
            opensDrawer
            action={contract ? 'Ver contrato' : 'Registrar contrato'}
          />
          <Step
            title="Demanda e objetivos"
            text={
              goals
                ? `Definidos em ${formatDateBr(saoPauloParts(goals.savedAt).date)}.${goals.reviewOn ? ` Rever em ${formatDateBr(goals.reviewOn)}.` : ''}`
                : 'O que trouxe a pessoa e o que vocês vão trabalhar.'
            }
            done={goals && 'Definidos'}
            to={`${path}/goals`}
            opensDrawer
            action={goals ? 'Rever objetivos' : 'Definir objetivos'}
          />
          <Step
            title="Anamnese"
            text={anamnesis.status === 'not_started' ? 'Necessária antes da primeira evolução.' : `${ANAMNESIS_STATUS_LABELS[anamnesis.status]}.`}
            done={anamnesis.status === 'finished' && 'Finalizada'}
            to={`/patients/${patientId}/anamnesis`}
            action={{ not_started: 'Iniciar anamnese', incomplete: 'Continuar anamnese', finished: 'Ver anamnese' }[anamnesis.status]}
          />
        </ol>
      </section>
      <div className="space-y-4">
        <div className="space-y-1 rounded-xl bg-canvas p-5">
          <h2 className="text-sm font-semibold text-link">Andamento</h2>
          <p className="text-lg font-bold text-ink">{stepsDone(care, anamnesis)} de 3 feitos</p>
          <p className="text-base text-body">O que você registrar aqui forma a história do acompanhamento.</p>
        </div>
        <Link {...closing} className="inline-block text-base font-semibold text-link hover:underline">
          Encerrar acompanhamento
        </Link>
      </div>
    </div>
  )
}

interface StepProps {
  title: string
  text: string
  /** What it says once done. */
  done?: string | false
  to: string
  /** Over this page, which the form of the anamnesis is not. */
  opensDrawer?: boolean
  action: string
}

function Step({ title, text, done, to, opensDrawer = false, action }: Readonly<StepProps>) {
  const drawer = useDrawerLink(to)
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 flex-1 basis-60">
        <h3 className="text-base font-semibold text-ink">
          {title}
          {done && <span className="ml-2 inline-block rounded bg-primary-soft px-2 py-0.5 text-xs font-medium text-link">{done}</span>}
        </h3>
        <p className="mt-0.5 break-words text-base text-body">{text}</p>
      </div>
      <Link {...(opensDrawer ? drawer : { to })} className={cn(buttonStyles({ variant: 'soft' }), 'w-full sm:w-auto')}>
        {action}
      </Link>
    </li>
  )
}
