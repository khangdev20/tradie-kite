"use client";

import { useId, useState } from "react";
import { AlertTriangle, Check, Minus } from "lucide-react";
import { cn } from "../../../lib/utils";
import { SampleAction } from "../../../components/action-button";
import { DashboardTable, type DataColumn } from "../../../components/data-table";
import { TextField } from "../../../components/form-controls";
import { SegmentedControl } from "../../../components/segmented-control";
import { StatusBadge, type StatusTone } from "../../../components/status-badge";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { team } from "../_data/team";
import { permissions } from "../_data/permissions";
import { usePanelSession } from "../../panel-session";

const options = [{ value: "people", label: "People" }, { value: "roles", label: "Roles and access" }] as const;
const inviteRoles = ["Manager", "Tradie"] as const;
const roleDescriptions = {
  Manager: "Runs the diary and quotes. Cannot see earnings, payouts or bank details.",
  Tradie: "Sees only their own jobs and invoices. Must upload their own licences.",
};
const tones: Record<string, StatusTone> = { ok: "positive", warn: "warning", bad: "danger", na: "neutral" };
const columns: DataColumn[] = [
  { header: "Person" },
  { header: "Role", width: "110px" },
  { header: "Licences and documents", width: "240px" },
  { header: "Jobs this week", numeric: true, width: "110px" },
  { header: "Last seen", width: "110px" },
];
const matrixRoles = ["Owner", "Manager", "Tradie"] as const;

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export function TeamDirectory() {
  const { role } = usePanelSession();
  const [section, setSection] = useState<(typeof options)[number]["value"]>("people");
  const [inviteRole, setInviteRole] = useState<(typeof inviteRoles)[number]>("Tradie");
  const roleHelpId = useId();

  return (
    <div className="space-y-5">
      <SegmentedControl label="Team view" options={[...options]} value={section} onChange={setSection} />

      {section === "people" ? (
        <div className="space-y-4">
          <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertDescription className="text-warning-container-foreground">
              <strong className="font-semibold">2 people need attention.</strong> Minh&apos;s plumbing licence ends in 18 days. Luke cannot be given jobs until he uploads his White Card.
            </AlertDescription>
          </Alert>

          <DashboardTable
            label="Team members"
            columns={columns}
            rows={team.map(([, name, personRole, trade, tone, status, jobs, seen]) => [
              <div key={name} className="flex items-center gap-3">
                <Avatar className="size-9 shrink-0">
                  <AvatarFallback className="text-xs font-medium">{initials(name)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium text-foreground">{name}</p>
                  <p className="text-xs text-muted-foreground">{trade}</p>
                </div>
              </div>,
              personRole,
              <StatusBadge key="status" tone={tones[tone] ?? "neutral"}>{status}</StatusBadge>,
              jobs,
              <span className="text-muted-foreground" key="seen">{seen}</span>,
            ])}
          />

          <div className="flex flex-wrap gap-6 text-xs text-muted-foreground">
            <span>Someone with an expired or missing licence is blocked from new jobs. Their old jobs stay.</span>
            <span>Sign-in uses email and password, with a code if you turn on two-step.</span>
          </div>
        </div>
      ) : (
        <div className={role === "owner" ? "grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]" : undefined}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table className="w-full text-sm">
              <TableCaption className="sr-only">Permissions by role</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">What they can do</TableHead>
                  {matrixRoles.map((matrixRole) => (
                    <TableHead
                      key={matrixRole}
                      scope="col"
                      className={cn("w-24 text-center", matrixRole === inviteRole && "font-semibold text-foreground")}
                    >
                      {matrixRole}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {permissions.map(([permission, roles]) => (
                  <TableRow key={permission}>
                    <TableCell>{permission}</TableCell>
                    {roles.map((allowed, index) => (
                      <TableCell
                        key={matrixRoles[index]}
                        className={cn("w-24 text-center", matrixRoles[index] === inviteRole && "bg-muted/50")}
                      >
                        {allowed ? (
                          <span className="inline-flex items-center justify-center" role="img" aria-label={`${matrixRoles[index]}: allowed`}>
                            <Check className="size-4 text-success" aria-hidden="true" />
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center" role="img" aria-label={`${matrixRoles[index]}: no access`}>
                            <Minus className="size-4 text-muted-foreground/50" aria-hidden="true" />
                          </span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {role === "owner" && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Invite someone
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <TextField label="Email or mobile" placeholder="name@example.com" />
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-foreground">Their role</p>
                  <SegmentedControl
                    label="Their role"
                    options={inviteRoles.map((label) => ({ label, value: label }))}
                    value={inviteRole}
                    onChange={setInviteRole}
                  />
                  <p id={roleHelpId} className="text-xs text-muted-foreground">{roleDescriptions[inviteRole]}</p>
                </div>
                <SampleAction label="Send invite" variant="default" className="w-full [&>button]:w-full" />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
