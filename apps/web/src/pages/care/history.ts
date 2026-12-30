import {
  CARE_FREQUENCY_LABELS,
  CARE_MODALITY_LABELS,
  CLOSING_REASON_LABELS,
  CONTRACT_FORM_LABELS,
  contractSummary,
  formatAmount,
  formatDateBr,
  referralTitle,
  saoPauloParts,
} from '@favo/shared'
import type { Care, ContractVersion, GoalsVersion } from '@favo/shared'

export interface HistoryEntry {
  key: string
  title: string
  /** YYYY-MM-DD */
  date: string
  text?: string
  /** The whole version of a contract or of the goals, by field. */
  version?: { label: string; value: string }[]
}

const dayOf = (instant: string) => saoPauloParts(instant).date

const charge = (charged: boolean | null) => {
  if (charged === null) return 'Sessão sem valor informado.'
  return charged ? 'Sessão cobrada.' : 'Sessão não cobrada.'
}

/** What happened in the care, from the first day to the last (SPEC-025, AC-5). */
export function careHistory({ firstSession, contracts, goals, missed, referrals, closings }: Care): HistoryEntry[] {
  // `at` puts in order what happened on the same day
  const entries: (HistoryEntry & { at: string })[] = [
    ...(firstSession ? [{ key: 'first', title: 'Primeiro atendimento', date: dayOf(firstSession), at: firstSession }] : []),
    ...contracts.map((contract, index) => ({
      key: `contract-${contract.version}`,
      title: index === 0 ? 'Contrato registrado' : 'Contrato revisto',
      // A new version often keeps the date of what was signed, and would come together with the first one
      date: index === 0 ? contract.date : dayOf(contract.savedAt),
      at: contract.savedAt,
      text: contractSummary(contract),
      version: contractFields(contract),
    })),
    ...goals.map((version, index) => ({
      key: `goals-${version.version}`,
      title: index === 0 ? 'Objetivos definidos' : 'Objetivos revistos',
      date: dayOf(version.savedAt),
      at: version.savedAt,
      text: version.goals,
      version: goalsFields(version),
    })),
    ...missed.map(({ appointmentId, start, notified, charged }) => ({
      key: appointmentId,
      title: notified ? 'Falta com aviso' : 'Falta sem aviso',
      date: dayOf(start),
      at: start,
      text: charge(charged),
    })),
    ...referrals.map((referral) => ({
      key: referral.id,
      title: referralTitle(referral),
      date: referral.date,
      at: referral.savedAt,
      text: [referral.professional && `${referral.professional}.`, referral.reason, !referral.continues && 'Sem continuidade do acompanhamento comigo.']
        .filter(Boolean)
        .join(' '),
    })),
    ...closings.flatMap(({ reason, date, summary, savedAt, resumedAt }) => [
      { key: `closing-${savedAt}`, title: 'Acompanhamento encerrado', date, at: savedAt, text: `${CLOSING_REASON_LABELS[reason]}. ${summary}` },
      ...(resumedAt ? [{ key: `resumed-${savedAt}`, title: 'Acompanhamento retomado', date: dayOf(resumedAt), at: resumedAt }] : []),
    ]),
  ]
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
}

function contractFields({ form, date, fee, frequency, modality, missedCharged, notice, other }: ContractVersion) {
  return [
    { label: 'Forma', value: CONTRACT_FORM_LABELS[form] },
    { label: 'Data', value: formatDateBr(date) },
    { label: 'Valor da sessão', value: formatAmount(fee) },
    { label: 'Frequência', value: CARE_FREQUENCY_LABELS[frequency] },
    { label: 'Atendimento', value: CARE_MODALITY_LABELS[modality] },
    { label: 'Falta sem aviso', value: missedCharged ? 'É cobrada' : 'Não é cobrada' },
    { label: 'Aviso para desmarcar', value: notice ?? '—' },
    { label: 'Outros combinados', value: other ?? '—' },
  ]
}

function goalsFields({ demand, goals, reviewOn }: GoalsVersion) {
  return [
    { label: 'Demanda', value: demand },
    { label: 'Objetivos do trabalho', value: goals },
    { label: 'Rever em', value: reviewOn ? formatDateBr(reviewOn) : '—' },
  ]
}
