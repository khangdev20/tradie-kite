"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, Calendar, CreditCard, MapPin, MessageSquare, Puzzle, type LucideIcon } from "lucide-react";
import { StatusBadge } from "../../../components/status-badge";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "../../../components/ui/card";
import { integrations, type IntegrationIconKey, type IntegrationSample } from "../_data/integrations";

const ICONS: Record<IntegrationIconKey, LucideIcon> = {
  card: CreditCard,
  chart: BarChart3,
  mapPin: MapPin,
  calendar: Calendar,
  message: MessageSquare,
  puzzle: Puzzle,
};

export function IntegrationsBoard() {
  const [items, setItems] = useState<IntegrationSample[]>(() => integrations.map((item) => ({ ...item })));
  const [busy, setBusy] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function toggle(key: string) {
    const item = items.find((entry) => entry.key === key);
    if (!item || busy) return;
    if (item.connected) {
      setItems((current) => current.map((entry) => entry.key === key ? { ...entry, connected: false, detail: undefined } : entry));
      return;
    }
    setBusy(key);
    timer.current = setTimeout(() => {
      setItems((current) => current.map((entry) => entry.key === key ? { ...entry, connected: true, detail: "Connected just now" } : entry));
      setBusy(null);
    }, 900);
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => {
        const ItemIcon = ICONS[item.icon];
        return (
          <Card key={item.key} className="flex flex-col">
            <CardHeader className="flex flex-row items-center gap-3 pb-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted/50 text-foreground">
                <ItemIcon className="size-5" />
              </span>
              <h2 className="min-w-0 flex-1 text-sm font-semibold text-foreground">{item.name}</h2>
              {item.connected && <StatusBadge tone="positive">Connected</StatusBadge>}
              {item.later && <Badge variant="secondary">Later</Badge>}
            </CardHeader>
            <CardContent className="flex-1 space-y-1.5 text-sm text-muted-foreground">
              <p>{item.description}</p>
              {item.detail && <p className="text-xs font-medium text-foreground">{item.detail}</p>}
            </CardContent>
            <CardFooter className="pt-2">
              {item.locked ? (
                <p className="text-xs text-muted-foreground">Needed for payments. Change the bank account in Settings.</p>
              ) : item.later ? null : (
                <Button
                  type="button"
                  size="sm"
                  variant={item.connected ? "secondary" : "outline"}
                  disabled={busy === item.key}
                  aria-busy={busy === item.key || undefined}
                  onClick={() => toggle(item.key)}
                >
                  {busy === item.key ? "Connecting…" : item.connected ? "Disconnect" : `Connect ${item.name.split(" ")[0]}`}
                </Button>
              )}
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
