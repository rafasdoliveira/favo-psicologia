import { AUTH_MESSAGES } from '@favo/shared'
import type {
  AccountList,
  AccountListQuery,
  AccountSummary,
  AccountUpdate,
  FeaturesUpdate,
  Anamnesis,
  AnamnesisCorrectionInput,
  AnamnesisSaveInput,
  AnamnesisVersion,
  AnamnesisVersionList,
  ApiError,
  Appointment,
  AppointmentChanged,
  AppointmentChangeInput,
  AppointmentInput,
  AppointmentList,
  AppointmentListQuery,
  AppointmentsCreated,
  BillingList,
  BillingListQuery,
  BillingSummary,
  Care,
  ChangeScope,
  ClosingInput,
  ConfirmEmailResponse,
  ContractInput,
  ContractVersion,
  DeliveryInput,
  DocumentCreateInput,
  DocumentDefaults,
  DocumentList,
  DocumentSaveInput,
  FeeChangeData,
  GoalsInput,
  GoalsVersion,
  Home,
  LinkableAppointments,
  MessageResponse,
  MissedData,
  MyAccount,
  PasswordChange,
  Patient,
  PatientCreated,
  PatientInput,
  PatientList,
  PatientListQuery,
  PlatformTicket,
  PlatformTicketList,
  PlatformTicketListQuery,
  PlatformUsage,
  ProgressNote,
  ProgressNoteCorrectionInput,
  ProgressNoteInput,
  ProgressNoteList,
  ProgressNoteListQuery,
  ProgressNoteVersionList,
  PsychologicalDocument,
  RecordCopyInput,
  Referral,
  ReferralInput,
  ResetPasswordInput,
  SessionResponse,
  SignInInput,
  SignUpInput,
  Situation,
  SupportReplyInput,
  SupportTicket,
  SupportTicketInput,
  SupportTicketList,
  SupportTicketListQuery,
  TicketAnswerInput,
  TicketCloseInput,
} from '@favo/shared'
// Empty in development, where the Vite proxy serves /api. In production the API must be on the same site as the
// web app (e.g. app.<domain> and api.<domain>): the refresh cookie is SameSite=Strict (SPEC-002)
export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ''

// ── Auth (API of favo-psicologia, SPEC-001) ──────────────────────────────────

/** An answer of the API outside 2xx, with the body it sent (`{ message, fields?, ... }`). */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: ApiError & Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }

  get fields() {
    return this.body.fields ?? {}
  }
}

/** Trying again would give the same answer; only the 429 passes. */
export const isFinalRefusal = (error: unknown) => error instanceof ApiRequestError && error.status >= 400 && error.status < 500 && error.status !== 429

/** A POST without the access token, for who has not signed in. */
export async function request<T>(url: string, body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // The refresh cookie travels only on /api/auth (SPEC-002)
      credentials: 'include',
      body: JSON.stringify(body),
    })
  } catch {
    throw new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })
  }
  const json = (await response.json().catch(() => ({}))) as Partial<ApiError> & Record<string, unknown>
  if (!response.ok) {
    const message = json.message ?? AUTH_MESSAGES.unexpected
    throw new ApiRequestError(response.status, message, { ...json, message })
  }
  return json as T
}

export const authApi = {
  signUp: (input: SignUpInput) => request<MessageResponse>('/api/auth/sign-up', input),
  confirmEmail: (token: string) => request<ConfirmEmailResponse>('/api/auth/confirm-email', { token }),
  resendConfirmation: (email: string) => request<MessageResponse>('/api/auth/resend-confirmation', { email }),
  signIn: (input: SignInInput) => request<SessionResponse>('/api/auth/sign-in', input),
  refresh: () => request<SessionResponse>('/api/auth/refresh', {}),
  signOut: () => request<unknown>('/api/auth/sign-out', {}),
  forgotPassword: (email: string) => request<MessageResponse>('/api/auth/forgot-password', { email }),
  resetPassword: (input: ResetPasswordInput) => request<MessageResponse>('/api/auth/reset-password', input),
}

// ── Session (SPEC-002, ADR-024) ─────────────────────────────────────────────

/** Fired when the session ends while the person uses the app (a refresh refused). */
export const SESSION_EXPIRED_EVENT = 'favo:session-expired'

// Only in memory: never in localStorage, sessionStorage or a cookie scripts can read (AC-3)
let accessToken: string | null = null
let pendingRefresh: Promise<SessionResponse> | null = null

export const session = {
  get: () => accessToken,
  set: (token: string) => {
    accessToken = token
  },
  clear: () => {
    accessToken = null
  },
}

