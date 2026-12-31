import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BILLING_MESSAGES, CARE_FREQUENCY_LABELS, CARE_MESSAGES, currentVersion, formatAmount, formatDateBr, longDateBr, saoPauloParts } from '@favo/shared'
import type { Care } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button, buttonStyles } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useResumeCare } from '@/hooks/mutations/useCareMutations'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { readFailure } from '@/pages/schedule/form-parts'
import { carePath, careStatus, isClosed } from './care-status'
import { careHistory, type HistoryEntry } from './history'

const LINK = 'inline-block text-base font-semibold text-link hover:underline'

/** The history of the care, with what is in force now beside it (SPEC-025, AC-5 to AC-9 and AC-19). */
export function CareOverview({ patientId, care }: Readonly<{ patientId: string; care: Care }>) {
  const closed = isClosed(care)
  const referral = useDrawerLink(`${carePath(patientId)}/referral`)
  const closing = useDrawerLink(`${carePath(patientId)}/closing`)
  const title = useRef<HTMLHeadingElement>(null)
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,23.75rem)] lg:gap-12">
      <section aria-labelledby="care-history" className="min-w-0 space-y-4">
        <h2 id="care-history" ref={title} tabIndex={-1} className="text-lg font-bold text-ink focus:outline-none">
          História do acompanhamento
        </h2>
        <ol className="relative space-y-5 before:absolute before:inset-y-2 before:left-[0.4375rem] before:w-px before:bg-line">
          {careHistory(care).map((entry) => (
            <Entry key={entry.key} entry={entry} />
          ))}
          {!closed && (
            <li className="relative pl-7">
              <Dot current />
              <p className="text-base font-semibold text-link">Em acompanhamento</p>
            </li>
          )}
        </ol>
        {closed ? (
          // The button gives place to the actions of an open care
          <Resume patientId={patientId} onResumed={() => title.current?.focus()} />
        ) : (
          <div className="flex flex-wrap gap-3 border-t border-line pt-4">
            <Link {...referral} className={buttonStyles({ variant: 'soft' })}>
              Registrar encaminhamento
            </Link>
            <Link {...closing} className={buttonStyles({ variant: 'outline' })}>
              Encerrar acompanhamento
            </Link>
          </div>
        )}
      </section>
      {/* On the phone, what is in force comes before a history that may be long */}
      <div className="order-first min-w-0 space-y-4 lg:order-none">{closed ? <WhenClosed care={care} /> : <InForce patientId={patientId} care={care} />}</div>
    </div>
  )
}

function Dot({ current = false }: Readonly<{ current?: boolean }>) {
  return <span aria-hidden="true" className={cn('absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full border-2 border-primary', current ? 'bg-primary' : 'bg-surface')} />
}

function Entry({ entry }: Readonly<{ entry: HistoryEntry }>) {
  return (
    <li className="relative space-y-1 pl-7">
      <Dot />
      <h3 className="text-base font-semibold text-ink">{entry.title}</h3>
      <p className="text-xs text-muted">{formatDateBr(entry.date)}</p>
      {entry.text && <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{entry.text}</p>}
      {entry.version && (
        <details className="text-sm">
          <summary className="cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Ver versão completa
          </summary>
          <dl className="mt-2 space-y-2 rounded-lg bg-canvas p-3">
            {entry.version.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="whitespace-pre-wrap break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  )
}

function Resume({ patientId, onResumed }: Readonly<{ patientId: string; onResumed: () => void }>) {
  const resume = useResumeCare(patientId)
  const [error, setError] = useState('')
  const start = async () => {
    dismissNotices()
    setError('')
    try {
      await resume.mutateAsync()
    } catch (failure) {
      const read = readFailure(failure)
      if ('message' in read) setError(read.message)
      return
    }
    // Not a callback of `mutate`: the care read again takes this button off the screen first
    notifySuccess(CARE_MESSAGES.resumed)
    onResumed()
  }
  return (
    <div className="space-y-3 border-t border-line pt-4">
      {error && <FormAlert>{error}</FormAlert>}
      <Button onClick={() => void start()} disabled={resume.isPending}>
        {resume.isPending ? 'Salvando...' : 'Retomar acompanhamento'}
      </Button>
    </div>
  )
}

function InForce({ patientId, care }: Readonly<{ patientId: string; care: Care }>) {
  const reviewGoals = useDrawerLink(`${carePath(patientId)}/goals`)
  const seeContract = useDrawerLink(`${carePath(patientId)}/contract`)
  const goals = currentVersion(care.goals)
  const contract = currentVersion(care.contracts)
  const { total, latest } = care.withoutNote
  return (
    <>
      <Card title="Objetivos atuais" soft>
        <p className="whitespace-pre-wrap break-words">{goals?.goals ?? CARE_MESSAGES.noGoals}</p>
        {goals?.reviewOn && <p className="text-muted">Rever em {formatDateBr(goals.reviewOn)}.</p>}
        <Link {...reviewGoals} className={LINK}>
          {goals ? 'Rever objetivos' : 'Definir objetivos'}
        </Link>
      </Card>
      <Card title="Contrato">
        {contract ? (
          <>
            <p className="text-lg font-bold text-ink">{formatAmount(contract.fee)} por sessão</p>
            <p>
              {CARE_FREQUENCY_LABELS[contract.frequency]}. Falta sem aviso {contract.missedCharged ? '' : 'não '}é cobrada.
            </p>
          </>
        ) : (
          <p>{CARE_MESSAGES.noContract}</p>
        )}
        <Link {...seeContract} className={LINK}>
          {contract ? 'Ver contrato' : 'Registrar contrato'}
        </Link>
      </Card>
      {latest && (
        <Card title="Sem registro">
          <p className="text-lg font-bold text-ink">{BILLING_MESSAGES.appointments(total)}</p>
          <Link to={`/schedule/${latest.appointmentId}`} className={LINK}>
            Ver {dayAndMonth(latest.start)}
          </Link>
        </Card>
      )}
      {/* With sessions without a word about them, "Nenhuma falta" would say too much */}
      {(care.missed.length > 0 || total === 0) && <Presence missed={care.missed.length} />}
    </>
  )
}

function WhenClosed({ care }: Readonly<{ care: Care }>) {
  return (
    <>
      <Card title="Situação">
        <p className="text-lg font-bold text-ink">{careStatus(care)}</p>
        <p>Saiu da lista de pacientes ativos. O prontuário continua guardado.</p>
      </Card>
      <Card title="Pendente de pagamento">
        <p className="text-lg font-bold text-ink">{formatAmount(care.due.amount)}</p>
        <p>{BILLING_MESSAGES.appointments(care.due.appointments)}</p>
      </Card>
      <Presence missed={care.missed.length} />
    </>
  )
}

function Presence({ missed }: Readonly<{ missed: number }>) {
  return (
    <Card title="Presença">
      <p>{CARE_MESSAGES.absences(missed)}</p>
    </Card>
  )
}

function Card({ title, soft = false, children }: Readonly<{ title: string; soft?: boolean; children: ReactNode }>) {
  return (
    <section aria-label={title} className={cn('min-w-0 space-y-1.5 rounded-xl p-5 text-base text-body', soft ? 'bg-primary-soft' : 'bg-canvas')}>
      <h2 className="text-sm font-semibold text-link">{title}</h2>
      {children}
    </section>
  )
}

/** "14 de dezembro" */
function dayAndMonth(instant: string) {
  return longDateBr(saoPauloParts(instant).date).split(', ')[1]
}
