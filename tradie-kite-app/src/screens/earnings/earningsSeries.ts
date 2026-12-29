import { addDays, format, parseISO, setDate, startOfWeek } from 'date-fns'

export type EarningsPeriod = 'week' | 'month' | 'year'
export type EarningsPoint = { label: string; amount: number }
export type EarningsBar = EarningsPoint & {
  description: string
  weekday?: string
  days?: EarningsBar[]
}

function dailyBar(date: Date, amount: number): EarningsBar {
  return {
    amount,
    label: format(date, 'd'),
    weekday: format(date, 'EEE'),
    description: format(date, 'EEE d MMM'),
  }
}

/** Core returns Monday first, every calendar day (including zeros), or all 12 months. */
export function earningsSeries(period: EarningsPeriod, points: EarningsPoint[], sydneyDay: string) {
  const date = parseISO(sydneyDay)
  if (period === 'week') {
    const monday = startOfWeek(date, { weekStartsOn: 1 })
    const sunday = addDays(monday, 6)
    const sameMonth = monday.getMonth() === sunday.getMonth()
    const start = format(monday, monday.getFullYear() !== sunday.getFullYear() ? 'd MMM yyyy' : sameMonth ? 'd' : 'd MMM')
    return {
      title: `${start}${sameMonth ? '–' : ' – '}${format(sunday, 'd MMM yyyy')}`,
      bars: points.map((point, i) => dailyBar(addDays(monday, i), point.amount)),
    }
  }
  if (period === 'year') {
    return {
      title: format(date, 'yyyy'),
      bars: points.map((point, i): EarningsBar => ({
        ...point,
        description: format(new Date(date.getFullYear(), i, 1), 'MMMM'),
      })),
    }
  }

  // Month ranges begin on the 1st, not the first Monday. Keep the short final range.
  const bars: EarningsBar[] = []
  for (let start = 0; start < points.length; start += 7) {
    const days = points.slice(start, start + 7).map(({ label, amount }) => dailyBar(setDate(date, Number(label)), amount))
    const label = days.length === 1 ? days[0].label : `${days[0].label}–${days[days.length - 1].label}`
    bars.push({
      label,
      description: `${label} ${format(date, 'MMM')}`,
      amount: days.reduce((sum, day) => sum + day.amount, 0),
      days,
    })
  }
  return { title: format(date, 'MMMM yyyy'), bars }
}
