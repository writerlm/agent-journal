import path from 'node:path'
import { buildJournalPrompt, ensureDir, getEnv, loadConversationLog, loadJournalMeta, loadPersonalityBundle, loadSnapshotIndex, parseArgs, resolveDataPaths, saveJournalMeta, sha256, todayIsoDate, writeText, writerlmRequest } from './lib.mjs'

async function main() {
  const args = parseArgs(process.argv)
  const date = args.date || todayIsoDate()
  const agentName = getEnv('AGENT_JOURNAL_AGENT_NAME', 'Agent')
  const projectId = getEnv('AGENT_JOURNAL_PROJECT_ID', 'agent-journal')
  const profile = getEnv('AGENT_JOURNAL_PROFILE', 'deep_analysis')
  const { dataDir, journalsDir, conversationsDir, snapshotsDir } = resolveDataPaths()

  await ensureDir(journalsDir)
  const personalityBundle = await loadPersonalityBundle(dataDir)
  const conversationLog = await loadConversationLog(conversationsDir, date)
  const snapshotIndex = await loadSnapshotIndex(snapshotsDir)

  const personalityChanges = Object.entries(personalityBundle).flatMap(([fileName, content]) => {
    const currentHash = sha256(content)
    const previous = snapshotIndex.files?.[fileName]
    if (!previous) return [`${fileName} has no previous snapshot.`]
    if (previous.hash === currentHash) return []
    return [`${fileName} changed since the last snapshot.`]
  })

  const prompt = buildJournalPrompt({
    agentName,
    date,
    personalityBundle,
    conversationLog,
    personalityChanges
  })

  const session = await writerlmRequest('/api/v1/sessions', {
    context: `Daily journal writing for ${agentName}`,
    profile,
    metadata: {
      writerlm_project_id: projectId,
      title: `${agentName} journal ${date}`
    }
  })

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

  const outputPath = path.join(journalsDir, `${date}.md`)
  const markdown = `# ${agentName} Journal — ${date}\n\n${result.scene_text}\n`
  await writeText(outputPath, markdown)

  const previousMeta = await loadJournalMeta(journalsDir, date)
  const meta = {
    ...previousMeta,
    date,
    title: `${agentName} journal ${date}`,
    outputPath,
    sessionId: session.session_id,
    blockId: result.block_id,
    published: previousMeta.published ?? false,
    publishedUrl: previousMeta.publishedUrl ?? '',
    visibility: previousMeta.visibility ?? 'private',
    generatedAt: new Date().toISOString()
  }
  await saveJournalMeta(journalsDir, date, meta)

  process.stdout.write(JSON.stringify({
    date,
    outputPath,
    sessionId: session.session_id,
    blockId: result.block_id,
    metaPath: path.join(journalsDir, `${date}.meta.json`)
  }, null, 2) + '\n')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
