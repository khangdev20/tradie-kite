export function sampleScreenshot(name: string) {
  return `/images/walkthrough/blue/${name}.png`;
}

// The hero shows the same unaltered draft as step four of the sample job.
export const DRAFT_INVOICE = sampleScreenshot("04-invoice-draft");
