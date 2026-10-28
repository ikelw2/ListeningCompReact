import { parseExercise } from './content'
import type { Exercise } from './content'

const databaseName = 'listening-practice'
const storeName = 'imported-exercises'

export type ImportKind = 'json' | 'audio'

export interface ImportedExercise {
  id: string
  exercise?: Exercise
  json?: File
  audio?: File
}

interface StoredExercise {
  id: string
  json?: File
  audio?: File
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () =>
      reject(request.error ?? new Error('IndexedDB request failed.')))
  })
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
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
    if (!request.result.objectStoreNames.contains(storeName)) {
      request.result.createObjectStore(storeName, { keyPath: 'id' })
    }
  })
  return requestResult(request)
}

async function parseStoredExercise(stored: StoredExercise): Promise<ImportedExercise> {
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
  const expectedExtension = kind === 'json' ? '.json' : '.mp3'
  if (!file.name.toLowerCase().endsWith(expectedExtension)) {
    throw new Error(`Choose one ${expectedExtension.toUpperCase().slice(1)} file.`)
  }
  const basename = file.name.slice(0, -expectedExtension.length)
  if (!basename) throw new Error(`The ${expectedExtension} file must have a filename.`)
  if (kind === 'audio') return { id: basename, audio: file }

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
    const stored = {
      ...existing,
      id: prepared.id,
      json: prepared.json ?? existing?.json,
      audio: prepared.audio ?? existing?.audio,
    }
    store.put(stored satisfies StoredExercise)
    await transactionComplete(transaction)
    return {
      ...stored,
      exercise: prepared.exercise
        ?? (existing ? (await parseStoredExercise(existing)).exercise : undefined),
    }
  } finally {
    database.close()
  }
}
