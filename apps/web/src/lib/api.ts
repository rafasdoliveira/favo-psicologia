import { AUTH_MESSAGES } from '@favo/shared'
import type {
  Anamnesis,
  AnamnesisCorrectionInput,
  AnamnesisSaveInput,
  AnamnesisVersion,
  AnamnesisVersionList,
  ApiError,
  ConfirmEmailResponse,
  MessageResponse,
  Appointment,
  AppointmentChanged,
  AppointmentChangeInput,
  AppointmentInput,
  AppointmentList,
  AppointmentListQuery,
  AppointmentsCreated,
  BillingList,
  BillingSummary,
  ChangeScope,
  FeeChangeData,
  LinkableAppointments,
  Patient,
  PatientCreated,
  PatientInput,
  PatientList,
  PatientListQuery,
  ProgressNote,
  ProgressNoteCorrectionInput,
  ProgressNoteInput,
  ProgressNoteList,
  ProgressNoteListQuery,
  ProgressNoteVersionList,
  SupportReplyInput,
  SupportTicket,
  SupportTicketInput,
  SupportTicketList,
  SupportTicketListQuery,
  ResetPasswordInput,
  SessionResponse,
  SignInInput,
  Situation,
  SignUpInput,
} from '@favo/shared'
import type {
  Atendimento,
  ResumoMes,
} from '@/types/atendimento'
import type { Usuario, CriarUsuarioInput } from '@/types/usuario'
import type { Suporte } from '@/types/suporte'
import type { Anamnese } from '@/types/anamnese'

// Empty in development, where the Vite proxy serves /api. In production the API must be on the same site as the
// web app (e.g. app.<domain> and api.<domain>): the refresh cookie is SameSite=Strict (SPEC-002)
export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ''

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await authorizedFetch(url, { ...options, headers: { 'Content-Type': 'application/json' } })
  } catch {
    // These screens show the message of the error as it comes
    throw new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })
  }

  const text = await res.text()
  let json: { sucesso: boolean; erro?: string } & T
  try {
    json = text ? (JSON.parse(text) as { sucesso: boolean; erro?: string } & T) : ({ sucesso: false } as { sucesso: boolean; erro?: string } & T)
  } catch {
    throw new Error(`Resposta inválida do servidor (${res.status})`)
  }

  if (!res.ok) throw new Error(json.erro ?? `Erro ${res.status}`)
  return json
}


export interface ListaResponse   { sucesso: boolean; dados: Atendimento[]; total: number }
export interface ResumoResponse  { sucesso: boolean; dados: ResumoMes }
export interface AtendimentoResponse { sucesso: boolean; dados: Atendimento }
export interface CriarResponse   { sucesso: boolean; totalCriados: number; dados: Atendimento[] }
export interface UsuariosResponse { sucesso: boolean; dados: Usuario[] }
export interface UsuarioResponse  { sucesso: boolean; dados: Usuario }


export interface FiltrosAdmin {
  paciente?: string
  status?: string
  tipo?: string
  psicologoId?: string
  dataInicio?: string
  dataFim?: string
}

export interface ResumoPorPsicologo {
  psicologoId: string
  psicologoNome: string
  total: number
  recebido: number
  pendente: number
}

export interface ResumoAdminResponse {
  sucesso: boolean
  dados: {
    global: ResumoMes
    porPsicologo: ResumoPorPsicologo[]
  }
}

export const adminApi = {
  listar: (filtros: FiltrosAdmin = {}) => {
    const params = new URLSearchParams()
    if (filtros.paciente)    params.set('paciente',    filtros.paciente)
    if (filtros.status && filtros.status !== 'Todos')  params.set('status', filtros.status)
    if (filtros.tipo && filtros.tipo !== 'Todos')      params.set('tipo',   filtros.tipo)
    if (filtros.psicologoId) params.set('psicologoId', filtros.psicologoId)
    if (filtros.dataInicio)  params.set('dataInicio',  filtros.dataInicio)
    if (filtros.dataFim)     params.set('dataFim',     filtros.dataFim)
    return apiFetch<ListaResponse>(`/api/admin/atendimentos?${params}`)
  },

  resumo: (filtros: Pick<FiltrosAdmin, 'psicologoId' | 'dataInicio' | 'dataFim'> = {}) => {
    const params = new URLSearchParams()
    if (filtros.psicologoId) params.set('psicologoId', filtros.psicologoId)
    if (filtros.dataInicio)  params.set('dataInicio',  filtros.dataInicio)
    if (filtros.dataFim)     params.set('dataFim',     filtros.dataFim)
    return apiFetch<ResumoAdminResponse>(`/api/admin/atendimentos/resumo?${params}`)
  },
}

