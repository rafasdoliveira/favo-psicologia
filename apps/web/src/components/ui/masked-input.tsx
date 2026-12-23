import type { ChangeEvent, InputHTMLAttributes } from 'react'
import { digitsOf } from '@favo/shared'
import { Input } from '@/components/ui/index'
import { applyMask, type Mask, MASK_DIGITS } from '@/lib/masks'

interface MaskedInputProps extends InputHTMLAttributes<HTMLInputElement> {
  mask: Mask
  value: string
}

/** The position right after the nth digit. */
function afterDigit(text: string, count: number) {
  let position = 0
  for (let seen = 0; seen < count && position < text.length; position++) {
    if (/\d/.test(text[position])) seen++
  }
  return position
}

/** An input that puts the symbols in while the person types; `onChange` receives the text already with them. */
export function MaskedInput({ mask, value, onChange, ...props }: Readonly<MaskedInputProps>) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const typedText = input.value
    const typed = digitsOf(input.value).length
    // One digit more than the limit is a key pressed; several at once were pasted, and stay for the validation to refuse
    const extraKey = typed > MASK_DIGITS[mask] && typed === digitsOf(value).length + 1
    const masked = extraKey ? value : applyMask(mask, input.value)
    const caret = input.selectionStart ?? input.value.length
    const atEnd = caret === input.value.length
    const digitsBefore = digitsOf(input.value.slice(0, caret)).length
    // Changing the text takes the cursor to the end, also when correcting a digit in the middle
    input.value = masked
    const position = masked === typedText ? caret : atEnd ? masked.length : afterDigit(masked, digitsBefore)
    input.setSelectionRange(position, position)
    onChange?.(event)
  }
  return <Input {...props} value={value} onChange={handleChange} />
}
