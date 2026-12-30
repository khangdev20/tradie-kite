import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { format } from 'date-fns'

const scheduled = new Set(['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED'])

// A work date is a civil day on the device, not a 24-hour interval or the accounting date.
export function isDashboardJob(job: { status: string; scheduledAt?: string | null }, now: Date) {
  return scheduled.has(job.status) && !!job.scheduledAt &&
    new Date(job.scheduledAt).toDateString() === now.toDateString()
}

const reportingDay = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney' })

function workDay() {
  const now = new Date()
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  // Its identity invalidates cached day groups if the phone changes timezone.
  const dayKey = (instant: string) => format(new Date(instant), 'yyyy-MM-dd')
  return { day: format(now, 'yyyy-MM-dd'), now, zone, dayKey, report: reportingDay.format(now) }
}

export function useWorkDay() {
  const [date, setDate] = useState(workDay)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const next = workDay()
      setDate(old => old.day === next.day && old.zone === next.zone && old.report === next.report ? old : next)
      // Check at the next local midnight or whole UTC hour (Sydney's midnight).
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(update, Math.min(midnight.getTime() - now.getTime(), 3600000 - now.getTime() % 3600000) + 50)
    }
    update()
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') update()
      else clearTimeout(timer)
    })
    return () => {
      clearTimeout(timer)
      subscription.remove()
    }
  }, [])
  return date
}