/** Exchanges the refresh cookie for a new access token; concurrent callers share one request. */
export function refreshSession() {
  pendingRefresh ??= oneTabAtATime(() => authApi.refresh())
    .then((response) => {
      session.set(response.accessToken)
      return response
    })
    .finally(() => {
      pendingRefresh = null
    })
  return pendingRefresh
}

// Tabs share the refresh cookie: two refreshes at once would send a token already replaced, which ends the
// session (AC-6), so a tab waits for the other and then sends the newer cookie
function oneTabAtATime<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('favo:refresh', task) : task()
}

/** fetch with the access token; on a 401 it refreshes the session once and repeats the request (AC-4). */
export async function authorizedFetch(url: string, init: RequestInit = {}) {
  const sentToken = session.get()
  const send = () => {
    const token = session.get()
    return fetch(`${API_BASE_URL}${url}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
  }
  const response = await send()
  if (response.status !== 401 || !session.get()) return response
  // Another request already refreshed while this one was on its way
  if (session.get() !== sentToken) return send()
  try {
    await refreshSession()
  } catch (error) {
    // Only a refused refresh ends the session; a network failure leaves it for the next try
    if (error instanceof ApiRequestError && error.status === 401) {
      session.clear()
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    return response
  }
  return send()
}

/** A JSON request with the access token, failing with ApiRequestError like `request`. */
export function authorizedJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  return authorizedRequest<T>(url, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

/** A file and its fields; the browser writes the header with the limits of each part. */
export const authorizedUpload = <T>(url: string, body: FormData) => authorizedRequest<T>(url, { method: 'POST', body })

async function authorizedRequest<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await authorizedFetch(url, init)
  } catch {
    throw new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })
  }
  const json = (await response.json().catch(() => ({}))) as Partial<ApiError> & Record<string, unknown>
  if (!response.ok) {
    const message = json.message ?? AUTH_MESSAGES.unexpected
    throw new ApiRequestError(response.status, message, { ...json, message })
  }
  return json as T
}

// ── My account (SPEC-018) ───────────────────────────────────────────────────

export const myAccountApi = {
  get: () => authorizedJson<MyAccount>('/api/account', 'GET'),
  update: (input: AccountUpdate) => authorizedJson<MyAccount>('/api/account', 'PUT', input),
  setFeatures: (input: FeaturesUpdate) => authorizedJson<MyAccount>('/api/account/features', 'PUT', input),
  changePassword: (input: PasswordChange) => authorizedJson<unknown>('/api/account/password', 'PUT', input),
}

// ── Patients (SPEC-004) ─────────────────────────────────────────────────────

export const patientsApi = {
  list: (query: PatientListQuery) => {
    const params = new URLSearchParams({ status: query.status, page: String(query.page), size: String(query.size) })
    if (query.search) params.set('search', query.search)
    return authorizedJson<PatientList>(`/api/patients?${params}`, 'GET')
  },
  get: (id: string) => authorizedJson<Patient>(`/api/patients/${encodeURIComponent(id)}`, 'GET'),
  create: (input: PatientInput) => authorizedJson<PatientCreated>('/api/patients', 'POST', input),
  update: (id: string, input: PatientInput) =>
    authorizedJson<Patient>(`/api/patients/${encodeURIComponent(id)}`, 'PUT', input),
}

// ── Appointments (SPEC-005 to SPEC-007) ─────────────────────────────────────────────────

export const appointmentsApi = {
  list: (query: AppointmentListQuery) => {
    const params = new URLSearchParams({ from: query.from, to: query.to })
    if (query.patientId) params.set('patientId', query.patientId)
    return authorizedJson<AppointmentList>(`/api/appointments?${params}`, 'GET')
  },
  get: (id: string) => authorizedJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}`, 'GET'),
  create: (input: AppointmentInput) => authorizedJson<AppointmentsCreated>('/api/appointments', 'POST', input),
  change: (id: string, input: AppointmentChangeInput) =>
    authorizedJson<AppointmentChanged>(`/api/appointments/${encodeURIComponent(id)}`, 'PUT', input),
  cancel: (id: string, scope: ChangeScope) =>
    authorizedJson<AppointmentChanged>(`/api/appointments/${encodeURIComponent(id)}/cancel`, 'POST', { scope }),
  changeFee: (id: string, input: FeeChangeData) =>
    authorizedJson<AppointmentChanged>(`/api/appointments/${encodeURIComponent(id)}/fee`, 'PUT', input),
  pay: (id: string, paidOn: string) =>
    authorizedJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}/payment`, 'PUT', { paidOn }),
  undoPayment: (id: string) => authorizedJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}/payment`, 'DELETE'),
  miss: (id: string, input: MissedData) => authorizedJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}/missed`, 'PUT', input),
  undoMiss: (id: string) => authorizedJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}/missed`, 'DELETE'),
}

