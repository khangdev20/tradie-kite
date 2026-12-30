"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isNotice, LegalArticle, type Notice, type ReadNotice } from "@/legal/LegalArticle";
import { LEGAL_DOCS } from "@/legal/constants";

export function LegalLinks() {
  const [doc, setDoc] = useState<Notice | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement | null>(null);

  // Keep the form mounted. One history entry covers the reader, including cross-references.
  const read: ReadNotice = (event, next) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (!doc) opener.current = event.currentTarget;
    const method = doc ? "replaceState" : "pushState";
    window.history[method]({ joinNotice: next }, "", `#read-${next}`);
    setDoc(next);
  };

  useEffect(() => {
    function restore(event: PopStateEvent) {
      const next = event.state?.joinNotice;
      setDoc(next && isNotice(next) ? next : null);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useLayoutEffect(() => {
    const reader = dialog.current;
    if (!reader) return;
    if (doc) {
      if (!reader.open) reader.showModal();
      reader.scrollTop = 0;
      reader.querySelector("button")?.focus();
    } else if (reader.open) {
      reader.close();
      opener.current?.focus();
    }
  }, [doc]);

  return (
    <>
      <div className="mb-2 flex flex-wrap gap-x-5">
        {(["terms", "privacy"] as const).map((key) => (
          <a
            key={key}
            href={`/legal/${key}`}
            aria-haspopup="dialog"
            className="inline-flex min-h-[44px] items-center rounded-sm font-semibold text-forest-green underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={(event) => read(event, key)}
          >
            {LEGAL_DOCS[key].title}
          </a>
        ))}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="notice-title"
        className="m-auto max-h-[90dvh] w-[min(46rem,95vw)] overscroll-contain rounded-2xl bg-warm-ivory text-ink backdrop:bg-deep-forest/65 dark:bg-deep-forest dark:text-warm-ivory"
        onCancel={(event) => {
          event.preventDefault();
          window.history.back();
        }}
      >
        <div className="sticky top-0 z-10 flex justify-end bg-inherit px-4 py-2">
          <button
            type="button"
            className="min-h-[44px] rounded-lg px-3 font-semibold underline underline-offset-4 focus-visible:outline-2"
            onClick={() => window.history.back()}
          >
            Back to sign up
          </button>
        </div>
        {doc && <div className="px-5 pb-8 sm:px-10"><LegalArticle doc={doc} onRead={read} /></div>}
      </dialog>
    </>
  );
}
