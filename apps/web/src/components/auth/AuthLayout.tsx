import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { CircleCheck } from 'lucide-react'
import { buttonStyles } from '@/components/ui/index'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'

interface AuthLayoutProps {
  title: string
  /** When the title says what the button she chose did, and that button is gone. */
  titleTakesFocus?: boolean
  /** The way back, above the title. */
  back?: ReactNode
  children: ReactNode
}

/** Frame of the screens a person sees before signing in; the brand panel only where there is room for it (SPEC-020). */
export function AuthLayout({ title, titleTakesFocus = false, back, children }: Readonly<AuthLayoutProps>) {
  const wide = useWideScreen()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (titleTakesFocus) heading.current?.focus()
  }, [titleTakesFocus, title])
  return (
    <div className="flex min-h-dvh bg-surface">
      {wide && <BrandPanel />}
      <main className="flex min-w-0 flex-1 justify-center px-5 py-12 lg:items-center lg:px-10">
        <div className="w-full max-w-[26.25rem]">
          {!wide && <p className="mb-10 text-2xl font-bold tracking-[-0.02em] text-primary-strong">Favo</p>}
          {back && <div className="mb-4">{back}</div>}
          <h1 ref={heading} tabIndex={titleTakesFocus ? -1 : undefined} className="page-title mb-6 focus:outline-none">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}

/** The points of a hexagon standing on its tip, `dx` and `dy` away from the first one. */
function hexagon(dx: number, dy: number) {
  const points = [[430, 238], [302, 164], [302, 16], [430, -58], [558, 16], [558, 164]]
  return points.map(([x, y]) => `${x + dx},${y + dy}`).join(' ')
}

function BrandPanel() {
  return (
    <aside className="sticky top-0 flex h-dvh w-[41.6%] shrink-0 flex-col justify-end overflow-hidden bg-brand p-16 text-brand-on">
      <svg viewBox="0 0 600 900" preserveAspectRatio="xMaxYMin slice" aria-hidden="true" className="absolute inset-0 h-full w-full fill-none stroke-scheduled/50 stroke-[3]">
        <polygon points={hexagon(0, 0)} className="fill-primary stroke-scheduled" />
        <polygon points={hexagon(260, 0)} />
        <polygon points={hexagon(-130, 226)} />
        <polygon points={hexagon(130, 226)} />
        <polygon points={hexagon(0, 452)} />
      </svg>
      <p className="relative text-5xl font-bold tracking-[-0.03em]">Favo</p>
      <p className="relative mt-4 max-w-sm text-lg font-semibold text-scheduled">Agenda, prontuário e financeiro do consultório em um só lugar.</p>
    </aside>
  )
}

interface ResultProps {
  children: ReactNode
  /** When it takes the place of the form that had the focus. */
  takesFocus?: boolean
}

function useTakeFocus(target: RefObject<HTMLElement>, takesFocus: boolean) {
  useEffect(() => {
    if (takesFocus) target.current?.focus()
  }, [target, takesFocus])
}

/** Announced at each refusal; `form` is the id of the one it belongs to, when it is outside of it. */
export function FormAlert({ children, takesFocus = false, form }: Readonly<ResultProps & { form?: string }>) {
  const alert = useRef<HTMLParagraphElement>(null)
  const [refusals, setRefusals] = useState(0)
  useTakeFocus(alert, takesFocus)

  // Refused again with the same text, nothing would change for a screen reader: a new element is announced again
  useEffect(() => {
    const shownAt = performance.now()
    const announce = ({ target, timeStamp }: SubmitEvent) => {
      // The submit that brought the alert may still be on its way here: that refusal is already announced
      if (timeStamp <= shownAt) return
      const own = form ? document.getElementById(form) : alert.current?.closest('form')
      if (target === own) setRefusals((count) => count + 1)
    }
    // On the document, after React ran the form: an alert taken away by this submit is no longer listening
    document.addEventListener('submit', announce)
    return () => document.removeEventListener('submit', announce)
  }, [form])

  return (
    <p key={refusals} ref={alert} role="alert" tabIndex={takesFocus ? -1 : undefined} className="focus:outline-none text-sm text-danger bg-danger-soft border border-danger/30 rounded-lg px-3 py-2">
      {children}
    </p>
  )
}

export function Notice({ children, takesFocus = false }: Readonly<ResultProps>) {
  const notice = useRef<HTMLOutputElement>(null)
  useTakeFocus(notice, takesFocus)
  return (
    <output ref={notice} tabIndex={takesFocus ? -1 : undefined} className="relative block rounded-lg border border-line bg-canvas py-3 pl-11 pr-3 text-sm text-body focus:outline-none">
      {/* Its colors are close to the ones of an error: the icon tells them apart at a glance */}
      <CircleCheck className="absolute left-3 top-3 h-5 w-5 text-link" aria-hidden="true" />
      {children}
    </output>
  )
}

/** A link that looks like the main button of these screens. */
export const buttonLink = cn(buttonStyles(), 'w-full')
