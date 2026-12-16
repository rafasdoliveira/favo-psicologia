import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** The message the page before left, kept once and taken out of the history, which a reload would show again. */
export function useNotice() {
  const location = useLocation()
  const navigate = useNavigate()
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if (location.state) navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location, navigate])
  return [notice, setNotice] as const
}
