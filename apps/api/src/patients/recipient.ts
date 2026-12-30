import { ADULT_AGE, ageOn } from '@favo/shared'

interface Person {
  name: string
  socialName: string | null
  birthDate: Date
  email: string | null
  /** In the order typed. */
  guardians: { name: string; email: string | null }[]
}

/** What `recipientOf` needs of a patient. */
export const RECIPIENT_FIELDS = {
  name: true,
  socialName: true,
  birthDate: true,
  email: true,
  guardians: { select: { name: true, email: true }, orderBy: { position: 'asc' } },
} as const

/** Who gets the e-mails about a session on that day: the patient or, for a minor, the first guardian with an e-mail. */
export function recipientOf(patient: Person, day: string) {
  const { name, email } = isMinor(patient, day)
    ? (patient.guardians.find((guardian) => guardian.email) ?? { name: '', email: null })
    : { name: patient.socialName ?? patient.name, email: patient.email }
  return email ? { email, name, firstName: name.trim().split(/\s+/)[0] } : null
}

export function isMinor({ birthDate }: Pick<Person, 'birthDate'>, day: string) {
  return ageOn(birthDate.toISOString().slice(0, 10), day) < ADULT_AGE
}
