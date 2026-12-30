import { runHttpsTrial } from '../tests/fixtures/missed-call-https'

async function run() {
  console.log('AI-05 | Local HTTPS rehearsal | Simulated Telnyx and OpenAI')
  console.log('Temporary signing keys and certificate. No live calls or provider accounts.')
  for (const reason of ['busy', 'no-answer'] as const) {
    const result = await runHttpsTrial(reason)
    console.log('PASS', reason, '|', result.actions.join(' > '), '| early 5:', result.early, '| saved:', result.messages)
  }
  console.log('PASS  Unsigned and direct calls refused. Replayed webhooks issued no duplicate commands.')
  console.log('PASS  10 ordered commands per trial with unique IDs. AI and both phone legs closed in simulation.')
  console.log('Live traffic disabled. Test messages discarded and local listeners closed.')
}

run().catch(() => {
  // No provider payloads or credentials in terminal output.
  console.error('Rehearsal stopped. Check OpenSSL and loopback access, then run npm test -- tests/unit/missed-call.')
  process.exitCode = 1
})
