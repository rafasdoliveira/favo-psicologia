import { useEffect, useRef, useState } from 'react'

type Outcome = 'saved' | 'refused'

/** The fields are disabled while saving, which drops the focus: gives it back to the first field refused, or to the button. */
export function useFocusAfterSaving(isPending: boolean) {
  const form = useRef<HTMLFormElement>(null)
  const [outcome, setOutcome] = useState<{ kind: Outcome } | null>(null)

  useEffect(() => {
    if (!outcome || isPending || !form.current) return
    setOutcome(null)
    // She may have gone on to something else while it was saving
    const { activeElement } = document
    if (activeElement !== document.body && !form.current.contains(activeElement)) return
    const refused = outcome.kind === 'refused' && form.current.querySelector<HTMLElement>('[aria-invalid="true"]')
    const target = refused || form.current.querySelector<HTMLElement>('[type="submit"]')
    target?.focus()
  }, [outcome, isPending])

  return { form, focusAfter: (kind: Outcome) => setOutcome({ kind }) }
}
