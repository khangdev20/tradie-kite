import type { TFunction } from 'i18next'
import { i18n } from '../i18n'

/**
 * Labels for queued offline actions, shared by Today and Offline & sync.
 */
export function formatQueueAction(action: string, t: TFunction = i18n.t): { title: string; subtitle: string } {
  switch (action) {
    case 'RECORD_CASH_PAYMENT':
      return { title: t('queue.cash'), subtitle: t('queue.saved') }
    case 'SAVE_SIGNATURE':
      return { title: t('queue.signature'), subtitle: t('queue.saved') }
    case 'CREATE_INVOICE':
      return { title: t('queue.invoice'), subtitle: t('queue.saved') }
    case 'CREATE_EXPENSE':
      return { title: t('queue.expense'), subtitle: t('queue.waiting') }
    case 'CREATE_JOB':
      return { title: t('jobs.create'), subtitle: t('queue.waiting') }
    case 'UPDATE_STATUS':
      return { title: t('queue.status'), subtitle: t('queue.waiting') }
    case 'ADD_JOB_PHOTO':
      return { title: t('queue.photo'), subtitle: t('queue.waiting') }
    case 'UPDATE_NOTES':
      return { title: t('queue.notes'), subtitle: t('queue.waiting') }
    default:
      return { title: t('queue.change'), subtitle: t('queue.saved') }
  }
}
