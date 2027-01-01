"use client";

import { useState } from "react";
import { SampleAction } from "../../../components/action-button";
import { DashboardTable } from "../../../components/data-table";
import { SwitchField, TextField, TextareaField } from "../../../components/form-controls";
import { SegmentedControl } from "../../../components/segmented-control";
import { StatusBadge } from "../../../components/status-badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Separator } from "../../../components/ui/separator";
import { usePanelSessionActions } from "../../panel-session";

const views = ["Business", "Website and Google", "Security and activity"].map((label) => ({ label, value: label }));
const terms = ["7 days", "14 days", "30 days"].map((label) => ({ label, value: label }));
const hours = [
  ["Mon to Fri", "7:00 am to 5:00 pm"], ["Saturday", "8:00 am to 12:00 pm"],
  ["Sunday", "Closed"], ["Emergency call-outs", "24 hours, extra charge"],
];
const activity = [
  ["Today 9:14 am", "Dave", "Published the website"], ["Today 8:40 am", "Minh", "Created INV 1052"],
  ["Yesterday", "Jess", "Sent quote to Tom Ridley"], ["Yesterday", "Dave", "Connected Xero"],
  ["Mon", "Dave", "Invited Luke Kelly as Tradie"], ["Mon", "Minh", "Uploaded plumbing licence"],
  ["Fri", "Dave", "Changed bank account"],
];

export function SettingsForms() {
  const { signOut, signingOut } = usePanelSessionActions();
  const [view, setView] = useState("Business");
  const [term, setTerm] = useState("14 days");
  const [gst, setGst] = useState(true);
  const [google, setGoogle] = useState(true);
  const [twoStep, setTwoStep] = useState(true);
  const [name, setName] = useState("Dave's Plumbing");
  const [abn, setAbn] = useState("51 824 753 556");
  const [address, setAddress] = useState("12 Latrobe Tce, Paddington QLD 4064");
  const [phone, setPhone] = useState("0412 345 678");
  const [email, setEmail] = useState("dave@davesplumbing.com.au");
  const [title, setTitle] = useState("Dave's Plumbing | Plumber in Paddington, Brisbane");
  const [description, setDescription] = useState("Licensed plumber for hot water, blocked drains and bathrooms across the inner west. Fixed quotes before work starts. Book online.");

  return (
    <div className="space-y-6">
      <SegmentedControl label="Settings sections" options={views} value={view} onChange={setView} />

      {view === "Business" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Business details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <TextField label="Business name" value={name} onChange={(event) => setName(event.target.value)} />
              <TextField
                label="ABN"
                inputMode="numeric"
                value={abn}
                onChange={(event) => setAbn(event.target.value)}
                hint="Active on the ABN register. Registered for GST."
              />
              <TextField label="Business address" value={address} onChange={(event) => setAddress(event.target.value)} />
              <TextField label="Phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
              <TextField label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Opening hours
                </CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y text-sm">
                  {hours.map(([label, value]) => (
                    <div key={label} className="flex flex-wrap justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Invoices</CardTitle>
                <CardDescription>Customers have to pay within</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <SegmentedControl label="Customers have to pay within" options={terms} value={term} onChange={setTerm} />
                <Separator />
                <SwitchField
                  label="Prices include GST"
                  description="GST is worked out for you on every invoice."
                  checked={gst}
                  onChange={setGst}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      ) : view === "Website and Google" ? (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <TextField
                label="Page title"
                value={title}
                maxLength={60}
                hint={`${title.length} of 60`}
                onChange={(event) => setTitle(event.target.value)}
              />
              <TextareaField
                label="Short description"
                value={description}
                rows={3}
                maxLength={160}
                hint={`${description.length} of 160`}
                onChange={(event) => setDescription(event.target.value)}
              />
              <SwitchField
                label="Let Google list my site"
                checked={google}
                onChange={setGoogle}
                description="Turn off to keep the site private to people with the link."
              />
              <p className="text-xs text-muted-foreground">
                We add your trade, suburbs and business details so Google can show your hours and area. Visitors are counted without cookies, so there is no banner to click.
              </p>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  How it looks on Google
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="text-xs text-muted-foreground">davesplumbing.com.au</p>
                <p className="text-base font-semibold text-foreground">{title}</p>
                <p className="text-sm text-muted-foreground">{description}</p>
              </CardContent>
            </Card>

            <Card className="max-w-sm overflow-hidden py-0">
              <div aria-hidden="true" className="h-28 bg-muted" />
              <CardContent className="py-3.5">
                <p className="text-xs text-muted-foreground">davesplumbing.com.au</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">Dave&apos;s Plumbing</p>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <Card>
            <CardContent className="space-y-5 pt-6">
              <SwitchField
                label="Two-step sign-in"
                checked={twoStep}
                onChange={setTwoStep}
                description="A code from an app or text, as well as the password. Required for owners and managers."
              />
              <Separator />
              <section className="space-y-3">
                <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Where you are signed in
                </h2>
                <ul className="divide-y text-sm">
                  <li className="flex items-start justify-between gap-2 py-3 first:pt-0">
                    <div>
                      <p className="font-medium text-foreground">This computer, Chrome</p>
                      <p className="text-xs text-muted-foreground">Brisbane · now</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <StatusBadge tone="positive">This one</StatusBadge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Sign out of this computer, Chrome"
                        disabled={signingOut}
                        onClick={() => { void signOut(); }}
                      >
                        {signingOut ? "Signing out…" : "Sign out"}
                      </Button>
                    </div>
                  </li>
                  <li className="flex items-center justify-between gap-2 pt-3">
                    <div>
                      <p className="font-medium text-foreground">iPhone, TradieKite app</p>
                      <p className="text-xs text-muted-foreground">Brisbane · 2 hours ago</p>
                    </div>
                    <SampleAction label="Sign out" size="sm" variant="ghost" />
                  </li>
                </ul>
              </section>
            </CardContent>
          </Card>

          <section className="min-w-0 space-y-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">Activity</h2>
              <p className="text-xs text-muted-foreground">Who did what, kept for 12 months</p>
            </div>
            <DashboardTable
              label="Business activity"
              columns={["When", "Who", "What"].map((header) => ({ header }))}
              rows={activity}
            />
          </section>
        </div>
      )}
    </div>
  );
}
