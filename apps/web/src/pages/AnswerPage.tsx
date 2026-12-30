import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { REMINDER_MESSAGES, saoPauloParts, WEEKDAYS, weekdayOf } from '@favo/shared'
import type { ReminderAnswer, ReminderLink } from '@favo/shared'
import { AuthLayout, FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button, Card } from '@/components/ui/index'
import { useAnswerReminder } from '@/hooks/mutations/useScheduleMutations'
import { useReminderLinkQuery } from '@/hooks/queries/useSchedule'
import { ApiRequestError } from '@/lib/api'
import { failureOf } from './account/failure'
import { shortDay } from './schedule/format'

const QUESTION = 'Você vem?'
const ANSWERED: Record<ReminderAnswer, { title: string; text: string }> = {
  confirmed: { title: 'Horário confirmado', text: 'Você já pode fechar esta página.' },
  declined: { title: 'Aviso enviado', text: 'Quem atende vai falar com você para remarcar. Você já pode fechar esta página.' },
}

const tooMany = (error: unknown) => error instanceof ApiRequestError && error.status === 429
const isInvalid = (error: unknown) => error instanceof ApiRequestError && error.status >= 400 && error.status < 500 && !tooMany(error)

/** `/answer?token=`: who received a reminder says if they are coming, without an account (SPEC-031, AC-13 to AC-15). */
export function AnswerPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const link = useReminderLinkQuery(token)
  const answer = useAnswerReminder(token)
  const [changing, setChanging] = useState(false)
  // What was chosen here changes the title and takes the button away; opening the link moves no focus
  const [chose, setChose] = useState(false)

  const failure = answer.error ?? link.error
  if (!token || isInvalid(failure)) {
    return (
      <AuthLayout title={QUESTION}>
        <FormAlert takesFocus={answer.isError}>{token && failure ? failure.message : REMINDER_MESSAGES.invalidLink}</FormAlert>
      </AuthLayout>
    )
  }
  if (!link.data) {
    return (
      <AuthLayout title={QUESTION}>
        {link.isError ? <LoadFailure message={failureOf(link.error).message} onRetry={() => void link.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>}
      </AuthLayout>
    )
  }

  const given = changing ? null : link.data.answer
  if (given) {
    return (
      <AuthLayout title={ANSWERED[given].title} titleTakesFocus={chose}>
        <div className="space-y-4">
          <When link={link.data} />
          <p className="text-sm text-body">{ANSWERED[given].text}</p>
          <Button
            variant="outline"
            onClick={() => {
              setChanging(true)
              setChose(true)
            }}
          >
            Mudar resposta
          </Button>
        </div>
      </AuthLayout>
    )
  }

  const send = (chosen: ReminderAnswer) => answer.mutate(chosen, {
      onSuccess: () => {
        setChanging(false)
        setChose(true)
      },
    })
  return (
    <AuthLayout title={QUESTION} titleTakesFocus={chose}>
      <div className="space-y-4">
        <When link={link.data} />
        {answer.isError && <FormAlert>{failureOf(answer.error).message}</FormAlert>}
        <div className="flex flex-col gap-2">
          <Button disabled={answer.isPending} onClick={() => send('confirmed')}>
            Confirmo
          </Button>
          <Button variant="outline" disabled={answer.isPending} onClick={() => send('declined')}>
            Não vou poder ir
          </Button>
        </div>
        <p className="text-sm text-muted">Sua resposta não cancela o horário. Quem atende recebe o aviso e fala com você.</p>
      </div>
    </AuthLayout>
  )
}

function When({ link }: Readonly<{ link: ReminderLink }>) {
  const { date, time } = saoPauloParts(link.start)
  return (
    <Card className="space-y-1 p-4">
      <p className="font-semibold text-ink">
        {WEEKDAYS[weekdayOf(date) - 1].label}, {shortDay(link.start)}, às {time}
      </p>
      <p className="text-sm text-body">
        Com {link.professionalName}, {link.durationMinutes} minutos.
      </p>
    </Card>
  )
}
