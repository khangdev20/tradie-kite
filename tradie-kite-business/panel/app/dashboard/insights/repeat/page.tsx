import { CheckCircle2 } from "lucide-react";
import { SampleAction } from "../../../../components/action-button";
import { StatusBadge } from "../../../../components/status-badge";
import { SummaryMetrics } from "../../../../components/summary-metrics";
import { Alert, AlertDescription } from "../../../../components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../../components/ui/card";
import { InsightsPage } from "../InsightsPage";
import { repeatDue, repeatQuiet } from "../../_data/insights";

export const metadata = { title: "Repeat work" };

export default function InsightsRepeatPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/repeat">
      <div className="space-y-6">
        <SummaryMetrics
          label="Repeat work summary"
          items={[
            { label: "Customers who came back", value: "38%", note: "Up from 31% last year", noteTone: "positive" },
            { label: "Repeat work this quarter", value: "$11,920", note: "34% of all work" },
            { label: "Due in the next 60 days", value: "$17,580", note: "30 jobs you could book now" },
          ]}
        />

        <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Card className="gap-0 overflow-hidden py-0">
            <CardHeader className="border-b px-5 py-4">
              <CardTitle>
                <h2 className="text-base font-semibold tracking-tight">Work that is due</h2>
              </CardTitle>
              <CardDescription>Worked out from past jobs. Set which jobs repeat in your price list.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <ul aria-label="Work that is due" className="divide-y">
                {repeatDue.map(({ work, customer, due, dueTone, value, action }, index) => (
                  <li key={work} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block font-medium text-foreground">{work}</span>
                      <span className="block text-xs text-muted-foreground">{customer}</span>
                    </span>
                    <span className="shrink-0">
                      <StatusBadge tone={dueTone} dot={false}>{due}</StatusBadge>
                    </span>
                    <span className="w-24 shrink-0 text-right font-semibold tabular-nums text-foreground">{value}</span>
                    <span className="flex shrink-0 justify-end">
                      <SampleAction label={action} variant={index === 0 ? "default" : "outline"} size="sm" />
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-4">
            <Alert>
              <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
              <AlertDescription className="text-foreground">
                <strong className="font-semibold">Text before you need the work.</strong> The 14 backflow tests are a law requirement, so most people say yes. Last year 11 of 13 booked after one text.
              </AlertDescription>
            </Alert>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Good customers gone quiet</CardTitle>
                <CardDescription>Spent the most, no job in 12 months or more. 23 in total.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="divide-y text-sm">
                  {repeatQuiet.map(([name, note, amount]) => (
                    <li key={name} className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-foreground">{name}</span>
                        <span className="block text-xs text-muted-foreground">{note}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums text-foreground">{amount}</span>
                    </li>
                  ))}
                </ul>
                <SampleAction label="Write to all 23" variant="outline" size="sm" />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </InsightsPage>
  );
}
