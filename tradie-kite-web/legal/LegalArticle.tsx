import type { MouseEvent } from "react";
import terms from "../../docs/legal/terms-and-conditions.md";
import privacy from "../../docs/legal/privacy-policy.md";
import community from "../../docs/legal/community-standards.md";
import { LEGAL_DOCS } from "./constants";

const sources = { terms, privacy, community };
export type Notice = keyof typeof LEGAL_DOCS;
export type ReadNotice = (event: MouseEvent<HTMLAnchorElement>, notice: Notice) => void;

export function isNotice(value: string): value is Notice {
  return Object.hasOwn(sources, value);
}

const linkStyle = "inline-flex min-h-[44px] max-w-full items-center rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

// The legal drafts use bold, emphasis and links. Render plain React text for everything else.
function inline(text: string, onRead?: ReadNotice) {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g).map((part, index) => {
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return part;
    const [, label, path] = link;
    const doc = (Object.keys(LEGAL_DOCS) as Notice[]).find(
      (key) => path === LEGAL_DOCS[key].source.replace("docs/legal/", "./"),
    );
    if (doc) {
      return (
        <a key={index} className={linkStyle} href={`/legal/${doc}`} onClick={onRead && ((e) => onRead(e, doc))}>
          {label}
        </a>
      );
    }
    if (!path.startsWith("https://")) return label;
    return <a key={index} className={linkStyle} href={path} target="_blank" rel="noreferrer">{label}<span className="sr-only"> (opens in a new tab)</span></a>;
  });
}

export function LegalArticle({ doc, onRead }: { doc: Notice; onRead?: ReadNotice }) {
  // Some clauses put a list immediately after the introductory sentence.
  const [title, ...blocks] = sources[doc].trim()
    .replace(/\r\n/g, "\n")
    .replace(/^(?!- )(.+)\n(?=- )/gm, "$1\n\n")
    .split(/\n{2,}/);
  const Title = onRead ? "h2" : "h1";
  const Section = onRead ? "h3" : "h2";
  return (
    <article className="mx-auto max-w-[68ch] space-y-4 text-[length:1rem] leading-relaxed [overflow-wrap:anywhere]">
      <Title id="notice-title" className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">
        {title.replace(/^# /, "")}
      </Title>
      {blocks.map((block, i) => {
        if (block === "---") return <hr key={i} className="border-current opacity-25" />;
        if (block.startsWith("## ")) {
          return <Section key={i} className="pt-3 font-display text-xl font-bold leading-snug">{block.slice(3)}</Section>;
        }
        if (block.startsWith("> ")) {
          return <blockquote key={i} className="border-l-4 border-kite-gold pl-4">{inline(block.slice(2), onRead)}</blockquote>;
        }
        if (block.startsWith("- ")) {
          return (
            <ul key={i} className="list-disc space-y-2 pl-5">
              {block.split("\n").map((item, j) => <li key={j}>{inline(item.slice(2), onRead)}</li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-line">{inline(block, onRead)}</p>;
      })}
    </article>
  );
}
