import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-warm-ivory pt-2 text-ink sm:pt-4">
      <StitchHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <StitchFooter />
    </div>
  );
}
