import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { DashboardTable, type DataColumn } from "../../../components/data-table";
import { StatusBadge } from "../../../components/status-badge";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { InsightsPage } from "./InsightsPage";
import { editorHref } from "../_links";
import { cashFlow, profitByJobType } from "../_data/insights";

export const metadata = { title: "Money insights" };

const columns: DataColumn[] = [
  { header: "Job type" },
  { header: "Jobs", numeric: true, width: "60px" },
  { header: "Avg", numeric: true, width: "84px" },
  { header: "Margin", width: "160px" },
  { header: "Quoted / real", numeric: true, width: "110px" },
];

export default function InsightsMoneyPage() {
  const maxCash = Math.max(...cashFlow.flatMap(w => [w.incoming, w.outgoing]));

  return (
    <InsightsPage currentHref="/dashboard/insights">
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle>
                <h2 className="text-base font-semibold tracking-tight">Profit, last 90 days</h2>
              </CardTitle>
              <StatusBadge tone="positive" dot={false}>Margin 37%</StatusBadge>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
                <strong className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">$11,764</strong>
                <span>kept from $31,864 of work (ex GST)</span>
              </p>

              <div className="space-y-2">
                <div className="flex h-4 w-full overflow-hidden rounded-md bg-muted" role="img" aria-label="Materials 28%, Labour 35%, Profit 37%">
                  <div className="h-full bg-surface-container-muted" style={{ width: "28%" }} />
                  <div className="h-full bg-sage" style={{ width: "35%" }} />
                  <div className="h-full bg-primary" style={{ width: "37%" }} />
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-surface-container-muted" aria-hidden="true" />Materials $8,920</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-sage" aria-hidden="true" />Labour $11,180</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-primary" aria-hidden="true" />Profit $11,764</span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Materials come from receipts linked to jobs. Labour is hours on the job times each person&apos;s cost rate, set in Team.
              </p>

              <dl className="grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Margin</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-foreground">
                    37% <span className="text-xs font-medium text-success">up from 33%</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Profit per job</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">$184</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Profit per hour on the job</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">$18</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2 pb-3">
              <CardTitle>
                <h2 className="text-base font-semibold tracking-tight">Next 30 days</h2>
              </CardTitle>
              <CardDescription>Expected, not promised</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="flex flex-wrap gap-x-6 gap-y-2">
                {[["Coming in", "$9,860"], ["Going out", "$2,410"], ["Set aside for BAS", "$2,774"]].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="grid grid-cols-4 gap-3 pt-2" role="img" aria-label="Weekly expected cash flow comparison">
                {cashFlow.map(week => (
                  <div key={week.label} className="space-y-1.5 text-center">
                    <div className="flex h-24 items-end justify-center gap-1.5">
                      <div className="w-3 rounded-t-xs bg-primary" style={{ height: `${Math.round((week.incoming / maxCash) * 100)}%` }} />
                      <div className="w-3 rounded-t-xs bg-sage" style={{ height: `${Math.round((week.outgoing / maxCash) * 100)}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground">{week.label}</p>
                  </div>
                ))}
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                BAS due 28 Feb: GST of $3,186.36 collected, less $412.00 paid on expenses. An estimate from your records, not tax advice.{" "}
                <Link href="/dashboard/reports" className="font-medium text-foreground underline underline-offset-4">See BAS</Link>
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[1.25fr_1fr]">
          <section className="min-w-0 space-y-3">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Profit by job type</h2>
            <DashboardTable
              label="Profit by job type"
              columns={columns}
              rows={profitByJobType.map(({ type, jobs, avg, margin, barColor, hours, overHours }) => [
                type,
                jobs,
                avg,
                <span key="margin" className="flex w-full items-center gap-2.5">
                  <span aria-hidden="true" className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={`block h-full rounded-full ${barColor}`} style={{ width: `${margin * 2}%` }} />
                  </span>
                  <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{margin}%</span>
                </span>,
                <span key="hours" className={overHours ? "font-semibold text-destructive" : undefined}>{hours}</span>,
              ])}
            />
          </section>

          <div className="flex flex-col gap-3">
            <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription className="space-y-2 text-warning-container-foreground">
                <p>
                  <strong className="font-semibold">Blocked drains take 1.6 hours, but you quote 1.</strong> That is about $1,520 of unpaid time over 22 jobs. Raising the drain price from $260 to $330 would cover it.
                </p>
                <Link href={editorHref} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                  Edit price list
                </Link>
              </AlertDescription>
            </Alert>
            <Alert>
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              <AlertDescription className="space-y-2 text-foreground">
                <p>
                  <strong className="font-semibold">Hot water pays best.</strong> 41% margin and $1,420 a job. It is 6% of your website traffic. Put it first on your site.
                </p>
                <Link href={editorHref} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                  Edit site
                </Link>
              </AlertDescription>
            </Alert>
          </div>
        </div>
      </div>
    </InsightsPage>
  );
}
