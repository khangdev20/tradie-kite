/**
 * Plain-English labels for queued offline actions, shared by Today and Offline & sync.
 */
export function formatQueueAction(action: string): { title: string; subtitle: string } {
  switch (action) {
    case 'RECORD_CASH_PAYMENT':
      return { title: 'Cash payment', subtitle: 'Saved on this phone' }
    case 'SAVE_SIGNATURE':
      return { title: 'Customer signature', subtitle: 'Saved on this phone' }
    case 'CREATE_INVOICE':
      return { title: 'Draft invoice', subtitle: 'Saved on this phone' }
    case 'CREATE_JOB':
      return { title: 'New job', subtitle: 'Waiting to upload' }
    case 'UPDATE_STATUS':
      return { title: 'Job status update', subtitle: 'Waiting to upload' }
    default:
      return { title: 'Pending change', subtitle: 'Saved on this phone' }
  }
}
