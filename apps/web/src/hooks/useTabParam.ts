import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * The selected tab in `?tab=`, so reloading and coming back keep it. The first tab is left out of the address, and
 * changing tab drops the `?page=` of the list before, which would not exist in the other one. A change replaces the
 * entry of the history: the arrow keys change tab at each press, and "Voltar" would go through every one of them.
 */
export function useTabParam<T extends string>(tabs: readonly [T, ...T[]]) {
  const first = tabs[0]
  const [params, setParams] = useSearchParams()
  const value = params.get('tab')
  const tab = tabs.find((candidate) => candidate === value) ?? first
  const setTab = useCallback(
    (next: T) =>
      setParams((current) => {
        const updated = new URLSearchParams(current)
        updated.delete('page')
        if (next === first) updated.delete('tab')
        else updated.set('tab', next)
        return updated
      }, { replace: true }),
    [setParams, first],
  )
  return [tab, setTab] as const
}