export const usuariosApi = {
  listar: () => apiFetch<UsuariosResponse>('/api/usuarios'),

  criar: (dados: CriarUsuarioInput) =>
    apiFetch<UsuarioResponse>('/api/usuarios', { method: 'POST', body: JSON.stringify(dados) }),

  editar: (id: string, dados: Partial<Omit<CriarUsuarioInput, 'senha'>>) =>
    apiFetch<UsuarioResponse>(`/api/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(dados) }),

  toggleAtivo: (id: string, ativo: boolean) =>
    apiFetch<UsuarioResponse>(`/api/usuarios/${id}/ativo`, {
      method: 'PATCH', body: JSON.stringify({ ativo }),
    }),

  alterarSenha: (id: string, senha: string) =>
    apiFetch<{ sucesso: boolean; mensagem: string }>(`/api/usuarios/${id}/senha`, {
      method: 'PATCH', body: JSON.stringify({ senha }),
    }),
}

export interface SuporteResponse      { sucesso: boolean; dados: Suporte }
export interface SuporteListaResponse { sucesso: boolean; dados: Suporte[]; total: number }

export const suporteApi = {
  listarTodos: () =>
    apiFetch<SuporteListaResponse>('/api/suporte/todos'),

  responder: ({ id, resposta }: { id: string; resposta: string }) =>
    apiFetch<SuporteResponse>(`/api/suporte/${id}/resposta`, {
      method: 'PATCH', body: JSON.stringify({ resposta }),
    }),

  fechar: (id: string) =>
    apiFetch<SuporteResponse>(`/api/suporte/${id}/fechar`, { method: 'PATCH' }),
}

export interface AnamneseListaResponse { sucesso: boolean; dados: Anamnese[]; total: number }

import type { Paciente, PacienteDetalhe } from '@/types/paciente'

export interface PacienteListaResponse  { sucesso: boolean; dados: Paciente[];       total: number }
export interface PacienteDetalheResponse { sucesso: boolean; dados: PacienteDetalhe }

export const pacienteApi = {
  listar: () =>
    apiFetch<PacienteListaResponse>('/api/pacientes'),

  detalhe: (nome: string) =>
    apiFetch<PacienteDetalheResponse>(`/api/pacientes/detalhe?nome=${encodeURIComponent(nome)}`),
}

export const adminPacienteApi = {
  listar: (filtros: { psicologoId?: string; paciente?: string } = {}) => {
    const params = new URLSearchParams()
    if (filtros.psicologoId) params.set('psicologoId', filtros.psicologoId)
    if (filtros.paciente)    params.set('paciente',    filtros.paciente)
    return apiFetch<PacienteListaResponse>(`/api/admin/pacientes?${params}`)
  },

  detalhe: (nome: string, psicologoId: string) =>
    apiFetch<PacienteDetalheResponse>(
      `/api/admin/pacientes/detalhe?nome=${encodeURIComponent(nome)}&psicologoId=${psicologoId}`
    ),
}

export const adminAnamneseApi = {
  listar: (filtros: { psicologoId?: string; paciente?: string } = {}) => {
    const params = new URLSearchParams()
    if (filtros.psicologoId) params.set('psicologoId', filtros.psicologoId)
    if (filtros.paciente)    params.set('paciente',    filtros.paciente)
    return apiFetch<AnamneseListaResponse>(`/api/admin/anamneses?${params}`)
  },
}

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

async function request<T>(url: string, body: unknown): Promise<T> {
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

// ── Patients (SPEC-004) ─────────────────────────────────────────────────────

/** A JSON request with the access token, failing with ApiRequestError like `request`. */
async function authorizedJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await authorizedFetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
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
  setActive: (id: string, active: boolean) =>
    authorizedJson<Patient>(`/api/patients/${encodeURIComponent(id)}/status`, 'PATCH', { active }),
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
  page: number
  size: number
}

function billingUrl(path: string, filters: object) {
  const sent = Object.entries(filters).filter(([, value]) => Boolean(value))
  return `/api/billing/${path}?${new URLSearchParams(sent.map(([key, value]) => [key, String(value)]))}`
}

export const billingApi = {
  summary: (filters: BillingFilters) => authorizedJson<BillingSummary>(billingUrl('summary', filters), 'GET'),
  list: (filters: BillingListFilters) => authorizedJson<BillingList>(billingUrl('appointments', filters), 'GET'),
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

const supportUrl = `${API_BASE_URL}/api/support-tickets`

export const supportTicketsApi = {
  list: (query: SupportTicketListQuery) =>
    authorizedJson<SupportTicketList>(`${supportUrl}?page=${query.page}&size=${query.size}`, 'GET'),
  get: (id: string) => authorizedJson<SupportTicket>(`${supportUrl}/${encodeURIComponent(id)}`, 'GET'),
  open: (input: SupportTicketInput) => authorizedJson<SupportTicket>(supportUrl, 'POST', input),
  reply: (id: string, input: SupportReplyInput) =>
    authorizedJson<SupportTicket>(`${supportUrl}/${encodeURIComponent(id)}/replies`, 'POST', input),
}
