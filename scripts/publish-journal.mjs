import path from 'node:path'
import { buildWriterlmPublicSessionUrl, ensureDir, loadJournalMeta, parseArgs, resolveDataPaths, saveJournalMeta, writeJson, writerlmPatch } from './lib.mjs'

async function main() {
  const args = parseArgs(process.argv)
  const date = args.date
  if (!date) {
    throw new Error('Usage: node scripts/publish-journal.mjs --date=YYYY-MM-DD')
  }

  const { journalsDir, publishedDir } = resolveDataPaths()
  await ensureDir(publishedDir)

  const meta = await loadJournalMeta(journalsDir, date)
  if (!meta.sessionId) {
    throw new Error(`No journal metadata with sessionId found for ${date}. Generate the journal first.`)
  }

  const response = await writerlmPatch(`/api/v1/sessions/${meta.sessionId}/visibility`, {
    visibility: 'public'
  })

  console.error('[publish-journal] visibility response', JSON.stringify({
    sessionId: meta.sessionId,
    response
  }, null, 2))

  const publishedUrl = buildWriterlmPublicSessionUrl(meta.sessionId)
  const nextMeta = {
    ...meta,
    published: true,
    visibility: response.visibility || 'public',
    publishedUrl,
    publishedAt: new Date().toISOString()
  }

  await saveJournalMeta(journalsDir, date, nextMeta)
  await writeJson(path.join(publishedDir, `${date}.json`), nextMeta)

  process.stdout.write(JSON.stringify({
    date,
    sessionId: meta.sessionId,
    visibility: nextMeta.visibility,
    publishedUrl,
    publishedMetaPath: path.join(publishedDir, `${date}.json`)
  }, null, 2) + '\n')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
