"use client";

import { useState } from "react";
import { Check, CreditCard } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../../../components/ui/card";
import { Separator } from "../../../components/ui/separator";
import { addOnBenefits, removeEffects } from "../_data/plan";

export function PlanBoard() {
  const [on, setOn] = useState(true);
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
      <Card>
        <CardHeader className="flex flex-row items-baseline justify-between gap-2 border-b pb-4">
          <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Your plan
          </CardTitle>
          <span className="text-xs text-muted-foreground">Next bill 1 Dec</span>
        </CardHeader>
        <CardContent className="pt-4">
          <dl className="divide-y text-sm tabular-nums">
            <div className="flex justify-between gap-2 py-2.5 first:pt-0">
              <dt className="text-muted-foreground">TradieKite Solo</dt>
              <dd className="font-medium text-foreground">$19.00</dd>
            </div>
            {on ? (
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted-foreground">Website add-on</dt>
                <dd className="font-medium text-foreground">$15.00</dd>
              </div>
            ) : (
              <div className="py-2.5 text-xs text-muted-foreground">No website add-on</div>
            )}
            <div className="flex justify-between gap-2 py-2.5">
              <dt className="text-muted-foreground">GST included</dt>
              <dd className="font-medium text-foreground">{on ? "$3.09" : "$1.73"}</dd>
            </div>
            <div className="flex justify-between gap-2 pt-3 font-semibold text-foreground">
              <dt>Total a month</dt>
              <dd>{on ? "$34.00" : "$19.00"}</dd>
            </div>
          </dl>
        </CardContent>
        <Separator />
        <CardFooter className="gap-2.5 py-4 text-xs text-muted-foreground">
          <CreditCard className="size-4 shrink-0" aria-hidden="true" />
          <span>Visa ending 4242</span>
        </CardFooter>
      </Card>

      {on ? (
        <section className="min-w-0 space-y-4">
          <h2 className="text-base font-semibold tracking-tight text-foreground">If you remove the website</h2>
          <ul className="divide-y border-y">
            {removeEffects.map(([title, description]) => (
              <li key={title} className="py-3.5">
                <h3 className="text-sm font-medium text-foreground">{title}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
              </li>
            ))}
          </ul>
          {confirm ? (
            <Card>
              <CardContent className="space-y-4 pt-6">
                <p className="text-sm text-foreground">
                  Remove the website from your plan? It stops at the end of this billing period, 30 Nov.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="destructive" onClick={() => { setOn(false); setConfirm(false); }}>
                    Yes, remove it
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setConfirm(false)}>
                    Keep it
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={() => setConfirm(true)}>
              Remove the website
            </Button>
          )}
        </section>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Website add-on
            </CardTitle>
            <p className="text-2xl font-semibold tracking-tight text-foreground">$15 a month</p>
            <CardDescription>GST included. Cancel any time.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="divide-y border-y text-sm">
              {addOnBenefits.map((benefit) => (
                <li key={benefit} className="flex min-h-11 items-center gap-3 py-2">
                  <Check className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
            <Button type="button" className="w-full" onClick={() => setOn(true)}>
              Add the website
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
