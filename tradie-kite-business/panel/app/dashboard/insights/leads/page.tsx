import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "../../../../lib/utils";
import { LinkButton } from "../../../../components/action-button";
import { DashboardTable, type DataColumn } from "../../../../components/data-table";
import { Alert, AlertDescription } from "../../../../components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../../components/ui/card";
import { InsightsPage } from "../InsightsPage";
import { leadSources, leadSuburbs } from "../../_data/insights";

export const metadata = { title: "Where work comes from" };

const cols: DataColumn[] = [
  { header: "Where they found you" },
  { header: "Enquiries", numeric: true, width: "90px" },
  { header: "Jobs", numeric: true, width: "70px" },
  { header: "Won", numeric: true, width: "80px" },
  { header: "Paid", numeric: true, width: "110px" },
];

export default function InsightsLeadsPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/leads">
      <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 space-y-4">
          <div className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Enquiries that turned into money</h2>
            <div className="flex h-3.5 w-full overflow-hidden rounded-md bg-muted" role="img" aria-label="Share of paid work by lead source">
              {leadSources.map(({ name, share, colorClassName }) => (
                <div key={name} className={cn("h-full", colorClassName)} style={{ width: `${share}%` }} />
              ))}
            </div>
          </div>
          <DashboardTable
            label="Enquiries, jobs and payments by source"
            columns={cols}
            rows={leadSources.map(({ name, enquiries, jobs, won, paid, colorClassName }) => [
              <span key={name} className="inline-flex items-center gap-2.5">
                <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-xs", colorClassName)} />
                {name}
              </span>,
              enquiries,
              jobs,
              won,
              <span key="paid" className="font-semibold">{paid}</span>,
            ])}
          />
        </section>

        <div className="flex flex-col gap-4">
          <Alert>
            <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
            <AlertDescription className="space-y-3 text-foreground">
              <p>
                <strong className="font-semibold">Past customers and referrals are 15% of enquiries but 34% of the money.</strong> 14 past customers are due a service. A text to them is worth more than a week of ads.
              </p>
              <LinkButton href="/dashboard/insights/repeat" size="sm" variant="outline">See who</LinkButton>
            </AlertDescription>
          </Alert>
          <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertDescription className="text-warning-container-foreground">
              <strong className="font-semibold">Facebook brought 12 enquiries and 2 small jobs.</strong> If you pay for those ads, that is the place to cut first.
            </AlertDescription>
          </Alert>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Paid work by suburb</CardTitle>
              <CardDescription>Bar is money. Right is average drive from your base.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5">
                {leadSuburbs.map(([suburb, total, drive]) => (
                  <li key={suburb} className="flex items-center gap-2.5 text-xs">
                    <span className="w-24 shrink-0 text-foreground">{suburb}</span>
                    <span aria-hidden="true" className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(total / 5340) * 100}%` }} />
                    </span>
                    <span className="w-16 shrink-0 text-right font-medium tabular-nums text-foreground">
                      ${total.toLocaleString("en-AU")}
                    </span>
                    <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">{drive}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </InsightsPage>
  );
}
