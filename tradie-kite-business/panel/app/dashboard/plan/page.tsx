import { PanelPage } from "../../../components/panel-page";
import { SampleDataTag } from "../../../components/states";
import { PlanBoard } from "./PlanBoard";

export const metadata = { title: "Plan and billing" };

export default function PlanPage() {
  return (
    <PanelPage
      title="Plan and billing"
      description="One plan, one bill. The website is an add-on to your TradieKite plan."
      badge={<SampleDataTag />}
    >
      <PlanBoard />
    </PanelPage>
  );
}
