import { useState, type FormEvent } from 'react'
import { AUTH_MESSAGES, BLOCK_MESSAGES, BLOCK_REASON_LABELS, BLOCK_REASONS, blockPreviewSchema, saoPauloParts, validate } from '@favo/shared'
import type { BlockedSession, BlockPreviewData, BlockReason, SessionsAction } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { LoadFailure } from '@/components/LoadFailure'
import { CheckField } from '@/components/ui/check-field'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button, buttonStyles } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useCreateBlock } from '@/hooks/mutations/useScheduleMutations'
import { useBlockPreviewQuery } from '@/hooks/queries/useSchedule'
import { ApiRequestError } from '@/lib/api'
import { failureOf } from '@/pages/account/failure'
import { whoIsInside } from './block-format'
import { ChoiceField, type Fields } from './form-parts'
import { shortDay } from './format'

const LEAVE = { description: 'O bloqueio que você preencheu ainda não foi salvo.', stay: 'Continuar editando' }
const REASON_OPTIONS = BLOCK_REASONS.map((value) => ({ value, label: BLOCK_REASON_LABELS[value] }))
/** Beyond these, the list only says how many more: a year of sessions would hide the buttons. */
const LISTED = 5

interface BlockForm {
  reason: BlockReason
  from: string
  to: string
  allDay: boolean
  startTime: string
  endTime: string
  weekly: boolean
}

/** "Bloquear horário": the period, and what to do with the sessions already in it (SPEC-030, AC-6 to AC-12). */
export function BlockDialog({ date, onClose }: Readonly<{ date: string; onClose: () => void }>) {
  const create = useCreateBlock()
  const [form, setForm] = useState<BlockForm>({ reason: 'vacation', from: date, to: date, allDay: true, startTime: '', endTime: '', weekly: false })
  const [changed, setChanged] = useState(false)
  const [asking, setAsking] = useState(false)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')

  const { allDay, startTime, endTime, ...rest } = form
  const result = validate(blockPreviewSchema, { ...rest, startTime: allDay ? null : startTime, endTime: allDay ? null : endTime })
  const preview = useBlockPreviewQuery(result.success ? result.data : null)
  const sessions = (result.success && preview.data?.sessions) || []

  const change = (changes: Partial<BlockForm>) => {
    setForm({ ...form, ...changes })
    setChanged(true)
    setFormError('')
  }

  const save = (block: BlockPreviewData, action: SessionsAction | null) => {
    dismissNotices()
    setFormError('')
    create.mutate(
      { ...block, sessions: action && { action, ids: sessions.map(({ id }) => id) } },
      {
        onSuccess: ({ block: saved, sessions: count }) => {
          notifySuccess(BLOCK_MESSAGES.saved(saved.reason, action, count))
          onClose()
        },
        onError: (error) => {
          const failure = failureOf(error)
          setFields(failure.fields)
          setFormError(failure.message)
          // Other sessions than the ones she decided on: back to the list, with the current ones (AC-10)
          if (error instanceof ApiRequestError && error.body.sessions) void preview.refetch()
          if (error instanceof ApiRequestError && error.status >= 400 && error.status < 500) setAsking(false)
        },
      },
    )
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!result.success) {
      setFields(result.fields)
      return setFormError(AUTH_MESSAGES.invalidData)
    }
    setFields({})
    if (sessions.length > 0) {
      setFormError('')
      return setAsking(true)
    }
    save(result.data, null)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent unsaved={changed ? LEAVE : null} aria-describedby={undefined}>
        {asking && result.success ? (
          <SessionsQuestion
            sessions={sessions}
            pending={create.isPending}
            error={formError}
            onChoose={(action) => save(result.data, action)}
            onBack={() => {
              setAsking(false)
              setFormError('')
            }}
          />
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Bloquear horário</DialogTitle>
            </DialogHeader>
            <fieldset disabled={create.isPending} className="min-w-0 space-y-4">
              <div className="space-y-1.5">
                <ChoiceField label="Motivo" error={fields.reason}>
                  {(props) => <Select {...props} value={form.reason} options={REASON_OPTIONS} onChange={(reason) => change({ reason })} />}
                </ChoiceField>
                <p className="text-xs text-muted">Só você vê o motivo.</p>
              </div>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <ChoiceField label="De" error={fields.from}>
                  {/* The end follows the start while the block is of one day, which is what most of them are */}
                  {(props) => (
                    <DatePicker {...props} label="De" value={form.from} onChange={(from) => change({ from, ...(form.to === form.from && { to: from }) })} />
                  )}
                </ChoiceField>
                <ChoiceField label="Até" error={fields.to}>
                  {(props) => <DatePicker {...props} label="Até" value={form.to} onChange={(to) => change({ to })} />}
                </ChoiceField>
              </div>
              <CheckField label="Dia inteiro" checked={allDay} onChange={(checked) => change({ allDay: checked })} />
              {!allDay && (
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <TextField label="Início" type="time" value={startTime} onChange={(event) => change({ startTime: event.target.value })} error={fields.startTime} />
                  <TextField label="Fim" type="time" value={endTime} onChange={(event) => change({ endTime: event.target.value })} error={fields.endTime} />
                </div>
              )}
              <CheckField label="Repetir toda semana" checked={form.weekly} onChange={(weekly) => change({ weekly })} />
            </fieldset>
            {preview.isError && result.success && <LoadFailure onRetry={() => void preview.refetch()} />}
            {sessions.length > 0 && <SessionsInside sessions={sessions} />}
            {formError && <FormAlert>{formError}</FormAlert>}
            <DialogFooter>
              <DialogClose className={buttonStyles({ variant: 'outline' })}>Cancelar</DialogClose>
              <Button type="submit" disabled={create.isPending || (result.success && !preview.data)}>
                {submitLabel()}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )

  function submitLabel() {
    if (create.isPending) return 'Bloqueando...'
    if (result.success && preview.isFetching && !preview.data) return 'Conferindo...'
    return sessions.length > 0 ? 'Continuar' : 'Bloquear'
  }
}

function SessionsInside({ sessions }: Readonly<{ sessions: BlockedSession[] }>) {
  return (
    <output className="block space-y-1 rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
      <span className="block font-medium">{BLOCK_MESSAGES.inPeriod(sessions.length)}</span>
      {sessions.slice(0, LISTED).map(({ id, patientName, start }) => (
        <span key={id} className="block">
          {patientName}, {shortDay(start)} às {saoPauloParts(start).time}.
        </span>
      ))}
      {sessions.length > LISTED && <span className="block">E mais {sessions.length - LISTED}.</span>}
    </output>
  )
}

interface SessionsQuestionProps {
  sessions: BlockedSession[]
  pending: boolean
  error: string
  onChoose: (action: SessionsAction) => void
  onBack: () => void
}

function SessionsQuestion({ sessions, pending, error, onChoose, onBack }: Readonly<SessionsQuestionProps>) {
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{BLOCK_MESSAGES.question(sessions.length)}</DialogTitle>
        <DialogDescription>{whoIsInside(sessions)} Quem tem e-mail recebe o aviso do cancelamento.</DialogDescription>
      </DialogHeader>
      {error && <FormAlert>{error}</FormAlert>}
      <div className="flex flex-col gap-2">
        <Button type="button" variant="destructive" disabled={pending} onClick={() => onChoose('cancel')}>
          Cancelar e avisar
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => onChoose('keep')}>
          {BLOCK_MESSAGES.keep(sessions.length)}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onBack}>
          Voltar
        </Button>
      </div>
    </div>
  )
}
