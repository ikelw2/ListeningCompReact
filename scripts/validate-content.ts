import { readFile, readdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseExercise, parseIndex } from '../src/content.ts'

const root = fileURLToPath(new URL('../public/content/', import.meta.url))
const index = parseIndex(JSON.parse(await readFile(path.join(root, 'index.json'), 'utf8')))
const indexedExerciseUrls = new Set(index.map(entry => entry.exerciseUrl))
for (const name of await readdir(path.join(root, 'exercises'))) {
  if (name.endsWith('.json') && !indexedExerciseUrls.has(`exercises/${name}`)) {
    throw new Error(`Unindexed exercise: ${name}`)
  }
}
for (const entry of index) {
  const exercise = parseExercise(
    JSON.parse(await readFile(path.join(root, ...entry.exerciseUrl.split('/')), 'utf8')), entry.id)
  const audio = await stat(path.join(root, ...exercise.mediaUrl.split('/')))
  if (!audio.isFile() || audio.size === 0) throw new Error(`Missing/empty audio for ${entry.id}.`)
}
console.log(`Validated ${index.length} indexed exercises, answer keys, paragraphs, and audio files.`)
