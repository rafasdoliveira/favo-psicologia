/**
 * When a window over the page closes: to what opened it or, when it is no longer there, to the title of the page, unless
 * something already took the focus.
 */
export function giveFocusBack(opener: Element | null) {
  if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) return opener.focus()
  if (document.activeElement && document.activeElement !== document.body) return
  const target = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main')
  if (!target) return
  target.tabIndex = -1
  target.focus()
}
