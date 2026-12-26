import { ReviewForm } from "./ReviewForm";

export const metadata = {
  title: "Review your tradie | TradieKite",
  robots: { index: false, follow: false },
};

export default function ReviewPage() {
  return (
    <main id="main" className="mx-auto max-w-lg px-5 py-12">
      <h1 className="mb-6 font-headline text-3xl font-bold">Review your tradie</h1>
      <ReviewForm />
    </main>
  );
}
