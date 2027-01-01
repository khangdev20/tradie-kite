import type { ReactNode } from 'react'
import { PanelPage } from '../../../components/panel-page'
import { SampleDataTag } from '../../../components/states'
import { Avatar, AvatarFallback } from '../../../components/ui/avatar'
import { Card, CardContent, CardFooter, CardHeader } from '../../../components/ui/card'
import { Separator } from '../../../components/ui/separator'

export const metadata = { title: 'Customer texts' }

function MessageBubble({
  date,
  children,
  linkPreview,
}: {
  date: string
  children: ReactNode
  linkPreview?: ReactNode
}) {
  return (
    <li className="space-y-1.5">
      <p className="text-center text-xs text-muted-foreground">{date}</p>
      <div className="max-w-[90%] rounded-lg rounded-bl-sm border border-border bg-surface-container px-4 py-2.5 text-sm leading-relaxed text-foreground">
        {children}
      </div>
      {linkPreview && <div className="pt-1">{linkPreview}</div>}
    </li>
  )
}

export default function SiteSmsPage() {
  return (
    <PanelPage
      title="DavesPlumb"
      description="Text message · replies not supported"
      badge={<SampleDataTag />}
      className="max-w-lg"
    >
      <Card>
        <CardHeader className="flex flex-col items-center gap-2 border-b py-4 text-center">
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">DP</AvatarFallback>
          </Avatar>
          <p className="text-sm font-semibold text-foreground">Dave&apos;s Plumbing</p>
        </CardHeader>

        <CardContent className="py-5">
          <ol aria-label="Example texts from Dave’s Plumbing" className="space-y-5">
            <MessageBubble date="Mon 1 Dec, 4:12 pm">
              Booking confirmed: Tue 2 Dec, 8 to 10 am. Details:{' '}
              <span className="break-all font-medium underline underline-offset-2">davesplumbing.com.au/q/R7c2</span>
            </MessageBubble>
            <MessageBubble
              date="Tue 2 Dec, 7:58 am"
              linkPreview={
                <div className="inline-flex max-w-[92%] items-start gap-2.5 rounded-lg border bg-background px-3 py-2 text-left text-xs">
                  <Avatar className="size-7 shrink-0">
                    <AvatarFallback className="bg-primary text-[10px] font-semibold text-primary-foreground">DP</AvatarFallback>
                  </Avatar>
                  <span>
                    <strong className="block font-semibold text-foreground">Dave&apos;s Plumbing</strong>
                    <span className="block text-foreground">Dave is on his way</span>
                    <span className="block text-muted-foreground">davesplumbing.com.au</span>
                  </span>
                </div>
              }
            >
              Dave is on his way, about 25 min. Follow him live:{' '}
              <span className="break-all font-medium underline underline-offset-2">davesplumbing.com.au/t/8fK2</span>
            </MessageBubble>
            <MessageBubble date="Tue 2 Dec, 11:40 am">
              Invoice INV 1042, $286.00 incl. GST. Pay by card:{' '}
              <span className="break-all font-medium underline underline-offset-2">davesplumbing.com.au/pay/K3v9</span>
            </MessageBubble>
            <MessageBubble date="Thu 4 Dec, 10:00 am">
              How did we go? Leave a review:{' '}
              <span className="break-all font-medium underline underline-offset-2">davesplumbing.com.au/r/Lp9</span>
            </MessageBubble>
          </ol>
        </CardContent>

        <Separator />
        <CardFooter className="bg-muted/30 py-4 text-xs text-muted-foreground">
          Every link opens on davesplumbing.com.au because Dave connected his own domain. Without one, links use daves-plumbing.tradiemate.site.
        </CardFooter>
      </Card>
    </PanelPage>
  )
}
