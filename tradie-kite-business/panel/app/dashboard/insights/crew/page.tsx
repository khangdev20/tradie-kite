import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { LinkButton } from "../../../../components/action-button";
import { Alert, AlertDescription } from "../../../../components/ui/alert";
import { Avatar, AvatarFallback } from "../../../../components/ui/avatar";
import { Card, CardContent, CardHeader } from "../../../../components/ui/card";
import { InsightsPage } from "../InsightsPage";
import { crewInsights } from "../../_data/insights";

export const metadata = { title: "Crew insights" };

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export default function InsightsCrewPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/crew">
      <div className="space-y-4">
        <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {crewInsights.map((person) => (
            <Card key={person.name}>
              <CardHeader className="flex flex-row items-center gap-3 pb-3">
                <Avatar className="size-10 shrink-0">
                  <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                    {initials(person.name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">{person.name}</h2>
                  <p className="text-xs text-muted-foreground">{person.role}</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <p className="flex justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">Time paid for by customers</span>
                    <strong className="font-semibold text-foreground">{person.share}%</strong>
                  </p>
                  <div className="flex h-3 w-full overflow-hidden rounded-md bg-muted" role="img" aria-label={`On the job ${person.hours}h, Driving ${person.driving}h`}>
                    <div className="h-full bg-primary" style={{ width: `${person.share}%` }} />
                    <div className="h-full bg-sage" style={{ width: `${person.driveShare}%` }} />
                  </div>
                  <p className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span>On the job {person.hours}h</span>
                    <span>Driving {person.driving}h</span>
                    <span>Other {person.other}h</span>
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 border-t pt-3">
                  <div>
                    <dt className="text-xs text-muted-foreground">Work done</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">{person.work}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Call-backs to fix</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">{person.callbacks}</dd>
                  </div>
                </dl>
                <p className="text-xs leading-relaxed text-muted-foreground">{person.note}</p>
              </CardContent>
            </Card>
          ))}

          <div className="flex flex-col gap-3">
            <Alert>
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              <AlertDescription className="space-y-3 text-foreground">
                <p>
                  <strong className="font-semibold">Dave drives 96 hours a quarter, 20% of his time.</strong> 11 of his jobs were in Hamilton or Bardon on the same days as Minh. Grouping by area would free about 25 hours.
                </p>
                <LinkButton href="/dashboard/schedule" size="sm" variant="outline">Open schedule</LinkButton>
              </AlertDescription>
            </Alert>
            <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription className="space-y-3 text-warning-container-foreground">
                <p>
                  <strong className="font-semibold">Minh&apos;s licence ends 16 Dec.</strong> After that he cannot be given gas or drainage jobs.
                </p>
                <LinkButton href="/dashboard/team" size="sm" variant="outline">Nudge</LinkButton>
              </AlertDescription>
            </Alert>
            <Card>
              <CardHeader className="pb-2">
                <h2 className="text-sm font-semibold text-foreground">Not counted yet</h2>
              </CardHeader>
              <CardContent>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Luke Kelly has not accepted his invite. Jess Rowe works in the office, so her hours are not job hours.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Hours come from starting and finishing jobs in the app, and driving from arrival tracking. Nobody is tracked outside a job.
        </p>
      </div>
    </InsightsPage>
  );
}
