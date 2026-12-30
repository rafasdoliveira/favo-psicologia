import type { AccountListQuery } from '@favo/shared'

export const myAccountKeys = {
  all: ['my-account'] as const,
}

export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (filters: { search: string; status: string; page: number; size: number }) => [...patientKeys.lists(), filters] as const,
  options: () => [...patientKeys.all, 'options'] as const,
  details: () => [...patientKeys.all, 'detail'] as const,
  detail: (id: string) => [...patientKeys.details(), id] as const,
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

/** What needs attention: any save of the app may change it, so `createQueryClient` makes it load again after each one. */
export const homeKeys = {
  all: ['home'] as const,
}

export const anamnesisKeys = {
  all: ['anamneses'] as const,
  detail: (patientId: string) => [...anamnesisKeys.all, patientId] as const,
  versions: (patientId: string) => [...anamnesisKeys.detail(patientId), 'versions'] as const,
  version: (patientId: string, number: string) => [...anamnesisKeys.versions(patientId), number] as const,
}

/** The care of a patient, from the contract to the closing (SPEC-025). */
export const careKeys = {
  patient: (patientId: string) => ['care', patientId] as const,
}

/** The psychological documents of a patient (SPEC-026). */
export const documentKeys = {
  patient: (patientId: string) => ['documents', patientId] as const,
  list: (patientId: string) => [...documentKeys.patient(patientId), 'list'] as const,
  defaults: (patientId: string) => [...documentKeys.patient(patientId), 'defaults'] as const,
  detail: (patientId: string, id: string) => [...documentKeys.patient(patientId), 'detail', id] as const,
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

export const platformTicketKeys = {
  all: ['platform-tickets'] as const,
  lists: () => [...platformTicketKeys.all, 'list'] as const,
  list: (query: { status: string; page: number; size: number }) => [...platformTicketKeys.lists(), query] as const,
  detail: (id: string) => [...platformTicketKeys.all, 'detail', id] as const,
}

export const platformUsageKeys = {
  all: ['platform-usage'] as const,
}

export const platformAccountKeys = {
  all: ['platform-accounts'] as const,
  lists: () => [...platformAccountKeys.all, 'list'] as const,
  list: (query: AccountListQuery) => [...platformAccountKeys.lists(), query] as const,
}
