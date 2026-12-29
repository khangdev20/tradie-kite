import type { ExpenseCreateBody } from '@tradiemate/contracts'
import api from '../services/apiService'

type ExpenseSubmission = ExpenseCreateBody & { submissionKey: string }

/** Keep the original key if a lost online response is retried from the offline queue. */
export async function submitExpense({ submissionKey, ...expense }: ExpenseSubmission, headers: Record<string, string>) {
  const response = await api.post('/earnings/expenses', expense, {
    headers: { ...headers, 'Idempotency-Key': submissionKey ?? headers['Idempotency-Key'] },
  })
  const id = response?.data?.expense?.id
  if (!id) throw new Error('Expense was not confirmed.')
  return id as string
}

export async function replayExpense(payload: ExpenseSubmission, headers: Record<string, string>) {
  await submitExpense(payload, headers)
}
