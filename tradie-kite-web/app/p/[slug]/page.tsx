import type { Metadata } from "next";
import PublicLayout from "@/components/layout/PublicLayout";
import { PublicProfilePage } from "@/screens/PublicProfilePage";

export const metadata: Metadata = {
  title: "Public tradie profile | TradieKite",
  description: "View trade, service area, rates and customer reviews.",
};

export default async function PublicProfileRoutePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; profile?: string }>;
}) {
  const { preview, profile } = await searchParams;
  return (
    <PublicLayout>
      <PublicProfilePage preview={preview === "sample"} expectedProfile={profile} />
    </PublicLayout>
  );
}