// ── Billing (SPEC-008) ──────────────────────────────────────────────────────

/** A period, or all time of one patient. */
export interface BillingFilters {
  from?: string
  to?: string
  patientId?: string | null
}

export interface BillingListFilters extends BillingFilters {
  situation?: Situation
  /** By the date of the session; the oldest first when left out. */
  order?: BillingListQuery['order']
  page: number
  size: number
}

/** The filters in a query string, without the ones not chosen. */
export function searchOf(filters: object) {
  const sent = Object.entries(filters).filter(([, value]) => Boolean(value))
  return `?${new URLSearchParams(sent.map(([key, value]) => [key, String(value)]))}`
}

function billingUrl(path: string, filters: object) {
  return `/api/billing/${path}${searchOf(filters)}`
}

export const billingApi = {
  summary: (filters: BillingFilters) => authorizedJson<BillingSummary>(billingUrl('summary', filters), 'GET'),
  list: (filters: BillingListFilters) => authorizedJson<BillingList>(billingUrl('appointments', filters), 'GET'),
}

// ── Start page (SPEC-021) ───────────────────────────────────────────────────

export const homeApi = {
  get: () => authorizedJson<Home>('/api/home', 'GET'),
}

// ── Anamnesis (SPEC-009) ────────────────────────────────────────────────────

export const anamnesesApi = {
  get: (patientId: string) => authorizedJson<Anamnesis>(`/api/patients/${encodeURIComponent(patientId)}/anamnesis`, 'GET'),
  save: (patientId: string, input: AnamnesisSaveInput) =>
    authorizedJson<Anamnesis>(`/api/patients/${encodeURIComponent(patientId)}/anamnesis`, 'PUT', input),
  correct: (patientId: string, input: AnamnesisCorrectionInput) =>
    authorizedJson<Anamnesis>(`/api/patients/${encodeURIComponent(patientId)}/anamnesis/corrections`, 'POST', input),
  versions: (patientId: string) =>
    authorizedJson<AnamnesisVersionList>(`/api/patients/${encodeURIComponent(patientId)}/anamnesis/versions`, 'GET'),
  version: (patientId: string, number: string) =>
    authorizedJson<AnamnesisVersion>(
      `/api/patients/${encodeURIComponent(patientId)}/anamnesis/versions/${encodeURIComponent(number)}`,
      'GET',
    ),
}

// ── Care of a patient (SPEC-025) ────────────────────────────────────────────

const careUrl = (patientId: string) => `/api/patients/${encodeURIComponent(patientId)}/care`

export const careApi = {
  get: (patientId: string) => authorizedJson<Care>(careUrl(patientId), 'GET'),
  saveContract: (patientId: string, input: ContractInput) => authorizedJson<ContractVersion>(`${careUrl(patientId)}/contracts`, 'POST', input),
  saveGoals: (patientId: string, input: GoalsInput) => authorizedJson<GoalsVersion>(`${careUrl(patientId)}/goals`, 'POST', input),
  refer: (patientId: string, input: ReferralInput) => authorizedJson<Referral>(`${careUrl(patientId)}/referrals`, 'POST', input),
  close: (patientId: string, input: ClosingInput) => authorizedJson<Care>(`${careUrl(patientId)}/closing`, 'POST', input),
  resume: (patientId: string) => authorizedJson<Care>(`${careUrl(patientId)}/resumption`, 'POST'),
}

// ── Psychological documents (SPEC-026, SPEC-027) ──────────────────────────────────────

const documentsUrl = (patientId: string, id?: string) => `/api/patients/${encodeURIComponent(patientId)}/documents${id ? `/${encodeURIComponent(id)}` : ''}`

export const documentsApi = {
  list: (patientId: string) => authorizedJson<DocumentList>(documentsUrl(patientId), 'GET'),
  defaults: (patientId: string) => authorizedJson<DocumentDefaults>(`${documentsUrl(patientId)}/defaults`, 'GET'),
  prepareRecord: (patientId: string, input: RecordCopyInput) => authorizedJson<PsychologicalDocument>(`${documentsUrl(patientId)}/record`, 'POST', input),
  get: (patientId: string, id: string) => authorizedJson<PsychologicalDocument>(documentsUrl(patientId, id), 'GET'),
  create: (patientId: string, input: DocumentCreateInput) => authorizedJson<PsychologicalDocument>(documentsUrl(patientId), 'POST', input),
  save: (patientId: string, id: string, input: DocumentSaveInput) => authorizedJson<PsychologicalDocument>(documentsUrl(patientId, id), 'PUT', input),
  issue: (patientId: string, id: string, revision: number) =>
    authorizedJson<PsychologicalDocument>(`${documentsUrl(patientId, id)}/issue`, 'POST', { revision }),
  deliver: (patientId: string, id: string, input: DeliveryInput) =>
    authorizedJson<PsychologicalDocument>(`${documentsUrl(patientId, id)}/delivery`, 'POST', input),
}

