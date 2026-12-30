import type { ReactNode } from 'react'
import { BILLING_MESSAGES, formatAmount, formatDateBr, greeting, HOME_MESSAGES, longDateBr, monthName, recentDay, saoPauloParts } from '@favo/shared'
import type { Home, HomeNext } from '@favo/shared'
import { Link } from 'react-router-dom'
import { LoadFailure } from '@/components/LoadFailure'
import { buttonStyles } from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useHomeQuery } from '@/hooks/queries/useHome'
import { cn } from '@/lib/utils'

/** `/home`: the first page of the psychologist, with what needs attention now (SPEC-021). */
export function HomePage() {
  const { user } = useAuth()
  const query = useHomeQuery()
  const now = saoPauloParts(new Date())
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title break-words">
            {greeting(now.time)}, {user?.name.trim().split(/\s+/)[0]}
          </h1>
          <p className="mt-1 text-base text-muted">{longDateBr(now.date)}</p>
        </div>
        <Link to="/schedule/new" className={cn(buttonStyles({ variant: 'outline' }), 'w-full sm:w-auto')}>
          Novo atendimento
        </Link>
      </div>
      {query.data ? <Attention home={query.data} today={now.date} /> : <Waiting failed={query.isError} onRetry={() => void query.refetch()} />}
    </div>
  )
}

function Waiting({ failed, onRetry }: Readonly<{ failed: boolean; onRetry: () => void }>) {
  return failed ? <LoadFailure onRetry={onRetry} /> : <p className="text-sm text-muted">Carregando...</p>
}

function Attention({ home, today }: Readonly<{ home: Home; today: string }>) {
  const { month, due, patients, notes, reviews } = home
  const thisMonth = monthName(today)
  return (
    <>
      <Highlight next={home.next} />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Figure label={`Atendimentos em ${thisMonth}`} value={month.appointments.toLocaleString('pt-BR')} detail={HOME_MESSAGES.progress(month.done, month.upcoming)} />
        <Figure label={`Recebido em ${thisMonth}`} value={formatAmount(month.received)} detail={HOME_MESSAGES.paid(month.paid)} />
        <Figure label="Pendente" value={formatAmount(due.amount)} detail={HOME_MESSAGES.due(due.appointments, due.patients)} warns={due.patients > 0} />
        <Figure label="Pacientes ativos" value={patients.active.toLocaleString('pt-BR')} detail={HOME_MESSAGES.incomplete(patients.incompleteAnamneses)} />
      </dl>
      <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
        <List
          title="Hoje"
          summary={BILLING_MESSAGES.appointments(home.today.length)}
          empty={HOME_MESSAGES.noSessions}
          total={home.today.length}
          rows={home.today.map(({ id, patientName, start }) => ({ key: id, to: `/schedule/${id}`, name: patientName, detail: saoPauloParts(start).time }))}
        />
        <List
          title="Evoluções a escrever"
          summary={HOME_MESSAGES.notes(notes.total)}
          empty={HOME_MESSAGES.noNotes}
          total={notes.total}
          rows={notes.first.map(({ appointmentId, patientId, patientName, start }) => ({
            key: appointmentId,
            to: `/patients/${patientId}/notes/new?appointmentId=${appointmentId}`,
            name: patientName,
            detail: recentDay(saoPauloParts(start).date, today),
          }))}
        />
        <List
          title="A receber"
          summary={`${formatAmount(due.amount)} pendentes`}
          empty={HOME_MESSAGES.noneDue}
          total={due.patients}
          rows={due.first.map(({ patientId, patientName, amount }) => ({ key: patientId, to: `/patients/${patientId}`, name: patientName, detail: formatAmount(amount) }))}
        />
        {reviews.total > 0 && (
          <List
            title="Objetivos a rever"
            summary={HOME_MESSAGES.reviews(reviews.total)}
            empty=""
            total={reviews.total}
            rows={reviews.first.map(({ patientId, patientName, reviewOn }) => ({ key: patientId, to: `/patients/${patientId}/care`, name: patientName, detail: formatDateBr(reviewOn) }))}
          />
        )}
      </div>
    </>
  )
}

