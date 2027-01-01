'use client'

import { useState } from 'react'
import { PanelApiError } from '../../../lib/api'
import { Button } from '../../../components/ui/button'
import { panelCustomerCreateBodySchema, customerCandidateSchema } from '@tradiemate/contracts/panel'
import { TextareaField } from '../../../components/form-controls'
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { useCreateCustomer } from '../../../lib/queries/facade'

export function NewCustomer({ onCreated, onClose }: { onCreated: (id: string, existing?: boolean) => void; onClose: () => void }) {
  const create = useCreateCustomer()
  const intentKey = useIntentKey()
  const [issues, setIssues] = useState<FormIssues>({})

  const [checkedPhone, setCheckedPhone] = useState('')
  const details = create.error instanceof PanelApiError ? create.error.details as { candidates?: unknown } : null
  const candidates = customerCandidateSchema.array().safeParse(details?.candidates)
  const choosing = candidates.success && candidates.data.length > 0

  function submit(data: FormData) {
    const result = panelCustomerCreateBodySchema.safeParse({
      name: data.get('name'),
      phone: data.get('phone'),
      ...(choosing && checkedPhone === data.get('phone') ? { confirmDuplicate: true } : {}),
      email: String(data.get('email')).trim() || undefined,
      address: String(data.get('address')).trim() || undefined,
      suburb: String(data.get('suburb')).trim() || undefined,
      notes: String(data.get('notes')).trim() || undefined,
    })
    if (!result.success) {
      setIssues(fieldIssues(result.error))
      return
    }
    setIssues({})
    setCheckedPhone(String(data.get('phone')))
    create.mutate({ body: result.data, idempotencyKey: intentKey(result.data) }, {
      onSuccess: ({ id }) => onCreated(id),
    })
  }

  return (
    <FormDialog
      title="Add customer"
      submitLabel={choosing ? 'Create separate customer' : 'Save customer'}
      onSubmit={submit}
      onCancel={onClose}
      pending={create.isPending}
      error={choosing ? undefined : create.error?.message}
      issues={issues}
    >
      <EntryField label="Customer name" name="name" required maxLength={200} error={issues.name} />
      <EntryField label="Phone" name="phone" onChange={() => { if (choosing) create.reset() }} type="tel" required maxLength={20} error={issues.phone} />
      {choosing && <div className="space-y-2 rounded-lg border p-3">
        <p role="alert" className="text-sm">This phone is already in your directory. Open an existing customer without saving these changes, or create a separate record.</p>
        {candidates.data.map(match => <Button key={match.id} type="button" variant="outline"
          className="min-h-11 h-auto whitespace-normal" onClick={() => onCreated(match.id, true)}>
          Open {match.name}{match.suburb && ' · ' + match.suburb}
        </Button>)}
      </div>}
      <EntryField label="Email (optional)" name="email" type="email" maxLength={255} error={issues.email} />
      <EntryField label="Address (optional)" name="address" maxLength={500} error={issues.address} />
      <EntryField label="Suburb (optional)" name="suburb" maxLength={100} error={issues.suburb} />
      <TextareaField label="Internal note (optional)" name="notes" rows={3} maxLength={5000} />
    </FormDialog>
  )
}
