import type { Patient } from '@favo/shared'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { adult, child } from '@/pages/patients/fixtures'
import { PatientIdentification } from './PatientIdentification'

function show(patient: Patient, editable = false) {
  render(
    <MemoryRouter>
      <PatientIdentification patient={patient} editable={editable} />
    </MemoryRouter>,
  )
}

// SPEC-009 · Fill in the anamnesis of a patient
describe('PatientIdentification', () => {
  it.each([
    ['filling in', true],
    ['reading or printing', false],
  ])('AC-2 · leaves out the guardians of an adult without one, when %s', (_, editable) => {
    // Act
    show({ ...adult, age: 18, guardians: [] }, editable)

    // Assert
    expect(screen.getByText('Nome completo')).toBeInTheDocument()
    expect(screen.queryByText('Responsáveis')).not.toBeInTheDocument()
    expect(screen.queryByText('Nenhum responsável cadastrado.')).not.toBeInTheDocument()
  })

  it('AC-2 · shows the guardians of an adult who has one', () => {
    // Act
    show({ ...adult, guardians: child.guardians })

    // Assert
    expect(screen.getByText('Responsáveis').nextElementSibling).toHaveTextContent('Paula Lima · Mãe')
  })

  it('AC-2 · says that a patient under 18 has no guardian', () => {
    // Act
    show({ ...child, age: 17, guardians: [] })

    // Assert
    expect(screen.getByText('Responsáveis').nextElementSibling).toHaveTextContent('Nenhum responsável cadastrado.')
  })
})