// ── Progress notes (SPEC-011, SPEC-012) ───────────────────────────────────────────────

const progressNotesUrl = (patientId: string) => `/api/patients/${encodeURIComponent(patientId)}/progress-notes`

export const progressNotesApi = {
  list: (patientId: string, { page, size }: ProgressNoteListQuery) =>
    authorizedJson<ProgressNoteList>(`${progressNotesUrl(patientId)}?page=${page}&size=${size}`, 'GET'),
  appointments: (patientId: string) => authorizedJson<LinkableAppointments>(`${progressNotesUrl(patientId)}/appointments`, 'GET'),
  write: (patientId: string, input: ProgressNoteInput) => authorizedJson<ProgressNote>(progressNotesUrl(patientId), 'POST', input),
  get: (patientId: string, noteId: string) =>
    authorizedJson<ProgressNote>(`${progressNotesUrl(patientId)}/${encodeURIComponent(noteId)}`, 'GET'),
  correct: (patientId: string, noteId: string, input: ProgressNoteCorrectionInput) =>
    authorizedJson<ProgressNote>(`${progressNotesUrl(patientId)}/${encodeURIComponent(noteId)}/corrections`, 'POST', input),
  versions: (patientId: string, noteId: string) =>
    authorizedJson<ProgressNoteVersionList>(`${progressNotesUrl(patientId)}/${encodeURIComponent(noteId)}/versions`, 'GET'),
}

// ── Support tickets (SPEC-013) ─────────────────────────────────────────────

const supportUrl = '/api/support-tickets'

export const supportTicketsApi = {
  list: (query: SupportTicketListQuery) =>
    authorizedJson<SupportTicketList>(`${supportUrl}${searchOf(query)}`, 'GET'),
  get: (id: string) => authorizedJson<SupportTicket>(`${supportUrl}/${encodeURIComponent(id)}`, 'GET'),
  open: (input: SupportTicketInput) => authorizedJson<SupportTicket>(supportUrl, 'POST', input),
  reply: (id: string, input: SupportReplyInput) =>
    authorizedJson<SupportTicket>(`${supportUrl}/${encodeURIComponent(id)}/replies`, 'POST', input),
  close: (id: string, input: TicketCloseInput) =>
    authorizedJson<SupportTicket>(`${supportUrl}/${encodeURIComponent(id)}/close`, 'POST', input),
}

// ── Platform admin (SPEC-014) ──────────────────────────────────────────────

const platformAdminUrl = '/api/platform-admin'

export const platformAccountsApi = {
  list: ({ page, size, ...filters }: AccountListQuery) => {
    const query = new URLSearchParams({ page: String(page), size: String(size) })
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value)
    return authorizedJson<AccountList>(`${platformAdminUrl}/accounts?${query}`, 'GET')
  },
  setActive: (id: string, active: boolean) =>
    authorizedJson<AccountSummary>(`${platformAdminUrl}/accounts/${encodeURIComponent(id)}/active`, 'PUT', { active }),
}

export const platformUsageApi = {
  get: () => authorizedJson<PlatformUsage>(`${platformAdminUrl}/usage`, 'GET'),
}

// ── Support tickets, for the platform admin (SPEC-015) ─────────────────────

const platformTicketsUrl = (id = '') => `${platformAdminUrl}/tickets${id && `/${encodeURIComponent(id)}`}`

export const platformTicketsApi = {
  list: (query: PlatformTicketListQuery) => authorizedJson<PlatformTicketList>(`${platformTicketsUrl()}${searchOf(query)}`, 'GET'),
  get: (id: string) => authorizedJson<PlatformTicket>(platformTicketsUrl(id), 'GET'),
  answer: (id: string, input: TicketAnswerInput) => authorizedJson<PlatformTicket>(`${platformTicketsUrl(id)}/answers`, 'POST', input),
  close: (id: string, input: TicketCloseInput) => authorizedJson<PlatformTicket>(`${platformTicketsUrl(id)}/close`, 'POST', input),
}
