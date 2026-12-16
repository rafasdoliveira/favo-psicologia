import type { Anamnesis } from '@favo/shared'

export const NOT_STARTED: Anamnesis = {
  status: 'not_started',
  revision: 0,
  answers: {},
  startedAt: null,
  updatedAt: null,
  finishedAt: null,
}

export function incomplete(answers: Anamnesis['answers'] = {}, revision = 1): Anamnesis {
  const time = '2026-12-16T15:00:00.000Z'
  return { ...NOT_STARTED, status: 'incomplete', revision, answers, startedAt: time, updatedAt: time }
}

export const REQUIRED_ANSWERS = { interviewDate: '2026-12-01', mainComplaint: 'Medo de dormir no escuro.\nDesde março.' }

export function finished(answers: Anamnesis['answers'] = REQUIRED_ANSWERS): Anamnesis {
  // 22:30 of 15/12 in Brasília
  return { ...incomplete(answers, 2), status: 'finished', finishedAt: '2026-12-16T01:30:00.000Z' }
}
