import type { Anamnesis, AnamnesisModelId, AnamnesisVersion, ProgressNote, ProgressNoteList } from '@favo/shared'

export const NOT_STARTED: Anamnesis = {
  status: 'not_started',
  model: null,
  revision: 0,
  answers: {},
  startedAt: null,
  updatedAt: null,
  finishedAt: null,
  version: null,
  correctedAt: null,
  psychologist: null,
}

const PSYCHOLOGIST = { name: 'Ana Souza', crp: '06/12345' }

export function incomplete(answers: Anamnesis['answers'] = {}, revision = 1): Anamnesis {
  const time = '2026-12-16T15:00:00.000Z'
  return { ...NOT_STARTED, status: 'incomplete', model: 'child_adolescent', revision, answers, startedAt: time, updatedAt: time, psychologist: PSYCHOLOGIST }
}

export const REQUIRED_ANSWERS = { interviewDate: '2026-12-01', mainComplaint: 'Medo de dormir no escuro.\nDesde março.' }

export function finished(answers: Anamnesis['answers'] = REQUIRED_ANSWERS): Anamnesis {
  // 22:30 of 15/12 in Brasília
  return { ...incomplete(answers, 2), status: 'finished', finishedAt: '2026-12-16T01:30:00.000Z', version: 1 }
}

export function corrected(number: number, answers: Anamnesis['answers'] = REQUIRED_ANSWERS): Anamnesis {
  return { ...finished(answers), revision: number + 1, version: number, correctedAt: '2026-12-17T12:05:00.000Z' }
}

/** A version already replaced by a correction. */
export function version(number: number): AnamnesisVersion {
  return {
    number,
    model: 'child_adolescent',
    savedAt: '2026-12-16T01:30:00.000Z',
    replacedAt: '2026-12-16T15:40:00.000Z',
    answers: REQUIRED_ANSWERS,
    psychologist: PSYCHOLOGIST,
  }
}

/** The same anamnesis or version, of this model. */
export function ofModel<T extends Anamnesis | AnamnesisVersion>(content: T, model: AnamnesisModelId): T {
  return { ...content, model }
}

/** A session on this day of December 2026, at 14:00 in Brasília. */
export function progressNote(day: number, overrides: Partial<ProgressNote> = {}): ProgressNote {
  const date = String(day).padStart(2, '0')
  return { id: `n${day}`, sessionAt: `2026-12-${date}T17:00:00.000Z`, text: `Sessão do dia ${day}.`, appointmentId: null, version: 1, correctedAt: null, ...overrides }
}

export function progressNoteList(notes: ProgressNote[] = [], overrides: Partial<ProgressNoteList> = {}): ProgressNoteList {
  return { notes, total: notes.length, page: 1, size: 10, ...overrides }
}
