import { useSearchParams } from 'react-router-dom'

/** Changes the filters of the address; any change goes back to the first page. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  return (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: null, ...changes })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
  }
}
