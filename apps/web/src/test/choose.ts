import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Opens a `Select` or `Combobox` by its label and clicks an option, as a person does. */
export async function choose(user: UserEvent, label: string, option: string) {
  await user.click(await screen.findByLabelText(label))
  await user.click(await screen.findByRole('option', { name: option }))
}
