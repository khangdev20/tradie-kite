"use client";

import { OverlapWarning, overlapFrom } from "./AssignmentDialog";
import { useEffect, useState } from "react";
import { CalendarPlus, Clock3 } from "lucide-react";
import { scheduleJobBodySchema, type WaitingJob } from "@tradiemate/contracts/panel";
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from "../../../components/form-dialog";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardHeader } from "../../../components/ui/card";
import { Checkbox } from "../../../components/ui/checkbox";
import { Label } from "../../../components/ui/label";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select";
import type { SchedulePerson } from "../../../lib/adapters/wave23";
import { formatDay } from "../../../lib/format";
import { useScheduleJob } from "../../../lib/queries/facade";

type QueueProps = {
  jobs: WaitingJob[];
  people: SchedulePerson[];
  timezone: string | null;
  onScheduled: (jobId: string, day: string, message: string) => void;
};

export function WaitingJobs({ jobs, people, timezone, onScheduled }: QueueProps) {
  // Freeze the version the dispatcher saw, even if a background refresh replaces the row.
  const [selected, setSelected] = useState<WaitingJob | null>(null);
  const [issues, setIssues] = useState<FormIssues>({});
  const save = useScheduleJob();
  const intent = useIntentKey();
  const overlap = overlapFrom(save.error);
  const [approved, setApproved] = useState<string>();
  const needsApproval = !!overlap && approved !== overlap.revision;
  useEffect(() => {
    if (overlap?.revision) document.getElementById("waiting-override")?.focus();
  }, [overlap?.revision]);
  const available = people.some((person) => person.licenceStatus !== "blocked");
  const changed = selected && !jobs.some(j => j.jobId === selected.jobId && j.version === selected.version);

  function clearFeedback() {
    if (Object.keys(issues).length) setIssues({});
    if (save.error) save.reset();
    setApproved(undefined);
  }

  function submit(data: FormData) {
    if (!selected || !timezone || needsApproval) return;
    const result = scheduleJobBodySchema.safeParse({
      expectedVersion: selected.version, timezone, ...(overlap && { overrideRevision: overlap.revision }),
      profileId: data.get("profileId"), day: data.get("day"), time: data.get("time"),
    });
    if (!result.success) {
      const errors = fieldIssues(result.error);
      if (errors.profileId) errors.profileId = "Select a team member.";
      setIssues(errors);
      return;
    }
    setIssues({});
    const { jobId, title } = selected;
    const body = result.data;
    const name = people.find(person => person.id === body.profileId)?.name;
    save.mutate({ jobId, body, idempotencyKey: intent({ jobId, body }) }, {
      onSuccess: () => {
        setSelected(null);
        onScheduled(jobId, body.day, `${title} scheduled with ${name} on ${formatDay(body.day, "UTC")} at ${body.time} (${timezone}).`);
      },
    });
  }

  return <>
    {jobs.length > 0 && (
      <section aria-labelledby="waiting-title">
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="flex flex-row items-center gap-2 border-b px-4 py-3">
            <Clock3 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <h2 id="waiting-title" className="flex-1 text-sm font-semibold">Waiting to schedule</h2>
            <Badge variant="secondary">{jobs.length}</Badge>
          </CardHeader>
          <ul className="max-h-[min(52vh,28rem)] divide-y overflow-y-auto">
            {jobs.map(job => (
              <li key={job.jobId} className="flex items-center gap-2 px-4 py-3 focus-within:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">{job.title}</p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {[job.customerName, job.suburb].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button
                  id={`job-${job.jobId}`}
                  variant="outline"
                  className="min-h-11 shrink-0 gap-1.5 px-2 text-xs"
                  aria-label={`Set time for ${job.title}${job.customerName ? ' · ' + job.customerName : ''}`}
                  disabled={!available || !timezone}
                  onClick={() => { save.reset(); setApproved(undefined); setIssues({}); setSelected(job); }}
                >
                  <CalendarPlus aria-hidden className="size-4" />Set time
                </Button>
              </li>
            ))}
          </ul>
          {(!timezone || !available) && (
            <p role="status" className="border-t p-4 text-sm">
              {!timezone ? "Reload to check the business time zone." : "No eligible team members are available."}
            </p>
          )}
        </Card>
      </section>
    )}
    {selected && (
      <FormDialog
        title="Schedule job"
        submitLabel={overlap ? "Allow overlap and schedule" : "Confirm appointment"}
        pending={save.isPending}
        disabled={!!changed || !available || !timezone || needsApproval}
        onSubmit={submit}
        onCancel={() => setSelected(null)}
        issues={issues}
        error={changed && !save.isPending ? "This job changed. Close this window and check the latest schedule." : overlap ? undefined : save.error?.message}
      >
        <div className="break-words">
          <p className="text-sm font-medium">{selected.title}</p>
          <p className="text-sm text-muted-foreground">{[selected.customerName, selected.suburb].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <EntryField label="Date" name="day" type="date" className="min-h-11" onChange={clearFeedback} required error={issues.day} />
          <EntryField label="Time" name="time" type="time" className="min-h-11" onChange={clearFeedback} required error={issues.time} />
        </div>
        <div className="space-y-2 [&_[data-slot=native-select-wrapper]]:w-full">
          <Label htmlFor="waiting-person">Team member</Label>
          <NativeSelect id="waiting-person" name="profileId" onChange={clearFeedback} required className="h-11 w-full"
            defaultValue={people.find(p => p.id === selected.profileId && p.licenceStatus !== "blocked")?.id ?? ""}
            aria-invalid={!!issues.profileId} aria-describedby={issues.profileId ? "waiting-person-error" : undefined}>
            <NativeSelectOption value="">Select a team member</NativeSelectOption>
            {people.map(person => (
              <NativeSelectOption key={person.id} value={person.id} disabled={person.licenceStatus === "blocked"}>
                {person.name}{person.licenceStatus === "blocked" ? ` · ${person.licenceText}` : ""}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {issues.profileId && <p id="waiting-person-error" className="text-sm text-destructive">{issues.profileId}</p>}
        </div>
        {overlap && <div>
          <OverlapWarning conflict={overlap} zone={timezone ?? "Australia/Brisbane"} />
          <Label htmlFor="waiting-override" className="min-h-11 cursor-pointer">
            <Checkbox id="waiting-override" checked={!needsApproval} disabled={save.isPending}
              onCheckedChange={v => setApproved(v === true ? overlap.revision : undefined)} />
            Allow this overlap
          </Label>
        </div>}
        <p className="text-xs text-muted-foreground">Business time · {timezone}. This won’t send a message to the customer.</p>
      </FormDialog>
    )}
  </>;
}
