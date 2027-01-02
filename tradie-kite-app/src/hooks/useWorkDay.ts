import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { civilDay, visitToday, type Visit } from '../utils/appointmentTime'
import { format } from 'date-fns'

const scheduled = new Set(['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED'])

// Confirmed work uses the appointment day. Legacy work uses the phone's day.
export function isDashboardJob(job: Visit & { status: string }, now: Date) {
  return scheduled.has(job.status) && visitToday(job, now)
}

const reportingDay = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney' })

function workDay() {
  const now = new Date()
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  // Its identity invalidates cached day groups if the phone changes timezone.
  const dayKey = (instant: string, appointmentZone?: string | null) => civilDay(new Date(instant), appointmentZone)
  return { day: format(now, 'yyyy-MM-dd'), now, zone, dayKey, report: reportingDay.format(now) }
}

export function useWorkDay() {
  const [date, setDate] = useState(workDay)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const next = workDay()
      setDate(old => old.day === next.day && old.zone === next.zone && old.report === next.report &&
        Math.floor(old.now.getTime() / 900000) === Math.floor(next.now.getTime() / 900000) ? old : next)
      // Check at the next local midnight or UTC quarter hour for fractional offsets.
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(update, Math.min(midnight.getTime() - now.getTime(), 900000 - now.getTime() % 900000) + 50)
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
