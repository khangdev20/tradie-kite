import { readFileSync } from 'node:fs'
import { assertCoreRole } from './config/db'
import { reviewSubmission } from './services/onboarding-review.service'

async function run() {
  await assertCoreRole('tm_core_runtime')
  const result = await reviewSubmission(JSON.parse(readFileSync(0, 'utf-8')))
  console.log(JSON.stringify(result))
}

run().then(() => process.exit(0), err => {
  console.error(err instanceof Error && !err.cause ? err.message : 'Review failed. Check the restricted service logs.')
  process.exit(1)
})