const ON_PINK = 'relative overflow-hidden rounded-xl bg-scheduled p-5 lg:px-10 lg:py-9'

function Highlight({ next }: Readonly<{ next: HomeNext | null }>) {
  if (!next) {
    return (
      <section aria-label="Próximo atendimento" className={ON_PINK}>
        <p className="text-lg font-semibold text-ink">{HOME_MESSAGES.noNext}</p>
        <Link to="/schedule" className={cn(buttonStyles(), 'mt-4 w-auto')}>
          Ver agenda
        </Link>
      </section>
    )
  }
  const { patientId, patientName, start, age, guardian } = next
  return (
    <section aria-label="Próximo atendimento" className={ON_PINK}>
      <Hexagons />
      <div className="relative lg:max-w-[62%]">
        <p className="text-base font-semibold text-link">{HOME_MESSAGES.next(saoPauloParts(start).time)}</p>
        <p className="mt-1 break-words text-2xl font-bold tracking-[-0.02em] text-ink lg:text-5xl lg:leading-tight">{patientName}</p>
        <p className="mt-1 break-words text-base text-body">
          {age === 1 ? '1 ano' : `${age} anos`}
          {guardian && `. Responsável: ${guardian.name}, ${guardian.relationship.toLowerCase()}`}
        </p>
        <Link to={`/patients/${patientId}`} className={cn(buttonStyles(), 'mt-4 w-auto')}>
          Abrir ficha
        </Link>
      </div>
    </section>
  )
}

/** The mark of the brand, only where it does not take room from the text. */
function Hexagons() {
  return (
    <svg viewBox="0 0 330 254" aria-hidden="true" className="absolute inset-y-0 right-0 hidden h-full fill-none stroke-surface stroke-[4] lg:block">
      <polygon points="66,108 2,71 2,-3 66,-40 130,-3 130,71" className="fill-surface/50" />
      <polygon points="196,184 132,147 132,73 196,36 260,73 260,147" />
      <polygon points="326,108 262,71 262,-3 326,-40 390,-3 390,71" />
      <polygon points="66,260 2,223 2,149 66,112 130,149 130,223" />
      <polygon points="326,260 262,223 262,149 326,112 390,149 390,223" className="fill-surface/50" />
    </svg>
  )
}

function Figure({ label, value, detail, warns = false }: Readonly<{ label: string; value: string; detail: string; warns?: boolean }>) {
  return (
    <div className={cn('min-w-0 rounded-xl p-4 lg:p-5', warns ? 'bg-warning-soft' : 'bg-canvas')}>
      <dt className={cn('text-sm font-medium', warns ? 'text-warning' : 'text-muted')}>{label}</dt>
      <dd>
        <span className="block break-words text-xl font-bold tracking-[-0.02em] text-ink tabular-nums lg:text-3xl">{value}</span>
        <span className="mt-1 block text-sm text-body">{detail}</span>
      </dd>
    </div>
  )
}

interface Row {
  key: string
  to: string
  name: string
  detail: ReactNode
}

function List({ title, summary, empty, total, rows }: Readonly<{ title: string; summary: string; empty: string; total: number; rows: Row[] }>) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {total === 0 ? (
        <p className="mt-3 border-t border-line pt-3 text-base text-muted">{empty}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{summary}</p>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {rows.map(({ key, to, name, detail }) => (
              <li key={key}>
                <Link
                  to={to}
                  className="flex items-center justify-between gap-4 rounded-sm py-3 text-base text-ink hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="min-w-0 truncate font-medium" title={name}>
                    {name}
                  </span>
                  <span className="shrink-0 text-muted tabular-nums">{detail}</span>
                </Link>
              </li>
            ))}
          </ul>
          {total > rows.length && <p className="border-t border-line pt-3 text-sm text-muted">{HOME_MESSAGES.more(total - rows.length)}</p>}
        </>
      )}
    </section>
  )
}
