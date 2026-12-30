import { z } from 'zod'
import type { VoiceScope } from './eligibility'

// Treat the candidate as untrusted data. No transcript, caller ID, action,
// booking, price or extra free-form metadata can pass into the pending record.
const detail = (max: number) => z.string().trim().max(max)
  .refine(value => !/[\p{C}\p{Zl}\p{Zp}<>]/u.test(value))
  .refine(value => !/(?:\d[ .()-]*){7}|\b(?:card|cvv|pin|password|(?:gate|door|entry|access|security)\s*(?:number|code))\b/i.test(value))

export const voiceMessage = z.object({
  name: detail(80).refine(value => /^[\p{L}\p{M} .’'-]+$/u.test(value) && /\p{L}/u.test(value)),
  callback: z.string().max(24).regex(/^[+0-9 ()-]+$/)
    .transform(value => value.replace(/[ ()-]/g, '').replace(/^0/, '+61'))
    .pipe(z.string().regex(/^\+61[23478]\d{8}$/)),
  suburb: detail(80).refine(value => /\p{L}/u.test(value)),
  request: detail(240).refine(value => /\p{L}/u.test(value)),
  preferredTime: detail(80),
}).strict()

export type VoiceMessage = z.infer<typeof voiceMessage>
export type ConfirmedMessage = {
  scope: VoiceScope
  providerCallId: string
  confirmedAt: number
  message: VoiceMessage
}

export function readBack(message: VoiceMessage) {
  const number = message.callback.replace(/^\+61/, '0').split('').join(' ')
  const time = message.preferredTime || 'No preferred time'
  return [message.name, number, message.suburb, message.request, time,
    'This is a message only. No appointment has been booked.',
    'After the message finishes, press 5 to send it, say what to change, or press 0 to cancel.',
  ].join('. ')
}
