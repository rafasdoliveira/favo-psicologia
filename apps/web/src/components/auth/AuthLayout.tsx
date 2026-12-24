import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Brain } from 'lucide-react'
import { buttonStyles, Card, CardContent } from '@/components/ui/index'
import { cn } from '@/lib/utils'

/** Frame of the screens a person sees before signing in. */
export function AuthLayout({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/25 mb-3">
            <Brain className="h-6 w-6 text-primary-strong" />
          </div>
          <p className="text-2xl font-semibold text-ink">Favo</p>
          <h1 className="text-base text-muted mt-1">{title}</h1>
        </div>
        <Card>
          <CardContent className="p-6">{children}</CardContent>
        </Card>
      </div>
    </div>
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
    <output ref={notice} tabIndex={takesFocus ? -1 : undefined} className="focus:outline-none block text-sm text-body bg-primary-soft/60 border border-primary/30 rounded-lg px-3 py-3">
      {children}
    </output>
  )
}

/** A link that looks like the main button of these screens. */
export const buttonLink = cn(buttonStyles(), 'w-full')
