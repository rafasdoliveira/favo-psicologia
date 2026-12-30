import { todayInSaoPaulo } from '@favo/shared'
import type { Psychologist } from './psychologist'
import { fakeEmail } from './test-app'

/** The date of birth of who turned `age` this year, or turns it on 20/05. */
export function bornYearsAgo(age: number) {
  return `${Number(todayInSaoPaulo().slice(0, 4)) - age}-05-20`
}

/** Registers a patient with the fields given over the ones of a made-up adult; gives the id. */
export async function registerPatient(owner: Psychologist, fields: object) {
  const response = await owner
    .as('post', '/api/patients')
    .send({ name: 'Beatriz Sampaio', birthDate: bornYearsAgo(35), phone: '11912345678', email: null, cpf: null, guardians: [], ...fields })
  if (response.status !== 201) throw new Error(`patient answered ${response.status}`)
  return response.body.id as string
}

/** A child with a guardian who has an e-mail; gives the id and that e-mail. */
export async function registerMinor(owner: Psychologist, fields: object = {}) {
  const email = fakeEmail()
  const guardians = [{ name: 'Regina Albuquerque', relationship: 'Mãe', phone: '11912345678', email }]
  return { id: await registerPatient(owner, { name: 'Theo Albuquerque', birthDate: bornYearsAgo(9), phone: null, guardians, ...fields }), email }
}
