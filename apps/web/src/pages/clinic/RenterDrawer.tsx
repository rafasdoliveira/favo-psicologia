import { useLocation, useParams } from 'react-router-dom'
import { CLINIC_MESSAGES, formatPhone, renterSchema, validate } from '@favo/shared'
import type { Renter } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { Drawer } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useSaveRenter } from '@/hooks/mutations/useClinicMutations'
import { useRentersQuery } from '@/hooks/queries/useClinic'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { DrawerRecord } from './DrawerRecord'
import { PAIR } from './parts'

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
  const { form, change, fields, shell } = useSaveForm({
    initial: () => ({ name: renter?.name ?? '', crp: renter?.crp ?? '', phone: renter?.phone ? formatPhone(renter.phone) : '', email: renter?.email ?? '' }),
    check: (typed) => validate(renterSchema, typed),
    mutation: useSaveRenter(renter?.id),
    onSaved: () => {
      notifySuccess(renter ? CLINIC_MESSAGES.renterUpdated : CLINIC_MESSAGES.renterCreated)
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
      <TextField label="E-mail" type="email" value={form.email} onChange={(event) => change({ email: event.target.value })} error={fields.email} hint="Opcional." autoComplete="off" />
    </FormShell>
  )
}
