import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-warm-ivory text-ink">
      <StitchHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <StitchFooter />
    </div>
  );
}
