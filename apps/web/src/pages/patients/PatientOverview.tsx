import { useId, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ANAMNESIS_MODELS,
  BILLING_MESSAGES,
  formatAmount,
  formatPhone,
  longDateBr,
  PROGRESS_NOTE_MESSAGES,
  saoPauloParts,
  sessionDayBr,
} from '@favo/shared'
import type { Anamnesis, Patient } from '@favo/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import { buttonStyles } from '@/components/ui/index'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { useBillingSummaryQuery } from '@/hooks/queries/useBilling'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes'
import { nowInSaoPaulo } from '@/lib/now'
import { cn } from '@/lib/utils'
import { anamnesisAction } from '@/pages/records/anamnesis-action'
import { anamnesisStatusText } from '@/pages/records/anamnesis-status'
import { AnamnesisFirst } from '@/pages/records/AnamnesisFirst'
import { SectionFailure } from '@/pages/records/SectionFailure'

const LATEST = 3
const LINK = 'rounded-sm text-base font-semibold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** `/patients/:id`: what she looks for between two sessions (SPEC-022, AC-16 to AC-19). */
export function PatientOverview() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  if (!patient.data) return null
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,23.75rem)] lg:gap-12">
      <LatestNotes patientId={id} anamnesis={anamnesis} />
      <div className="min-w-0 space-y-4">
        <NextAppointment next={patient.data.nextAppointment} />
        <Due patientId={id} />
        <FirstGuardian patient={patient.data} />
        <AnamnesisCard patientId={id} anamnesis={anamnesis} />
      </div>
    </div>
  )
}

/** The text is clinical content: cut in three lines, it is only hers to read, as the API answers (SPEC-011, AC-20). */
function LatestNotes({ patientId, anamnesis }: Readonly<{ patientId: string; anamnesis: UseQueryResult<Anamnesis> }>) {
  const query = useProgressNotesQuery(patientId, { page: 1, size: LATEST })
  const notes = query.data?.notes
  const today = nowInSaoPaulo().date
  // Who has no note may still have no anamnesis, which comes first: while that is not known, neither is said
  const loading = query.isPending || (notes?.length === 0 && anamnesis.isPending)
  return (
    <section aria-labelledby="latest-notes" className="min-w-0">
      <h2 id="latest-notes" className="text-lg font-bold text-ink">
        Últimas evoluções
      </h2>
      <div className="mt-3">
        <SectionFailure query={query} />
        {!query.error && loading && <p className="text-sm text-muted">Carregando...</p>}
        {notes?.length === 0 && !loading && (
          <div className="space-y-3">
            {anamnesis.data?.status === 'not_started' ? (
              <AnamnesisFirst patientId={patientId} />
            ) : (
              <p className="text-base text-muted">{PROGRESS_NOTE_MESSAGES.none}</p>
            )}
          </div>
        )}
        {notes && notes.length > 0 && (
          <>
            <ul className="divide-y divide-line border-b border-line">
              {notes.map((note) => (
                <li key={note.id} className="space-y-1 py-4 first:pt-1">
                  <h3 className="text-base font-semibold text-ink">{sessionDayBr(saoPauloParts(note.sessionAt).date, today)}</h3>
                  <p className="line-clamp-3 max-w-[75ch] whitespace-pre-line break-words text-base text-body">{note.text}</p>
                </li>
              ))}
            </ul>
            <Link to={`/patients/${patientId}/notes`} className={cn(LINK, 'mt-4 inline-block')}>
              Ver todas as evoluções
            </Link>
          </>
        )}
      </div>
    </section>
  )
}

interface CardProps {
  title: string
  /** Small above what it names, or the largest text of the card. */
  look?: 'label' | 'title'
  className?: string
  children: ReactNode
}

function Card({ title, look = 'label', className, children }: Readonly<CardProps>) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('min-w-0 rounded-xl p-5', className ?? 'bg-canvas')}>
      <h2 id={id} className={look === 'title' ? 'text-lg font-bold text-ink' : 'text-sm font-semibold text-current'}>
        {title}
      </h2>
      {children}
    </section>
  )
}

function NextAppointment({ next }: Readonly<{ next: Patient['nextAppointment'] }>) {
  if (!next) {
    return (
      <Card title="Próximo atendimento" className="bg-primary-soft text-link">
        <p className="mt-1 text-base text-body">Nenhum atendimento marcado.</p>
      </Card>
    )
  }
  const { date, time } = saoPauloParts(next.start)
  const day = date === nowInSaoPaulo().date ? 'Hoje' : longDateBr(date)
  return (
    <Card title="Próximo atendimento" className="bg-primary-soft text-link">
      <Link
        to={`/schedule/${next.id}`}
        className="mt-1 block rounded-sm text-xl font-bold tracking-[-0.02em] text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {day}, {time}
      </Link>
    </Card>
  )
}

/** Not there when nothing is owed; until that is known, it says that it is loading and never a zero (AC-28). */
function Due({ patientId }: Readonly<{ patientId: string }>) {
  const query = useBillingSummaryQuery({ patientId })
  if (query.data?.counts.due === 0) return null
  return (
    <Card title="Pendente de pagamento" className="bg-warning-soft text-warning">
      {query.data ? (
        <>
          <p className="mt-1 break-words text-3xl font-bold tracking-[-0.02em] text-ink tabular-nums">{formatAmount(query.data.due)}</p>
          <p className="mt-1 text-base text-body">{BILLING_MESSAGES.appointments(query.data.counts.due)}</p>
          <Link to={`/patients/${patientId}/finances`} className={cn(buttonStyles(), 'mt-3 bg-warning hover:bg-ink')}>
            Registrar pagamento
          </Link>
        </>
      ) : (
        <CardWait query={query} />
      )}
    </Card>
  )
}

function CardWait({ query }: Readonly<{ query: UseQueryResult<unknown> }>) {
  return <div className="mt-2">{query.error ? <SectionFailure query={query} /> : <p className="text-sm text-muted">Carregando...</p>}</div>
}

function FirstGuardian({ patient }: Readonly<{ patient: Patient }>) {
  const [guardian] = patient.guardians
  if (!guardian) return null
  return (
    <Card title="Responsável" className="bg-canvas text-muted">
      <p className="mt-1 break-words text-lg font-bold text-ink">
        {guardian.name}, {guardian.relationship.toLowerCase()}
      </p>
      <p className="mt-1 text-base text-body tabular-nums">{formatPhone(guardian.phone)}</p>
    </Card>
  )
}

function AnamnesisCard({ patientId, anamnesis }: Readonly<{ patientId: string; anamnesis: UseQueryResult<Anamnesis> }>) {
  const { data } = anamnesis
  const { label, to } = anamnesisAction(patientId, data?.status ?? 'not_started')
  return (
    <Card title={data?.model ? ANAMNESIS_MODELS[data.model].title : 'Anamnese'} look="title">
      {data ? (
        <>
          <p className="mt-1 text-base text-body">{anamnesisStatusText(data)}</p>
          <Link to={to} className={cn(LINK, 'mt-1 inline-block')}>
            {label}
          </Link>
        </>
      ) : (
        <CardWait query={anamnesis} />
      )}
    </Card>
  )
}
