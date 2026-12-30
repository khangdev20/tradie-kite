// ADR-0167. Only tests with a simulated service may mock this decision.
// Never infer permission from an older server's canScan flag or legal consent.
export function imageScanningAvailable(): boolean {
  return false
}
