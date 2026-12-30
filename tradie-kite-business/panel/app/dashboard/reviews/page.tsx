import { DashboardPage } from "@tradiemate/ui";
import { ReviewBoard } from "./ReviewBoard";

export const metadata = { title: "Reviews" };

export default function ReviewsPage() {
  return (
    <DashboardPage currentHref="/dashboard/reviews" title="Reviews">
      <ReviewBoard />
    </DashboardPage>
  );
}
