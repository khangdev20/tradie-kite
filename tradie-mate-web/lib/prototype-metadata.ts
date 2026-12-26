import type { Metadata } from "next";

// Next can restore page metadata during hydration even after notFound().
export function prototypeMetadata(preview: Metadata): Metadata {
  return process.env.NODE_ENV === "development"
    ? preview
    : { title: "Page unavailable | TradieKite" };
}
