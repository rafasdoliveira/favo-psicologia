import type { AccountListQuery, PlatformTicketListQuery, SupportTicketListQuery } from '@favo/shared'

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

/** Under the appointments too: a payment made or undone changes them (SPEC-029). */
export const receiptKeys = {
  all: [...appointmentKeys.all, 'receipts'] as const,
  list: (filters: object) => [...receiptKeys.all, 'list', filters] as const,
  payer: (appointmentId: string) => [...receiptKeys.all, 'payer', appointmentId] as const,
  preview: (period: object) => [...receiptKeys.all, 'preview', period] as const,
  file: (id: string) => [...receiptKeys.all, 'file', id] as const,
}

export const fiscalDataKeys = {
  all: ['fiscal-data'] as const,
}

export const scheduleSettingsKeys = {
  all: ['schedule-settings'] as const,
}

/** The blocks and the sessions inside one: under the appointments, which a block may cancel (SPEC-030). */
export const scheduleBlockKeys = {
  all: [...appointmentKeys.all, 'blocks'] as const,
  list: (query: { from: string; to: string }) => [...scheduleBlockKeys.all, 'list', query] as const,
  preview: (block: object) => [...scheduleBlockKeys.all, 'preview', block] as const,
}

/** The place, the rooms and the renters of who sublets (SPEC-033). */
export const clinicKeys = {
  place: ['clinic', 'place'] as const,
  rooms: ['clinic', 'rooms'] as const,
  renters: ['clinic', 'renters'] as const,
}

/** The rentals, by day, by month and one by one, and the first page of who only sublets (SPEC-034). */
export const rentalKeys = {
  all: ['clinic', 'rentals'] as const,
  day: (date: string) => [...rentalKeys.all, 'day', date] as const,
  detail: (id: string) => [...rentalKeys.all, 'detail', id] as const,
  month: (query: { month: string; page: number; size: number }) => [...rentalKeys.all, 'month', query] as const,
  home: ['clinic', 'rentals', 'home'] as const,
}

/** What who sees patients finds and rents (SPEC-035). */
export const roomKeys = {
  all: ['rooms'] as const,
  places: ['rooms', 'places'] as const,
  search: (filters: object | null) => ['rooms', 'search', filters] as const,
  detail: (id: string) => ['rooms', 'detail', id] as const,
  mines: ['rooms', 'mine'] as const,
  mine: (position: object) => ['rooms', 'mine', position] as const,
  invite: (token: string) => ['rental-invite', token] as const,
}

/** The requests received by who sublets. */
export const requestKeys = {
  all: ['clinic', 'requests'] as const,
  list: (position: object) => ['clinic', 'requests', position] as const,
}

export const reminderKeys = {
  declined: ['reminders', 'declined'] as const,
  link: (token: string) => ['reminders', 'link', token] as const,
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
  list: (query: SupportTicketListQuery) => [...supportKeys.lists(), query] as const,
  detail: (id: string) => [...supportKeys.all, 'detail', id] as const,
}

export const platformTicketKeys = {
  all: ['platform-tickets'] as const,
  lists: () => [...platformTicketKeys.all, 'list'] as const,
  list: (query: PlatformTicketListQuery) => [...platformTicketKeys.lists(), query] as const,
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
