// Configuration only. Never create a queue, open a database connection or send a message here.
import { z } from 'zod'
import { accountCodes, customerWebOrigin, xeroCredentials, xeroRedirectUri } from '../src/config/integrations'

function check(label: string, verify: () => unknown) {
  try {
    verify()
    console.log('PASS', label)
  } catch {
    console.error('FAIL', label)
    process.exitCode = 1
  }
}

check('WEB_APP_URL for public customer links', () => customerWebOrigin(true))
check('XERO_CLIENT_ID and XERO_CLIENT_SECRET', () => xeroCredentials(false))
check('XERO_REDIRECT_URI for Core', () => xeroRedirectUri(true))
check('XERO_ACCOUNTS_JSON with sales, expenses and bank for each configured tenant', () => {
  const config = JSON.parse(process.env.XERO_ACCOUNTS_JSON || '{}')
  const tenants = z.array(z.string().uuid()).min(1).parse(Object.keys(config))
  for (const tenant of tenants) accountCodes(tenant)
})
