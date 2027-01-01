'use client'

import { Table2 } from 'lucide-react'
import { formatAUD } from '../lib/format'
import { Card, CardContent, CardHeader } from './ui/card'

type WeeklyRevenueChartProps = {
  weekly: number[]
  title?: string
  subtitle?: string
}

function buildMonotonePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`

  const n = points.length
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1]!.x - points[i]!.x
    const dy = points[i + 1]!.y - points[i]!.y
    d.push(dx === 0 ? 0 : dy / dx)
  }

  const m: number[] = new Array(n).fill(0)
  m[0] = d[0]!
  m[n - 1] = d[n - 2]!
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1]! * d[i]! <= 0) {
      m[i] = 0
    } else {
      m[i] = (d[i - 1]! + d[i]!) / 2
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
    } else {
      const a = m[i]! / d[i]!
      const b = m[i + 1]! / d[i]!
      const h = Math.hypot(a, b)
      if (h > 3) {
        const t = 3 / h
        m[i] = t * a * d[i]!
        m[i + 1] = t * b * d[i]!
      }
    }
  }

  let path = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i]!
    const p1 = points[i + 1]!
    const dx = (p1.x - p0.x) / 3
    const c1x = p0.x + dx
    const c1y = p0.y + m[i]! * dx
    const c2x = p1.x - dx
    const c2y = p1.y - m[i + 1]! * dx
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
  }
  return path
}

function formatAxisAud(cents: number): string {
  const dollars = Math.round(cents / 100)
  if (Math.abs(dollars) >= 1000) {
    const k = dollars / 1000
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`
  }
  return `$${dollars}`
}

export function WeeklyRevenueChart({
  weekly,
  title = 'Weekly revenue (Ex GST)',
  subtitle = 'Paid invoices settled each week (AUD)',
}: WeeklyRevenueChartProps) {
  const hasValues = weekly.some(value => value !== 0)
  const maxVal = Math.max(100, ...weekly.map(v => Math.max(0, v)))
  const minVal = Math.min(0, ...weekly)
  const range = Math.max(100, maxVal - minVal)

  const width = 680
  const height = 210
  const padLeft = 52
  const padRight = 18
  const padTop = 20
  const padBottom = 30
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const points = weekly.map((value, i) => {
    const x = weekly.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (i / (weekly.length - 1)) * plotW
    const y = padTop + ((maxVal - value) / range) * plotH
    return { x, y, value, week: i + 1 }
  })

  const baselineY = padTop + ((maxVal - 0) / range) * plotH
  const linePath = buildMonotonePath(points)
  const areaPath = points.length >= 2
    ? `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0]!.x.toFixed(1)} ${baselineY.toFixed(1)} Z`
    : ''

  const yTicks = [maxVal, Math.round((maxVal + minVal) / 2), minVal]
  const tickStep = Math.max(1, Math.ceil(weekly.length / 8))
  const lastPoint = points[points.length - 1]

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            Ex GST
          </span>
          {hasValues && lastPoint && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground tabular-nums shadow-card">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
              W{lastPoint.week} · {formatAUD(lastPoint.value)}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-5 py-4">
        {hasValues ? (
          <>
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label={`${title} across ${weekly.length} weeks. Latest week W${lastPoint?.week ?? 1} is ${formatAUD(lastPoint?.value ?? 0)}. Expand the weekly table below for exact AUD figures.`}
                className="h-52 w-full min-w-[320px] select-none"
              >
                <defs>
                  <linearGradient id="tk-revenue-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {yTicks.map((tick, idx) => {
                  const y = padTop + ((maxVal - tick) / range) * plotH
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={width - padRight}
                        y2={y}
                        stroke="var(--border)"
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="var(--muted-foreground)"
                        fontSize="11"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatAxisAud(tick)}
                      </text>
                    </g>
                  )
                })}

                {areaPath && <path d={areaPath} fill="url(#tk-revenue-fill)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {lastPoint && (
                  <circle
                    cx={lastPoint.x}
                    cy={lastPoint.y}
                    r="4.5"
                    fill="var(--primary)"
                    stroke="var(--card)"
                    strokeWidth="2"
                  />
                )}

                {points.map((pt, i) => {
                  const showLabel = i % tickStep === 0 || i === points.length - 1
                  if (!showLabel) return null
                  const isLast = i === points.length - 1
                  return (
                    <text
                      key={pt.week}
                      x={pt.x}
                      y={height - 8}
                      textAnchor="middle"
                      fill={isLast ? 'var(--foreground)' : 'var(--muted-foreground)'}
                      fontSize="11"
                      fontWeight={isLast ? '600' : '400'}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      W{pt.week}
                    </text>
                  )
                })}
              </svg>
            </div>

            <details className="text-sm">
              <summary className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-card transition-colors duration-150 outline-none hover:bg-surface-container focus-visible:ring-[3px] focus-visible:ring-ring/25">
                <Table2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                View weekly table
              </summary>
              <ol className="mt-3 divide-y divide-border rounded-md border border-border bg-background px-3">
                {weekly.map((value, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                    <span className="text-muted-foreground">Week {i + 1}</span>
                    <span className="font-medium tabular-nums text-foreground">{formatAUD(value)}</span>
                  </li>
                ))}
              </ol>
            </details>
          </>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">
            {weekly.length ? 'No revenue recorded this period.' : 'Weekly figures are unavailable.'}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
