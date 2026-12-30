import { DashboardPage } from "@tradiemate/ui";
import { EnquiryInbox } from "./EnquiryInbox";

export const metadata = { title: "Enquiries" };

export default function EnquiriesPage() {
  return (
    <DashboardPage currentHref="/dashboard/enquiries" title="Enquiries">
      <EnquiryInbox />
    </DashboardPage>
  );
}
