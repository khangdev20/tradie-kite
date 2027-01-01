export const metadata = { title: "Check your deposit | TradieKite", robots: { index: false, follow: false } };

export default function DepositReturn() {
  return (
    <main id="main" className="mx-auto max-w-md px-6 py-20 text-ink">
      <h1 className="font-headline text-3xl font-bold">Return to your quote</h1>
      <p className="mt-4">Close this tab or reopen the quote link your tradie sent. Choose “Check payment status” to see whether your deposit has been received.</p>
      <p className="mt-4">If you cancelled, you can continue from the same quote.</p>
    </main>
  );
}
