import { notFound } from "next/navigation";
import { isNotice, LegalArticle } from "@/legal/LegalArticle";
import { LEGAL_DOCS } from "@/legal/constants";

export const dynamicParams = false;
type Props = { params: Promise<{ doc: string }> };

export function generateStaticParams() {
  return Object.keys(LEGAL_DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: Props) {
  const { doc } = await params;
  if (!isNotice(doc)) notFound();
  return { title: `${LEGAL_DOCS[doc].title} | TradieKite` };
}

export default async function LegalPage({ params }: Props) {
  const { doc } = await params;
  if (!isNotice(doc)) notFound();
  return (
    <main id="main" className="min-h-screen bg-warm-ivory px-5 py-10 text-ink dark:bg-deep-forest dark:text-warm-ivory">
      <LegalArticle doc={doc} />
    </main>
  );
}
