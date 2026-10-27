import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseExercise, parseIndex } from '../src/content.ts'
import type { ExerciseSummary } from '../src/content.ts'

const legacy = fileURLToPath(new URL('../../sessions/', import.meta.url))
const output = fileURLToPath(new URL('../public/content/', import.meta.url))
const indexes = ['sessions_shared.json', 'sessions_notshared.json']
const entries = new Map<string, ExerciseSummary>()
const files = await readdir(legacy)

for (const name of indexes) {
  const data = JSON.parse(await readFile(path.join(legacy, name), 'utf8'))
  for (const entry of data.sessions) {
    if (entry.date === '20221201' && entry.tags.includes('TODO:')) {
      console.log('Omitting legacy TODO placeholder 20221201 (not an exercise).')
      continue
    }
    if (entries.has(entry.date)) throw new Error(`Duplicate legacy ID: ${entry.date}`)
    entries.set(entry.date, {
      id: entry.date,
      date: `${entry.date.slice(0, 4)}-${entry.date.slice(4, 6)}-${entry.date.slice(6, 8)}`,
      tags: entry.tags.split(',').map((tag: string) => tag.trim()),
      exerciseUrl: `exercises/${entry.date}.json`,
    })
  }
}

const index = parseIndex({ exercises: [...entries.values()] })
const datedFiles = files.filter(name => /^\d{8}\.json$/.test(name))
for (const name of datedFiles) {
  if (!entries.has(name.slice(0, 8))) throw new Error(`Unindexed legacy exercise: ${name}`)
}

// Validate every source before writing any migrated content.
const exercises = await Promise.all(index.map(async entry => {
  const input = JSON.parse(await readFile(path.join(legacy, `${entry.id}.json`), 'utf8'))
  if (input.transcript.length !== input.translation.length) {
    throw new Error(`Unequal paragraph counts in ${entry.id}.`)
  }
  if (!files.includes(`${entry.id}.mp3`)) throw new Error(`Missing audio for ${entry.id}.`)
  return parseExercise({
    id: entry.id,
    mediaUrl: `audio/${entry.id}.mp3`,
    sources: typeof input.sourcelink === 'string' ? [input.sourcelink] : input.sourcelink,
    questions: input.questions.map((row: string[]) => {
      const answer = row.at(-1)
      if (!answer || !/^[A-Z]$/.test(answer)) {
        throw new Error(`Invalid answer letter in ${entry.id}.`)
      }
      return {
        prompt: row[0],
        choices: row.slice(1, -1),
        correctChoice: answer.charCodeAt(0) - 65,
      }
    }),
    paragraphs: input.transcript.map((transcript: string, i: number) => ({
      transcript,
      translation: input.translation[i],
    })),
  }, entry.id)
}))

await mkdir(path.join(output, 'exercises'), { recursive: true })
await mkdir(path.join(output, 'audio'), { recursive: true })
for (const exercise of exercises) {
  await writeFile(path.join(output, 'exercises', `${exercise.id}.json`),
    `${JSON.stringify(exercise, null, 2)}\n`)
  await copyFile(path.join(legacy, `${exercise.id}.mp3`),
    path.join(output, 'audio', `${exercise.id}.mp3`))
}
await writeFile(path.join(output, 'index.json'), `${JSON.stringify({ exercises: index }, null, 2)}\n`)
console.log(`Imported ${exercises.length} exercises and audio files. Originals unchanged.`)
