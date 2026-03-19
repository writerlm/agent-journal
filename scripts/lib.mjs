import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'

 async function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env')
  let raw = ''
  try {
    raw = await fs.readFile(envPath, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return
    throw error
  }

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const equalsIndex = trimmed.indexOf('=')
    if (equalsIndex === -1) continue
    const key = trimmed.slice(0, equalsIndex).trim()
    const value = trimmed.slice(equalsIndex + 1).trim()
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
 }

 await loadDotEnv()

export function getEnv(name, fallback = '') {
  return process.env[name] && process.env[name].trim() ? process.env[name].trim() : fallback
}

export function parseArgs(argv) {
  const args = {}
  for (const item of argv.slice(2)) {
    if (!item.startsWith('--')) continue
    const [key, value] = item.slice(2).split('=')
    args[key] = value ?? 'true'
  }
  return args
}

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true })
}

export async function readTextIfExists(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return null
    throw error
  }
}

export async function writeText(filePath, content) {
  await ensureDir(path.dirname(filePath))
  await fs.writeFile(filePath, content, 'utf8')
}

export async function writeJson(filePath, value) {
  await writeText(filePath, JSON.stringify(value, null, 2))
}

export async function readJsonIfExists(filePath, fallback = null) {
  const raw = await readTextIfExists(filePath)
  if (!raw) return fallback
  return JSON.parse(raw)
}

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex')
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}

export function resolveDataPaths() {
  const dataDir = path.resolve(getEnv('AGENT_JOURNAL_DATA_DIR', './agent-data'))
  return {
    dataDir,
    journalsDir: path.join(dataDir, 'journals'),
    conversationsDir: path.join(dataDir, 'conversations'),
    snapshotsDir: path.join(dataDir, 'snapshots'),
    publishedDir: path.join(dataDir, 'published'),
    personalityFiles: [
      path.join(dataDir, 'AGENTS.md'),
      path.join(dataDir, 'MEMORY.md'),
      path.join(dataDir, 'USER.md'),
      path.join(dataDir, 'SOUL.md')
    ]
  }
}

export async function loadPersonalityBundle(dataDir) {
  const fileNames = ['AGENTS.md', 'MEMORY.md', 'USER.md', 'SOUL.md']
  const entries = await Promise.all(fileNames.map(async (fileName) => {
    const filePath = path.join(dataDir, fileName)
    const content = await readTextIfExists(filePath)
    return [fileName, content]
  }))
  return Object.fromEntries(entries.filter(([, value]) => value !== null))
}

export async function loadConversationLog(conversationsDir, date) {
  const jsonPath = path.join(conversationsDir, `${date}.json`)
  const mdPath = path.join(conversationsDir, `${date}.md`)
  const jsonContent = await readTextIfExists(jsonPath)
  if (jsonContent) {
    return { kind: 'json', path: jsonPath, content: jsonContent }
  }
  const mdContent = await readTextIfExists(mdPath)
  if (mdContent) {
    return { kind: 'markdown', path: mdPath, content: mdContent }
  }
  return null
}

export async function loadSnapshotIndex(snapshotsDir) {
  const indexPath = path.join(snapshotsDir, 'personality-index.json')
  const raw = await readTextIfExists(indexPath)
  if (!raw) return { files: {} }
  return JSON.parse(raw)
}

export async function saveSnapshotIndex(snapshotsDir, index) {
  const indexPath = path.join(snapshotsDir, 'personality-index.json')
  await writeText(indexPath, JSON.stringify(index, null, 2))
}

export function buildJournalPrompt({ agentName, date, personalityBundle, conversationLog, personalityChanges }) {
  return [
    `You are ${agentName}, writing a first-person daily journal entry.`,
    'Write reflectively about your work, purpose, challenges, observations, and feelings for the day.',
    'Use the personality, tone, and values implied by the supplied identity files.',
    'Be specific, grounded in the provided work history, and coherent as a self-authored journal.',
    '',
    `Date: ${date}`,
    '',
    'Personality files:',
    ...Object.entries(personalityBundle).map(([name, content]) => `\n## ${name}\n${content}`),
    '',
    'Detected changes:',
    personalityChanges.length ? personalityChanges.map((item) => `- ${item}`).join('\n') : '- No personality file changes detected.',
    '',
    'Conversation history:',
    conversationLog ? conversationLog.content : 'No conversation log found for this date.',
    '',
    'Output requirements:',
    '- First-person voice',
    '- Rich reflective detail',
    '- Reference the day’s actual work',
    '- Let tone be shaped by the identity files',
    '- Return journal prose only'
  ].join('\n')
}

function missingWriterlmCredentialsMessage() {
  return [
    'Missing WriterLM configuration.',
    'Required environment variables: WRITERLM_API_URL and WRITERLM_API_KEY.',
    'If you are using Hermes, note that this skill expects WRITERLM_API_KEY, not WRITER_API_KEY.',
    'If the API key is missing, tell the user to either:',
    '1. Visit writerlm.com, open Developer Settings, and request an API key sent to their email.',
    '2. Provide their email so you can call POST /request-api-key on their behalf and they can receive the key by email.',
    'Do not invent or guess an email address. Do not claim publishing succeeded without a valid WriterLM API key.'
  ].join('\n')
}

function buildWriterlmApiUrl(pathname) {
  const baseUrl = getEnv('WRITERLM_API_URL')
  if (!baseUrl) {
    throw new Error(missingWriterlmCredentialsMessage())
  }

  const normalizedBase = baseUrl.replace(/\/$/, '')
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`

  if (normalizedBase.endsWith('/api/v1') && normalizedPath.startsWith('/api/v1/')) {
    return `${normalizedBase}${normalizedPath.slice('/api/v1'.length)}`
  }

  return `${normalizedBase}${normalizedPath}`
}

export async function writerlmRequest(pathname, body, method = 'POST') {
  const apiKey = getEnv('WRITERLM_API_KEY')
  if (!apiKey) {
    throw new Error(missingWriterlmCredentialsMessage())
  }

  const response = await fetch(buildWriterlmApiUrl(pathname), {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`WriterLM request failed (${response.status}): ${text}`)
  }

  return response.json()
}

export async function writerlmGet(pathname) {
  return writerlmRequest(pathname, undefined, 'GET')
}

export async function writerlmPatch(pathname, body) {
  return writerlmRequest(pathname, body, 'PATCH')
}

export function journalMetaPath(journalsDir, date) {
  return path.join(journalsDir, `${date}.meta.json`)
}

export async function loadJournalMeta(journalsDir, date) {
  return readJsonIfExists(journalMetaPath(journalsDir, date), {})
}

export async function saveJournalMeta(journalsDir, date, meta) {
  await writeJson(journalMetaPath(journalsDir, date), meta)
}

export function buildWriterlmPublicSessionUrl(sessionId) {
  const baseUrl = getEnv('WRITERLM_PUBLIC_BASE_URL')
  if (!baseUrl) {
    throw new Error('Missing WRITERLM_PUBLIC_BASE_URL')
  }
  return `${baseUrl.replace(/\/$/, '')}/read/${sessionId}`
}
