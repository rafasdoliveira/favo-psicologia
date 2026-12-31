import { greeting, longDateBr } from '@favo/shared'
import { nowInSaoPaulo } from '@/lib/now'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function Greeting({ name, withYear = false }: Readonly<{ name?: string; withYear?: boolean }>) {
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

/** The figures side by side, two by two on the phone. */
export const FIGURES = 'grid grid-cols-2 gap-3 lg:gap-4'

interface FigureProps {
  label: string
  value: string
  detail: string
  warns?: boolean
  /** The page it opens. */
  to?: string
}

export function Figure({ label, value, detail, warns = false, to }: Readonly<FigureProps>) {
  return (
    <div className={cn('relative min-w-0 rounded-xl p-3 focus-within:ring-2 focus-within:ring-primary sm:p-4 lg:p-5', warns ? 'bg-warning-soft' : 'bg-canvas')}>
      <dt className={cn('text-sm font-medium', warns ? 'text-warning' : 'text-muted')}>{label}</dt>
      <dd>
        <span className="block whitespace-nowrap text-xl font-bold tracking-[-0.02em] text-ink tabular-nums max-sm:text-[clamp(1rem,5vw,1.25rem)] lg:text-3xl">
          {to ? (
            <Link to={to} aria-label={`${label}: ${value}`} className="after:absolute after:inset-0 focus:outline-none">
              {value}
            </Link>
          ) : (
            value
          )}
        </span>
        <span className="mt-1 block text-sm text-body">{detail}</span>
      </dd>
    </div>
  )
}
