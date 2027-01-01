import Image from 'next/image'
import Link from 'next/link'
import { LinkButton } from '../../../components/action-button'
import { PanelPage } from '../../../components/panel-page'
import { SampleDataTag } from '../../../components/states'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '../../../components/ui/card'
import { Separator } from '../../../components/ui/separator'

export const metadata = { title: 'Weekly digest' }

const priorities = [
  { title: 'Tom Ridley opened your $14,200 quote three times', note: 'Last opened Sunday night. A call today could close it.', action: 'Call Tom', href: '/dashboard/quotes' },
  { title: '14 backflow tests are due this month', note: 'One text books most of them. Worth about $3,080.', action: 'Text all 14', href: '/dashboard/insights/repeat' },
  { title: "Minh's plumbing licence ends 16 Dec", note: 'He can upload the new one from the app.', action: 'Remind Minh', href: '/dashboard/team' },
]

export default function DigestPage() {
  return (
    <PanelPage
      title="$4,015 paid. Best week since August."
      description="Dave's Plumbing · last week (Monday 1 December)"
      badge={<SampleDataTag />}
      className="max-w-3xl"
    >
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={24} height={24} unoptimized />
            <span>TradieKite</span>
          </div>
          <span className="text-xs text-muted-foreground">Monday 1 December</span>
        </CardHeader>

        <CardContent className="space-y-6">
          <dl className="grid grid-cols-1 divide-y rounded-lg border bg-muted/30 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[['Jobs done', '17'], ['Still owed', '$3,420'], ['Keep for BAS', '$2,774']].map(([label, value]) => (
              <div key={label} className="px-4 py-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-3">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Three things for this week</h2>
            <ol className="divide-y border-y">
              {priorities.map((item, index) => (
                <li key={item.href} className="flex gap-3 py-3.5">
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {index + 1}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                    <p className="text-xs text-muted-foreground">{item.note}</p>
                    <Button variant="link" size="sm" asChild className="h-auto px-0">
                      <Link href={item.href}>{item.action}</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <LinkButton href="/dashboard" className="w-full">Open your control panel</LinkButton>
        </CardContent>

        <Separator />
        <CardFooter className="py-4 text-xs text-muted-foreground">
          <p>
            Sent to dave@davesplumbing.com.au every Monday at 6 am. Figures are estimates from your records.{' '}
            <Link href="/dashboard/settings" className="font-medium text-foreground underline underline-offset-4">
              Change or stop these emails
            </Link>
          </p>
        </CardFooter>
      </Card>
    </PanelPage>
  )
}
