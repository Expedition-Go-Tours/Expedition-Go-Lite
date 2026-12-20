import { useEffect, useState } from 'react'

export interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
  ended: boolean
}

/** Live countdown to an ISO deadline, ticked once per second. */
export function useCountdown(endDate: string | null | undefined): CountdownParts {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endDate) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endDate])

  if (!endDate) return { days: 0, hours: 0, minutes: 0, seconds: 0, ended: true }
  const end = new Date(endDate).getTime()
  if (!Number.isFinite(end)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, ended: true }
  }
  const remaining = Math.max(0, end - now)
  return {
    days: Math.floor(remaining / 86_400_000),
    hours: Math.floor((remaining % 86_400_000) / 3_600_000),
    minutes: Math.floor((remaining % 3_600_000) / 60_000),
    seconds: Math.floor((remaining % 60_000) / 1000),
    ended: remaining <= 0,
  }
}
