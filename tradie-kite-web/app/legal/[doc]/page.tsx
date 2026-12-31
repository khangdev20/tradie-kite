import Link from "next/link";
import { notFound } from "next/navigation";
import { isNotice, LegalArticle, type Notice } from "@/legal/LegalArticle";
import { LEGAL_DOCS } from "@/legal/constants";

export const dynamicParams = false;
type Props = { params: Promise<{ doc: string }> };

const navLink =
  "inline-flex min-h-11 max-w-full items-center rounded-sm py-1.5 [overflow-wrap:anywhere] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2";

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
  const notices = Object.keys(LEGAL_DOCS) as Notice[];
  return (
    <main id="main" className="min-h-screen bg-warm-ivory px-5 py-10 text-ink dark:bg-deep-forest dark:text-warm-ivory">
      <nav
        aria-label="Legal navigation"
        className="mx-auto mb-8 max-w-[68ch] border-b border-current/20 pb-4 text-[length:1rem]"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Link href="/" className={`${navLink} font-semibold`}>
            ← Back to TradieKite
          </Link>
          {notices.map((key) => {
            const current = key === doc;
            return (
              <Link
                key={key}
                href={`/legal/${key}`}
                aria-current={current ? "page" : undefined}
                className={`${navLink} ${current ? "font-bold underline decoration-2" : "font-medium"}`}
              >
                {LEGAL_DOCS[key].title}
              </Link>
            );
          })}
        </div>
      </nav>
      <LegalArticle doc={doc} />
    </main>
  );
}
