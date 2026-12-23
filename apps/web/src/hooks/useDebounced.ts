import { useEffect, useState } from 'react'

/** The value, once it stops changing: what is typed does not ask the API at each letter. */
export function useDebounced<T>(value: T, delayMs = 250) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}
