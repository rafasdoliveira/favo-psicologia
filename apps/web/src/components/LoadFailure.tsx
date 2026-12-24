import { AUTH_MESSAGES } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'

/** In place of what did not load: a total of zero would read as nothing to receive (SPEC-008, AC-21). */
export function LoadFailure({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="space-y-2">
      <FormAlert>{AUTH_MESSAGES.unexpected}</FormAlert>
      <Button type="button" variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  )
}
