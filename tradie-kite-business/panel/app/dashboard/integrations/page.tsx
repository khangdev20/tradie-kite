import { PanelPage } from "../../../components/panel-page";
import { SampleDataTag } from "../../../components/states";
import { IntegrationsBoard } from "./IntegrationsBoard";

export const metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return (
    <PanelPage
      title="Integrations"
      description="Connect the tools the business already uses. You stay in control, and can disconnect any time."
      badge={<SampleDataTag />}
    >
      <IntegrationsBoard />
      <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
        TradieKite only asks for the access each tool needs. Accounting tools get invoices and payments. Calendars get job times, not customer details.
      </p>
    </PanelPage>
  );
}
