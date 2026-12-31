import { todayInSaoPaulo } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import { type Psychologist } from './psychologist'

/** The routes of the care of a patient (SPEC-025), as `owner`. */
export function careOf(owner: Psychologist, patientId = owner.patientId) {
  const url = `/api/patients/${patientId}/care`
  return {
    get: () => owner.as('get', url),
    contract: (changes: object = {}) => owner.as('post', `${url}/contracts`).send(contract(changes)),
    goals: (changes: object = {}) => owner.as('post', `${url}/goals`).send(goals(changes)),
    refer: (changes: object = {}) => owner.as('post', `${url}/referrals`).send(referral(changes)),
    close: (changes: object = {}) => owner.as('post', `${url}/closing`).send(closing(changes)),
    resume: () => owner.as('post', `${url}/resumption`),
  }
}

export const missed = (owner: Psychologist, id: string, body: object = { notified: false, charge: true }) =>
  owner.as('put', `/api/appointments/${id}/missed`).send(body)
export const undoMissed = (owner: Psychologist, id: string) => owner.as('delete', `/api/appointments/${id}/missed`)

export function contract(changes: object = {}) {
  return {
    version: 0,
    form: 'written',
    date: todayInSaoPaulo(),
    fee: '180.00',
    frequency: 'weekly',
    modality: 'in_person',
    missedCharged: true,
    notice: '24 horas antes',
    other: null,
    ...changes,
  }
}

export function goals(changes: object = {}) {
  return { version: 0, demand: 'Medo de dirigir na estrada.', goals: 'Voltar a dirigir aos poucos.', reviewOn: null, ...changes }
}

export function referral(changes: object = {}) {
  return { id: randomUUID(), area: 'psychiatry', date: todayInSaoPaulo(), professional: null, reason: 'Avaliar o sono.', continues: true, ...changes }
}

export function closing(changes: object = {}) {
  return { reason: 'goals_reached', date: todayInSaoPaulo(), summary: 'Dirige sozinha outra vez.', cancelUpcoming: true, ...changes }
}
