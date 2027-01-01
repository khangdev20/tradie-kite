import { SampleAction } from "../../../components/action-button";
import { PanelPage } from "../../../components/panel-page";
import { SampleDataTag } from "../../../components/states";
import { TeamDirectory } from "./TeamDirectory";

export const metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <PanelPage
      title="Team"
      description="Everyone who works under Dave's Plumbing. Each person keeps their own licences."
      badge={<SampleDataTag />}
      actions={<SampleAction label="Invite a person" size="sm" />}
    >
      <TeamDirectory />
    </PanelPage>
  );
}
