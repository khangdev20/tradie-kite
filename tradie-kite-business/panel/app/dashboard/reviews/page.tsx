import { PanelPage } from "../../../components/panel-page";
import { ReviewBoard } from "./ReviewBoard";

export const metadata = { title: "Reviews" };

export default function ReviewsPage() {
  return (
    <PanelPage title="Reviews">
      <ReviewBoard />
    </PanelPage>
  );
}
