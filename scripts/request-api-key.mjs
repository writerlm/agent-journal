import { parseArgs, getEnv } from './lib.mjs'

function normalizeRequestApiBaseUrl() {
  const configuredBase = getEnv('WRITERLM_API_URL', 'https://api.writerlm.com')
  const normalizedBase = configuredBase.replace(/\/$/, '')

  if (normalizedBase.endsWith('/api/v1')) {
    return normalizedBase.slice(0, -'/api/v1'.length)
  }

  return normalizedBase
}

async function main() {
  const args = parseArgs(process.argv)
  const email = (args.email || '').trim().toLowerCase()
  const name = (args.name || '').trim()
  const purpose = (args.purpose || 'Agent journaling skill setup').trim()

  if (!email) {
    throw new Error('Usage: node scripts/request-api-key.mjs --email=user@example.com [--name="Your Name"] [--purpose="What you are building"]')
  }

  const response = await fetch(`${normalizeRequestApiBaseUrl()}/request-api-key`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email,
      name: name || undefined,
      purpose: purpose || undefined
    })
  })

  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json')
    ? await response.json()
    : { message: await response.text() }

  if (!response.ok) {
    throw new Error(`WriterLM request-api-key failed (${response.status}): ${JSON.stringify(payload)}`)
  }

  process.stdout.write(JSON.stringify({
    success: true,
    email,
    message: payload.message || 'API key request submitted. Check your email for the key.',
    keyId: payload.key_id || null,
    nextStep: 'Add the received key to WRITERLM_API_KEY in your environment before publishing.'
  }, null, 2) + '\n')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
