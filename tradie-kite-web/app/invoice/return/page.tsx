export const metadata = { title: "Check your invoice | TradieKite", robots: { index: false, follow: false } };

export default function CheckoutReturn() {
  return (
    <main id="main" className="mx-auto max-w-md px-6 py-20 text-tm-ink">
      <h1 className="font-headline text-3xl font-bold">Return to your invoice</h1>
      <p className="mt-4 text-tm-muted">
        Close this tab or reopen the link your tradie sent. Your receipt will appear on the invoice once payment is confirmed.
      </p>
      <p className="mt-4 text-tm-muted">If you cancelled checkout, you can use the same invoice link to try again.</p>
    </main>
  );
}
