import type { FiltrosAtendimento } from '@/types/atendimento'

export const atendimentoKeys = {
  all: ['atendimentos'] as const,
  lists: () => [...atendimentoKeys.all, 'list'] as const,
  list: (filtros: FiltrosAtendimento) => [...atendimentoKeys.lists(), filtros] as const,
  resumo: () => [...atendimentoKeys.all, 'resumo'] as const,
  detail: (id: string) => [...atendimentoKeys.all, id] as const,
}

export const suporteKeys = {
  all:   ['suporte'] as const,
  todos: () => [...suporteKeys.all, 'todos'] as const,
}

export const pacienteKeys = {
  all:    ['pacientes'] as const,
  lists:  () => [...pacienteKeys.all, 'list'] as const,
  detail: (nome: string) => [...pacienteKeys.all, 'detalhe', nome] as const,
}

export const adminPacienteKeys = {
  all:    ['admin-pacientes'] as const,
  lists:  (filtros?: object) => [...adminPacienteKeys.all, 'list', filtros ?? {}] as const,
  detail: (nome: string, psicologoId: string) => [...adminPacienteKeys.all, 'detalhe', nome, psicologoId] as const,
}

export const adminAnamneseKeys = {
  all:   ['admin-anamneses'] as const,
  lists: (filtros?: object) => [...adminAnamneseKeys.all, 'list', filtros ?? {}] as const,
}

export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (filters: { search: string; status: string; size: number }) => [...patientKeys.lists(), filters] as const,
  detail: (id: string) => [...patientKeys.all, 'detail', id] as const,
}

export const appointmentKeys = {
  all: ['appointments'] as const,
  lists: () => [...appointmentKeys.all, 'list'] as const,
  list: (query: { from: string; to: string; patientId: string | null }) => [...appointmentKeys.lists(), query] as const,
  detail: (id: string) => [...appointmentKeys.all, 'detail', id] as const,
}

/** Under the appointments, so whatever changes one of them also makes its totals load again (SPEC-008, AC-17). */
export const billingKeys = {
  all: [...appointmentKeys.all, 'billing'] as const,
  summary: (filters: object) => [...billingKeys.all, 'summary', filters] as const,
  list: (filters: object) => [...billingKeys.all, 'list', filters] as const,
}

export const anamnesisKeys = {
  all: ['anamneses'] as const,
  detail: (patientId: string) => [...anamnesisKeys.all, patientId] as const,
  versions: (patientId: string) => [...anamnesisKeys.detail(patientId), 'versions'] as const,
  version: (patientId: string, number: string) => [...anamnesisKeys.versions(patientId), number] as const,
}

export const progressNoteKeys = {
  all: ['progress-notes'] as const,
  patient: (patientId: string) => [...progressNoteKeys.all, patientId] as const,
  list: (patientId: string, query: { page: number; size: number }) => [...progressNoteKeys.patient(patientId), 'list', query] as const,
  appointments: (patientId: string) => [...progressNoteKeys.patient(patientId), 'appointments'] as const,
  versions: (patientId: string, noteId: string) => [...progressNoteKeys.patient(patientId), 'versions', noteId] as const,
  // Not under the patient: a save there would load them again, and change the form that is open over them
  note: (patientId: string, noteId: string) => [...progressNoteKeys.all, 'note', patientId, noteId] as const,
  appointment: (id: string) => [...progressNoteKeys.all, 'appointment', id] as const,
}

export const supportKeys = {
  all: ['support-tickets'] as const,
  lists: () => [...supportKeys.all, 'list'] as const,
  list: (query: { page: number; size: number }) => [...supportKeys.lists(), query] as const,
  detail: (id: string) => [...supportKeys.all, 'detail', id] as const,
}
