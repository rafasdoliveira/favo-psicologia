import { screen, within } from '@testing-library/react'

/** A toast with the text, in the region of the toasts that render.tsx and render-app.tsx put on the page. */
export function findToast(text: string) {
  return within(screen.getByRole('region', { name: /^Avisos/ })).findByText(text)
}

/** The regions of the page, without the one of the toasts. */
export function pageRegions() {
  return screen.getAllByRole('region').filter((region) => !region.getAttribute('aria-label')?.startsWith('Avisos'))
}
