import { PanelPage } from "../../../components/panel-page";
import { ReviewAutomation } from "./ReviewAutomation";
import { ReviewBoard } from "./ReviewBoard";

export const metadata = { title: "Reviews" };

export default function ReviewsPage() {
  return (
    <PanelPage title="Reviews">
      <ReviewAutomation />
      <ReviewBoard />
    </PanelPage>
  );
}
