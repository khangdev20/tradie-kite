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
      <SettingsForms />
    </PanelPage>
  );
}
