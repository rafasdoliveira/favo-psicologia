import { useEffect, useState } from 'react'

const MINUTE_MS = 60_000

/** The time now, again at each minute that begins. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), MINUTE_MS - (now.getTime() % MINUTE_MS))
    // A sleeping computer or a tab left behind holds the timer back
    const onShow = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [now])
  return now
}
