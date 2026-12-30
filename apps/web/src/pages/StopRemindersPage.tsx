import { useSearchParams } from 'react-router-dom'
import { REMINDER_MESSAGES } from '@favo/shared'
import { AuthLayout, FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useStopReminders } from '@/hooks/mutations/useScheduleMutations'
import { failureOf } from '@/pages/account/failure'

/** `/stop-reminders?token=`: opening it stops nothing, since some e-mail programs open the links by themselves (SPEC-031, AC-18). */
export function StopRemindersPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const stop = useStopReminders(token)

  if (stop.isSuccess) {
    return (
      <AuthLayout title="Lembretes cancelados">
        <output className="block text-sm text-body">
          Você não recebe mais lembretes. Você já pode fechar esta página.
        </output>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout title="Não quer mais receber?">
      {token ? (
        <div className="space-y-4">
          <p className="text-sm text-body">Os lembretes dos próximos horários deixam de chegar neste e-mail. Seus horários continuam marcados.</p>
          {stop.isError && <FormAlert>{failureOf(stop.error).message}</FormAlert>}
          <Button disabled={stop.isPending} onClick={() => stop.mutate()}>
            {stop.isPending ? 'Cancelando...' : 'Cancelar os lembretes'}
          </Button>
        </div>
      ) : (
        <FormAlert>{REMINDER_MESSAGES.invalidLink}</FormAlert>
      )}
    </AuthLayout>
  )
}
