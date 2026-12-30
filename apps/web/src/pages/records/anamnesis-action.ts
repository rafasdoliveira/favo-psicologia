import type { AnamnesisStatus } from '@favo/shared'

/** What there is to do with the anamnesis, and the address of it: the choice of the model, the first section or the answers. */
export function anamnesisAction(patientId: string, status: AnamnesisStatus) {
  const anamnesis = `/patients/${patientId}/anamnesis`
  if (status === 'finished') return { label: 'Ver anamnese', to: anamnesis }
  if (status === 'incomplete') return { label: 'Continuar anamnese', to: `${anamnesis}?section=1` }
  return { label: 'Preencher anamnese', to: `${anamnesis}?model=choose` }
}
