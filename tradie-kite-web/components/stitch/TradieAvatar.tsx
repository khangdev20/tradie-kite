"use client";

import Image from "next/image";
import { useState } from "react";
import type { displayTradie } from "@/lib/public-tradies";

export function TradieAvatar({ tradie }: { tradie: ReturnType<typeof displayTradie> }) {
  const [failed, setFailed] = useState<string | null>(null);
  const { photo, firstName, lastName } = tradie;
  return (
    <span
      aria-hidden="true"
      className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-soft-sage font-headline text-lg font-extrabold uppercase text-forest-green sm:size-16 sm:text-xl"
    >
      {photo && photo !== failed ? (
        <Image
          src={photo}
          fill
          alt=""
          unoptimized
          className="object-cover"
          onError={() => setFailed(photo)}
        />
      ) : (
        firstName.charAt(0) + lastName.charAt(0)
      )}
    </span>
  );
}
