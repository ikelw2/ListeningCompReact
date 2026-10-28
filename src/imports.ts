/*
 * This module validates imported lesson/audio files and persists them in IndexedDB.
 * A shared filename basename is the storage key that pairs lesson and audio
 * files; it is independent of the exercise ID inside the JSON.
 */
import { parseExercise } from './content'
import type { Exercise } from './content'

const databaseName = 'listening-practice'
const storeName = 'imported-exercises'

export type ImportKind = 'json' | 'audio'

export interface ImportedExercise {
  id: string
  // Parsed lesson data is kept in memory so rendering does not reparse the file.
  exercise?: Exercise
  json?: File
  audio?: File
}

// IndexedDB stores the original files; parsed Exercise objects are reconstructed on load.
interface StoredExercise {
  id: string
  json?: File
  audio?: File
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  // Convert IndexedDB's event-based request API into a Promise for async/await.
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () =>
      reject(request.error ?? new Error('IndexedDB request failed.')))
  })
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  // A successful request is not enough; writes are durable only after completion.
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve())
    transaction.addEventListener('abort', () =>
      reject(transaction.error ?? new Error('IndexedDB transaction was aborted.')))
    transaction.addEventListener('error', () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed.')))
  })
}

async function openDatabase(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) throw new Error('This browser does not support IndexedDB.')
  const request = indexedDB.open(databaseName, 1)
  request.addEventListener('upgradeneeded', () => {
    // This callback creates the schema only for a new database or future upgrade.
    if (!request.result.objectStoreNames.contains(storeName)) {
      request.result.createObjectStore(storeName, { keyPath: 'id' })
    }
  })
  return requestResult(request)
}

async function parseStoredExercise(stored: StoredExercise): Promise<ImportedExercise> {
  // Audio-only records require no parsing and remain valid partial imports.
  if (!stored.json) return stored
  let data: unknown
  try {
    data = JSON.parse(await stored.json.text())
  } catch (error) {
    throw new Error(`Stored ${stored.id}.json is not valid JSON.`, { cause: error })
  }
  return { ...stored, exercise: parseExercise(data) }
}

export async function loadImportedExercises(): Promise<ImportedExercise[]> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readonly')
    const records = await requestResult(
      transaction.objectStore(storeName).getAll() as IDBRequest<StoredExercise[]>,
    )
    await transactionComplete(transaction)
    // Revalidate stored JSON so corrupt or obsolete records fail explicitly.
    return Promise.all(records.map(parseStoredExercise))
  } finally {
    database.close()
  }
}

export async function clearImportedExercises(): Promise<void> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).clear()
    await transactionComplete(transaction)
  } finally {
    database.close()
  }
}

export async function prepareExerciseImport(
  file: File,
  kind: ImportKind,
): Promise<ImportedExercise> {
  // Use the selected drop zone, not the browser-provided MIME type, as the intent.
  const lowerName = file.name.toLowerCase()
  const expectedExtensions = kind === 'json' ? ['.json'] : ['.mp3', '.webm']
  const extension = expectedExtensions.find(candidate => lowerName.endsWith(candidate))
  if (!extension) {
    throw new Error(kind === 'json'
      ? 'Choose one JSON file.'
      : 'Choose one MP3 or WebM file.')
  }
  // Files such as lesson.json and lesson.webm merge under the "lesson" key.
  const basename = file.name.slice(0, -extension.length)
  if (!basename) throw new Error(`The ${extension} file must have a filename.`)
  if (kind === 'audio') return { id: basename, audio: file }

  // Validate JSON before opening a write transaction so invalid files are never saved.
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch (error) {
    throw new Error(`${file.name} is not valid JSON.`, { cause: error })
  }
  return {
    id: basename,
    exercise: parseExercise(data),
    json: file,
  }
}

export async function importExerciseFile(
  file: File,
  kind: ImportKind,
): Promise<ImportedExercise> {
  const prepared = await prepareExerciseImport(file, kind)
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readwrite')
    const store = transaction.objectStore(storeName)
    const existing = await requestResult(
      store.get(prepared.id) as IDBRequest<StoredExercise | undefined>,
    )
    // Replace only the imported half and retain its matching JSON or audio partner.
    const stored = {
      ...existing,
      id: prepared.id,
      json: prepared.json ?? existing?.json,
      audio: prepared.audio ?? existing?.audio,
    }
    store.put(stored satisfies StoredExercise)
    await transactionComplete(transaction)
    // Return a render-ready record while keeping only files in persistent storage.
    return {
      ...stored,
      exercise: prepared.exercise
        ?? (existing ? (await parseStoredExercise(existing)).exercise : undefined),
    }
  } finally {
    database.close()
  }
}
