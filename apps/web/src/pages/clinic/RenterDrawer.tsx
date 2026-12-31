import { useRef, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { CLINIC_MESSAGES, formatDateBr, formatPhone, renterSchema, saoPauloParts, validate } from '@favo/shared'
import type { Renter } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { CheckField } from '@/components/ui/check-field'
import { Drawer } from '@/components/ui/drawer'
import { Button } from '@/components/ui/index'
import { notifySuccess, notifyWarning } from '@/components/ui/sonner'
import { useSaveRenter } from '@/hooks/mutations/useClinicMutations'
import { useRentersQuery } from '@/hooks/queries/useClinic'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { DrawerRecord } from './DrawerRecord'
import { isInviteOver, PAIR } from './parts'

const RENTERS = '/clinic/renters'

/** `/clinic/renters/new` and `/clinic/renters/:id/edit`, over the renters (SPEC-033, AC-16 to AC-20). */
export function RenterDrawer() {
  const { id } = useParams()
  const { leaveTo, close } = useDrawerExit(RENTERS)
  const renters = useRentersQuery()
  // "Cadastrar locatário", in a rental being filled in, comes back to it
  const { state } = useLocation()
  const onSaved = () => leaveTo((state as { backTo?: string } | null)?.backTo ?? RENTERS)
  return (
    <Drawer title={id ? 'Editar locatário' : 'Novo locatário'} onClose={close}>
      {id ? (
        <DrawerRecord query={renters} record={renters.data?.renters.find((renter) => renter.id === id)} notFound={CLINIC_MESSAGES.renterNotFound}>
          {(renter) => <RenterForm renter={renter} onSaved={onSaved} />}
        </DrawerRecord>
      ) : (
        <RenterForm onSaved={onSaved} />
      )}
    </Drawer>
  )
}

function RenterForm({ renter, onSaved }: Readonly<{ renter?: Renter; onSaved: () => void }>) {
  const access = renter?.access ?? 'record'
  // "Enviar de novo" saves what is in the form too, since the link goes to the address on the screen
  const resend = useRef(false)
  const resent = useRef(false)
  const { form, change, fields, shell } = useSaveForm({
    initial: () => ({ name: renter?.name ?? '', crp: renter?.crp ?? '', phone: renter?.phone ? formatPhone(renter.phone) : '', email: renter?.email ?? '', invite: access !== 'record' }),
    check: (typed) => {
      resent.current = resend.current
      // Refused, "Salvar" is then only that
      resend.current = false
      const { invite, ...data } = typed
      // Not touched, it is not sent: the access may have changed since this was read. An invitation still waiting is, for
      // another address to get a link of its own
      const touched = invite !== (access !== 'record') || access === 'invited'
      return validate(renterSchema, { ...data, ...(touched && { invite }), ...(resent.current && { resend: true }) })
    },
    mutation: useSaveRenter(renter?.id),
    onSaved: (saved) => {
      const done = renter ? CLINIC_MESSAGES.renterUpdated : CLINIC_MESSAGES.renterCreated
      const sent = saved.access === 'invited' && (access !== 'invited' || saved.email !== renter?.email)
      if (saved.inviteFailed) notifyWarning(CLINIC_MESSAGES.inviteFailed)
      else if (resent.current) notifySuccess(CLINIC_MESSAGES.inviteSent)
      else notifySuccess(sent ? `${done} ${CLINIC_MESSAGES.inviteSent}` : done)
      onSaved()
    },
  })
  return (
    <FormShell submitLabel="Salvar" {...shell}>
      <TextField label="Nome completo" value={form.name} onChange={(event) => change({ name: event.target.value })} error={fields.name} autoComplete="off" />
      <div className={PAIR}>
        <TextField label="CRP" value={form.crp} onChange={(event) => change({ crp: event.target.value })} error={fields.crp} hint="Opcional. Ex.: 06/123456" autoComplete="off" />
        <TextField
          label="Telefone"
          type="tel"
          mask="phone"
          value={form.phone}
          onChange={(event) => change({ phone: event.target.value })}
          error={fields.phone}
          hint="Opcional."
          autoComplete="off"
        />
      </div>
      <TextField label="E-mail" type="email" value={form.email} onChange={(event) => change({ email: event.target.value })} error={fields.email} hint={form.invite && access !== 'linked' ? 'O convite vai para este endereço.' : 'Opcional.'} autoComplete="off" />
      <CheckField label="Convidar para ver as próprias locações" checked={form.invite} onChange={(invite) => change({ invite })} />
      <InviteBox renter={renter} invite={form.invite}>
        {access === 'invited' && (
          <Button
            // Not a submit, or Enter in a field would press it and not "Salvar"
            type="button"
            variant="soft"
            disabled={shell.pending}
            onClick={(event) => {
              resend.current = true
              event.currentTarget.form?.requestSubmit()
            }}
          >
            Enviar de novo
          </Button>
        )}
      </InviteBox>
    </FormShell>
  )
}

/** What marking or unmarking it does (SPEC-035, AC-26, AC-27, AC-31). */
function InviteBox({ renter, invite, children }: Readonly<{ renter: Renter | undefined; invite: boolean; children: ReactNode }>) {
  const name = renter?.name.split(' ')[0]
  if (renter?.access === 'linked') {
    const since = renter.linkedAt && ` desde ${formatDateBr(saoPauloParts(renter.linkedAt).date)}`
    if (!invite) return <Box title="Fim do acesso">Ao salvar, {name} deixa de ver as próprias locações. Nada é apagado.</Box>
    return (
      <Box title="Convite aceito">
        {name} vê as próprias locações{since}.
      </Box>
    )
  }
  if (renter?.access === 'invited') {
    const until = renter.inviteUntil && formatDateBr(saoPauloParts(renter.inviteUntil).date)
    if (!invite) return <Box title="Fim do convite">Ao salvar, o link enviado deixa de valer.</Box>
    return (
      <Box title={isInviteOver(renter) ? 'Convite vencido' : 'Convite enviado'} action={children}>
        {isInviteOver(renter) ? 'O link venceu em' : 'O link vale até'} {until}. Enviar de novo anula o anterior.
      </Box>
    )
  }
  return <Box title="O que muda com o convite">A pessoa entra com a conta dela no Favo e vê só as locações dela. Sem o convite, fica só o registro aqui.</Box>
}

function Box({ title, action, children }: Readonly<{ title: string; action?: ReactNode; children: ReactNode }>) {
  return (
    <section aria-label={title} className="space-y-3 rounded-xl bg-canvas p-4 [overflow-wrap:anywhere] lg:p-5">
      <div aria-live="polite">
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        <p className="mt-1 text-base text-body">{children}</p>
      </div>
      {action}
    </section>
  )
}
