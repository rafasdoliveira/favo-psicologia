import type { ReactNode } from 'react'
import { BILLING_MESSAGES, formatAmount, formatDateBr, greeting, HOME_MESSAGES, longDateBr, monthName, recentDay, saoPauloParts } from '@favo/shared'
import type { Home, HomeNext } from '@favo/shared'
import { Link } from 'react-router-dom'
import { useOwnName } from '@/components/AppMenu'
import { LoadFailure } from '@/components/LoadFailure'
import { buttonStyles } from '@/components/ui/index'
import { useAuth } from '@/contexts/AuthContext'
import { useHomeQuery } from '@/hooks/queries/useHome'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { nowInSaoPaulo } from '@/lib/now'
import { cn } from '@/lib/utils'
import { years } from '@/pages/patients/format'

/** `/home`: the first page of who signs in, by what the account does (SPEC-021, SPEC-032). */
export function HomePage() {
  const { seesPatients } = useAuth()
  return seesPatients ? <PatientsHome /> : <RoomsHome />
}

function Greeting({ name, withYear = false }: Readonly<{ name?: string; withYear?: boolean }>) {
  const now = nowInSaoPaulo()
  return (
    <div className="min-w-0">
      <h1 className="page-title break-words">
        {greeting(now.time)}, {name}
      </h1>
      <p className="mt-1 text-base text-muted">{withYear ? `${longDateBr(now.date)} de ${now.date.slice(0, 4)}` : longDateBr(now.date)}</p>
    </div>
  )
}

/** Who only sublets rooms is greeted by the name of the place, whole (SPEC-032, AC-10). */
function RoomsHome() {
  return <Greeting name={useOwnName()} withYear />
}

/** What needs the attention of the psychologist now (SPEC-021). */
function PatientsHome() {
  const { user } = useAuth()
  const query = useHomeQuery()
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Greeting name={user?.name.trim().split(/\s+/)[0]} />
        <Link {...useDrawerLink('/schedule/new')} className={cn(buttonStyles({ variant: 'outline' }), 'w-full sm:w-auto')}>
          Novo atendimento
        </Link>
      </div>
      {query.isError && <LoadFailure onRetry={() => void query.refetch()} />}
      {query.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {query.data && <Attention home={query.data} today={nowInSaoPaulo().date} />}
    </div>
  )
}

function Attention({ home, today }: Readonly<{ home: Home; today: string }>) {
  const { month, due, patients, notes, reviews } = home
  const thisMonth = monthName(today)
  return (
    <>
      <Highlight next={home.next} />
      <dl className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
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

/** One structure for both cases, so the focus stays on the link when the last session of the day starts. */
function Highlight({ next }: Readonly<{ next: HomeNext | null }>) {
  return (
    <section aria-labelledby="home-next" className={ON_PINK}>
      {next && <Hexagons />}
      <div className="relative lg:max-w-[62%]">
        <h2 id="home-next" className={next ? 'text-base font-semibold text-link' : 'text-lg font-semibold text-ink'}>
          {next ? HOME_MESSAGES.next(saoPauloParts(next.start).time) : HOME_MESSAGES.noNext}
        </h2>
        {next && <NextPatient next={next} />}
        <Link to={next ? `/patients/${next.patientId}` : '/schedule'} className={cn(buttonStyles(), 'mt-4 w-auto')}>
          {next ? 'Abrir ficha' : 'Ver agenda'}
        </Link>
      </div>
    </section>
  )
}

function NextPatient({ next: { patientName, age, guardian } }: Readonly<{ next: HomeNext }>) {
  return (
    <>
      <p className="mt-1 line-clamp-3 break-words text-2xl font-bold tracking-[-0.02em] text-ink lg:text-5xl lg:leading-tight" title={patientName}>
        {patientName}
      </p>
      <p className="mt-1 break-words text-base text-body">
        {years(age)}
        {guardian && `. Responsável: ${guardian.name}, ${guardian.relationship.toLowerCase()}`}
      </p>
    </>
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
    <div className={cn('min-w-0 rounded-xl p-3 sm:p-4 lg:p-5', warns ? 'bg-warning-soft' : 'bg-canvas')}>
      <dt className={cn('text-sm font-medium', warns ? 'text-warning' : 'text-muted')}>{label}</dt>
      <dd>
        <span className="block whitespace-nowrap text-xl font-bold tracking-[-0.02em] text-ink tabular-nums max-sm:text-[clamp(1rem,5vw,1.25rem)] lg:text-3xl">{value}</span>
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
