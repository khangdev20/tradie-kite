'use client'

import { useState } from 'react'
import { panelCustomerCreateBodySchema } from '@tradiemate/contracts/panel'
import { TextareaField } from '../../../components/form-controls'
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { useCreateCustomer } from '../../../lib/queries/facade'

export function NewCustomer({ onCreated, onClose }: { onCreated: (id: string) => void; onClose: () => void }) {
  const create = useCreateCustomer()
  const intentKey = useIntentKey()
  const [issues, setIssues] = useState<FormIssues>({})

  function submit(data: FormData) {
    const result = panelCustomerCreateBodySchema.safeParse({
      name: data.get('name'),
      phone: data.get('phone'),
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
    create.mutate({ body: result.data, idempotencyKey: intentKey(result.data) }, {
      onSuccess: ({ id }) => onCreated(id),
    })
  }

  return (
    <FormDialog
      title="Add customer"
      submitLabel="Save customer"
      onSubmit={submit}
      onCancel={onClose}
      pending={create.isPending}
      error={create.error?.message}
      issues={issues}
    >
      <EntryField label="Customer name" name="name" required maxLength={200} error={issues.name} />
      <EntryField label="Phone" name="phone" type="tel" required maxLength={20} error={issues.phone} />
      <EntryField label="Email (optional)" name="email" type="email" maxLength={255} error={issues.email} />
      <EntryField label="Address (optional)" name="address" maxLength={500} error={issues.address} />
      <EntryField label="Suburb (optional)" name="suburb" maxLength={100} error={issues.suburb} />
      <TextareaField label="Internal note (optional)" name="notes" rows={3} maxLength={5000} />
    </FormDialog>
  )
}
