import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AUTH_MESSAGES, SUPPORT_MESSAGES, supportTicketSchema, validate } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useOpenTicket } from '@/hooks/mutations/useSupportTicketMutations'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { positionQuery, readPosition } from '@/lib/page-param'
import { type Fields, readFailure } from '@/pages/schedule/form-parts'
import { BackToTickets, LEAVE, MessageField } from './parts'

/** `/support/new`: opens a ticket (SPEC-013). */
export function NewTicketPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { size } = readPosition(params)
  const open = useOpenTicket()
  // The same in every try, so a ticket whose answer was lost is not stored twice (AC-4)
  const [id] = useState<string>(() => crypto.randomUUID())
  const [form, setForm] = useState({ subject: '', message: '' })
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  useUnsavedChanges(`${form.subject}${form.message}`.trim() !== '', LEAVE)

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(supportTicketSchema, { ...form, id })
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    // These callbacks do not run once the page is closed: a late answer does not pull her back
    open.mutate(result.data, {
      onSuccess: (ticket) => {
        notifySuccess(SUPPORT_MESSAGES.sent)
        // The new one is the first of the list
        navigate(`/support/${ticket.id}${positionQuery({ page: 1, size })}`, { replace: true })
      },
      onError: (error) => {
        const failure = readFailure(error)
        if ('message' in failure) refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <div className="space-y-4">
      <BackToTickets />
      <h1 className="text-xl font-semibold text-ink">Abrir chamado</h1>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <fieldset disabled={open.isPending} className="min-w-0 space-y-4">
          <TextField
            label="Assunto"
            value={form.subject}
            onChange={(event) => setForm({ ...form, subject: event.target.value })}
            error={fields.subject}
            autoComplete="off"
          />
          <MessageField label="Mensagem" value={form.message} error={fields.message} onChange={(message) => setForm({ ...form, message })} />
        </fieldset>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Button type="submit" disabled={open.isPending}>
          {open.isPending ? 'Enviando...' : 'Enviar chamado'}
        </Button>
      </form>
    </div>
  )
}
