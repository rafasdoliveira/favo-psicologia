import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Mask } from '@/lib/masks'
import { MaskedInput } from './masked-input'

function Field({ mask, initial = '' }: Readonly<{ mask: Mask; initial?: string }>) {
  const [value, setValue] = useState(initial)
  return <MaskedInput aria-label="Campo" mask={mask} value={value} onChange={(event) => setValue(event.target.value)} />
}

function renderField(mask: Mask, initial?: string) {
  render(<Field mask={mask} initial={initial} />)
  return { user: userEvent.setup(), field: screen.getByLabelText<HTMLInputElement>('Campo') }
}

describe('MaskedInput', () => {
  it('puts the symbols in while typing and ignores letters and what is beyond the limit', async () => {
    // Arrange
    const { user, field } = renderField('phone')

    // Act
    await user.type(field, '11a9123456789')

    // Assert
    expect(field).toHaveValue('(11) 91234-5678')
  })

  it('deletes everything, going through the symbols', async () => {
    // Arrange
    const { user, field } = renderField('cpf', '529.982.2')

    // Act
    await user.type(field, '{Backspace}'.repeat(7))

    // Assert
    expect(field).toHaveValue('')
  })

  it('keeps the cursor next to the digit corrected in the middle', async () => {
    // Arrange
    const { user, field } = renderField('cpf', '529.982.247-25')

    // Act
    await user.type(field, '{Backspace}7', { initialSelectionStart: 6, initialSelectionEnd: 6 })

    // Assert
    expect(field).toHaveValue('529.972.247-25')
    expect(field.selectionStart).toBe(6)
  })

  it('never cuts in silence a number pasted with too many digits', async () => {
    // Arrange
    const { user, field } = renderField('phone')
    await user.click(field)

    // Act
    await user.paste('551134567890')

    // Assert
    expect(field.value.replace(/\D/g, '')).toBe('551134567890')
  })
})
