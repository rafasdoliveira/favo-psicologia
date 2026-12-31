import type { MouseEvent } from 'react'
import { AUTH_MESSAGES } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'

/** In place of what did not load: a total of zero would read as nothing to receive (SPEC-008, AC-21). */
export function LoadFailure({ onRetry, message = AUTH_MESSAGES.unexpected }: Readonly<{ onRetry: () => void; message?: string }>) {
  const retry = (event: MouseEvent<HTMLElement>) => {
    // The button leaves the screen: the focus goes to the title of what loads again, unless the page has another place for it
    const part = event.currentTarget.closest<HTMLElement>('section, [role="dialog"], main')
    const target = part?.querySelector<HTMLElement>('h1, h2, h3') ?? part
    if (target) {
      target.tabIndex = -1
      target.focus()
    }
    onRetry()
  }
  return (
    <div className="space-y-2">
      <FormAlert>{message}</FormAlert>
      <Button type="button" variant="outline" onClick={retry}>
        Tentar novamente
      </Button>
    </div>
  )
}
