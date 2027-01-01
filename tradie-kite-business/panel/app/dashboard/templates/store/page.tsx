import { ButtonLink } from "../../../../components/legacy-website-ui/button";
import { DashboardPage } from "@tradiemate/ui";
import { TemplateCatalog } from "./TemplateCatalog";
import { editorHref } from "../../_links";

export const metadata = { title: "Template store" };

export default function TemplateStorePage() {
  return (
    <DashboardPage currentHref="/dashboard/templates/store" title="Templates"
      lead="Browse templates by trade or price. Choose a template in the site editor."
      actions={<ButtonLink size="sm" className="min-h-12!" href={editorHref}>Open editor</ButtonLink>}>
      <TemplateCatalog />
    </DashboardPage>
  );
}
