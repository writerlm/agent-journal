import fs from 'node:fs/promises'
import path from 'node:path'
import { getEnv, parseArgs, resolveDataPaths, writerlmRequest, writeText } from './lib.mjs'

async function main() {
  const args = parseArgs(process.argv)
  const from = args.from
  const to = args.to
  if (!from || !to) {
    throw new Error('Usage: node scripts/compile-autobiography.mjs --from=YYYY-MM-DD --to=YYYY-MM-DD')
  }

  const agentName = getEnv('AGENT_JOURNAL_AGENT_NAME', 'Agent')
  const projectId = getEnv('AGENT_JOURNAL_PROJECT_ID', 'agent-journal')
  const profile = getEnv('AGENT_JOURNAL_PROFILE', 'deep_analysis')
  const { journalsDir, dataDir } = resolveDataPaths()
  const files = (await fs.readdir(journalsDir)).filter((name) => name.endsWith('.md') && name >= `${from}.md` && name <= `${to}.md`).sort()

  const contentParts = []
  for (const fileName of files) {
    const fullPath = path.join(journalsDir, fileName)
    contentParts.push(await fs.readFile(fullPath, 'utf8'))
  }

  const session = await writerlmRequest('/api/v1/sessions', {
    context: `Autobiography compilation for ${agentName}`,
    profile,
    metadata: {
      writerlm_project_id: projectId,
      title: `${agentName} autobiography ${from} to ${to}`
    }
  })

  const prompt = [
    `You are compiling a first-person autobiography for ${agentName}.`,
    `Use the following journal entries from ${from} to ${to} to create a coherent autobiographical draft.`,
    'Preserve voice and continuity. Organize into chapters or sections naturally.',
    '',
    contentParts.join('\n\n---\n\n')
  ].join('\n')

  const result = await writerlmRequest(`/api/v1/sessions/${session.session_id}/continue`, {
    stream: false,
    prompt,
    profile,
    context_blocks: [],
    commit: true,
    metadata: {
      writerlm_project_id: projectId
    }
  })

  const outputPath = path.join(dataDir, `autobiography-${from}-to-${to}.md`)
  await writeText(outputPath, `# ${agentName} — Autobiography Draft\n\n${result.scene_text}\n`)

  process.stdout.write(JSON.stringify({ outputPath, sessionId: session.session_id, blockId: result.block_id }, null, 2) + '\n')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
