import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES, progressNoteSchema, saoPauloParts, validate } from '@favo/shared'
import type { Appointment, LinkableAppointment } from '@favo/shared'
import { useWriteProgressNote } from '@/hooks/mutations/useSaveProgressNote'
import { useAnamnesisQuery } from '@/hooks/queries/useAnamnesis'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useAppointmentOfNoteQuery, useLinkableAppointmentsQuery } from '@/hooks/queries/useProgressNotes'
import { ApiRequestError } from '@/lib/api'
import { hasStarted } from '@/pages/schedule/format'
import { AnamnesisFirst } from './AnamnesisFirst'
import { notesPath } from './notes-path'
import { ProgressNoteForm } from './ProgressNoteForm'
import { ProgressNotesLayout } from './ProgressNotesLayout'
import { RecordLoading } from './RecordLoading'

/** Why the appointment of the address cannot have a note; empty when it can. */
function refusalOf(appointment: Appointment | undefined, patientId: string) {
  if (!appointment || appointment.patientId !== patientId || !hasStarted(appointment) || appointment.missed) return PROGRESS_NOTE_MESSAGES.appointment
  return appointment.progressNoteId ? PROGRESS_NOTE_MESSAGES.appointmentTaken : ''
}

/** `/patients/:id/notes/new`: writes a note, of the appointment of the address when it comes from one (SPEC-011). */
export function ProgressNoteFormPage() {
  const { id = '' } = useParams()
  const appointmentId = useSearchParams()[0].get('appointmentId') ?? ''
  const patient = usePatientQuery(id)
  const linkable = useLinkableAppointmentsQuery(id)
  const anamnesis = useAnamnesisQuery(id)
  const appointment = useAppointmentOfNoteQuery(appointmentId)

  const unknown = appointment.error instanceof ApiRequestError && appointment.error.status === 404
  const appointmentRead = !appointmentId || unknown || appointment.data
  if (!patient.data || !linkable.data || !anamnesis.data || !appointmentRead) {
    return <RecordLoading patientId={id} queries={[patient, linkable, anamnesis, ...(unknown ? [] : [appointment])]} />
  }

  const refusal = appointmentId ? refusalOf(appointment.data, id) : ''
  return (
    <ProgressNotesLayout patient={patient.data} title="Escrever evolução">
      {anamnesis.data.status === 'not_started' ? (
        <AnamnesisFirst patientId={id} />
      ) : (
        <NewNote
          key={`${id} ${appointmentId}`}
          patientId={id}
          appointments={linkable.data.appointments}
          chosen={refusal ? undefined : appointment.data}
          refusal={refusal}
        />
      )}
    </ProgressNotesLayout>
  )
}

interface NewNoteProps {
  patientId: string
  appointments: LinkableAppointment[]
  chosen?: LinkableAppointment
  refusal: string
}

function NewNote({ patientId, appointments, chosen, refusal }: Readonly<NewNoteProps>) {
  const write = useWriteProgressNote(patientId)
  // The same in every try, so a save whose answer was lost is not written twice (AC-11)
  const [id] = useState<string>(() => crypto.randomUUID())
  const [initial] = useState(() => ({ ...saoPauloParts(chosen?.start ?? new Date()), text: '', appointmentId: chosen?.id ?? '' }))
  return (
    <ProgressNoteForm
      notes={notesPath(patientId)}
      initial={initial}
      appointments={appointments}
      chosen={chosen}
      refusal={refusal}
      isUnsaved={(form) => form.text.trim() !== ''}
      check={(form) => validate(progressNoteSchema, { ...form, id })}
      mutation={write}
      submitLabel="Salvar evolução"
      savedMessage={PROGRESS_NOTE_MESSAGES.saved}
    />
  )
}
