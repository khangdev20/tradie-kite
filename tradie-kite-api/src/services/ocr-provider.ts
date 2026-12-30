import type OpenAI from 'openai'

// ADR-0167: Core and the worker have no OCR transport. Only Vitest substitutes
// a simulated Responses API here. Flags, credentials and consent cannot enable it.
export function getOcrResponses(): Pick<OpenAI['responses'], 'create'> | null {
  return null
}
