import path from 'node:path'
import { loadPersonalityBundle, loadSnapshotIndex, resolveDataPaths, saveSnapshotIndex, sha256, todayIsoDate } from './lib.mjs'

async function main() {
  const { dataDir, snapshotsDir } = resolveDataPaths()
  const personalityBundle = await loadPersonalityBundle(dataDir)
  const snapshotIndex = await loadSnapshotIndex(snapshotsDir)
  const changes = []
  const nextIndex = { files: { ...snapshotIndex.files }, updatedAt: new Date().toISOString() }

  for (const [fileName, content] of Object.entries(personalityBundle)) {
    const hash = sha256(content)
    const previous = snapshotIndex.files?.[fileName]
    if (!previous) {
      changes.push(`${fileName} added`)
    } else if (previous.hash !== hash) {
      changes.push(`${fileName} changed`)
    }
    nextIndex.files[fileName] = {
      hash,
      updatedAt: new Date().toISOString(),
      latestSnapshotDate: todayIsoDate(),
      path: path.join(dataDir, fileName)
    }
  }

  await saveSnapshotIndex(snapshotsDir, nextIndex)
  process.stdout.write(JSON.stringify({ changes, snapshot: nextIndex }, null, 2) + '\n')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
