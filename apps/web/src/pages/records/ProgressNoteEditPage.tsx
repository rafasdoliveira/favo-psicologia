import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { PROGRESS_NOTE_MESSAGES, progressNoteCorrectionSchema, saoPauloParts, validate } from '@favo/shared'
import type { LinkableAppointment, ProgressNote } from '@favo/shared'
import { useCorrectProgressNote } from '@/hooks/mutations/useSaveProgressNote'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useAppointmentOfNoteQuery, useLinkableAppointmentsQuery, useProgressNoteQuery } from '@/hooks/queries/useProgressNotes'
import { readPosition } from '@/lib/page-param'
import { notesPath } from './notes-path'
import { type NoteForm, ProgressNoteForm } from './ProgressNoteForm'
import { ProgressNotesLayout } from './ProgressNotesLayout'
import { RecordLoading } from './RecordLoading'

/** `/patients/:id/notes/:noteId/edit`: corrects a note, whose previous version stays in the history (SPEC-012). */
export function ProgressNoteEditPage() {
  const { id = '', noteId = '' } = useParams()
  const notes = notesPath(id, readPosition(useSearchParams()[0]))
  const patient = usePatientQuery(id)
  const note = useProgressNoteQuery(id, noteId)
  const linkable = useLinkableAppointmentsQuery(id)
  // Its own appointment is not among the ones without a note
  const appointment = useAppointmentOfNoteQuery(note.data?.appointmentId ?? '')

  if (!patient.data || !note.data || !linkable.data || (note.data.appointmentId && !appointment.data)) {
    return <RecordLoading patientId={id} queries={[patient, note, linkable, appointment]} />
  }
  return (
    <ProgressNotesLayout patient={patient.data} title="Corrigir evolução" notes={notes}>
      <Correction
        key={noteId}
        patientId={id}
        notes={notes}
        note={note.data}
        appointments={linkable.data.appointments}
        chosen={appointment.data}
      />
    </ProgressNotesLayout>
  )
}

interface CorrectionProps {
  patientId: string
  notes: string
  note: ProgressNote
  appointments: LinkableAppointment[]
  chosen?: LinkableAppointment
}

function Correction({ patientId, notes, note, appointments, chosen }: Readonly<CorrectionProps>) {
  const [initial] = useState<NoteForm>(() => ({ ...saoPauloParts(note.sessionAt), text: note.text, appointmentId: note.appointmentId ?? '' }))
  const correct = useCorrectProgressNote(patientId, note)
  return (
    <ProgressNoteForm
      notes={notes}
      initial={initial}
      appointments={appointments}
      chosen={chosen}
      isUnsaved={(form) => (Object.keys(initial) as (keyof NoteForm)[]).some((field) => form[field] !== initial[field])}
      check={(form) => validate(progressNoteCorrectionSchema, { ...form, version: note.version })}
      mutation={correct}
      submitLabel="Salvar correção"
      savedMessage={PROGRESS_NOTE_MESSAGES.corrected}
      cancellable
    />
  )
}
