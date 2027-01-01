import Link from "next/link";
import { PanelPage } from "../../../components/panel-page";
import { SampleDataTag } from "../../../components/states";
import { SettingsForms } from "./SettingsForms";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PanelPage
      title="Settings"
      description="The details behind the business, your website and who can get in."
      badge={<SampleDataTag />}
    >
      <Link className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4" href="/dashboard/settings/sms">
        SMS &amp; Automations
      </Link>
      <SettingsForms />
    </PanelPage>
  );
}
