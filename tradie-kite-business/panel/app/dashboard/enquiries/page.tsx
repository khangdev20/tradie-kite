import { PanelPage } from "../../../components/panel-page";
import { EnquiryInbox } from "./EnquiryInbox";

export const metadata = { title: "Enquiries" };

export default function EnquiriesPage() {
  return (
    <PanelPage title="Enquiries">
      <EnquiryInbox />
    </PanelPage>
  );
}
