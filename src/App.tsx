/*
 * App owns browser storage, file imports, lesson selection, and page-level
 * display preferences. ExerciseView owns interactions within a loaded lesson.
 */
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { errorMessage } from './content'
import type { Exercise } from './content'
import ExerciseView from './ExerciseView'
import WaveformPlayer from './WaveformPlayer'
import {
  clearImportedExercises, importExerciseFile, loadImportedExercises,
} from './imports'
import type { ImportedExercise, ImportKind } from './imports'

export default function App() {
  /*
   * Imported records may contain lesson JSON, audio, or both. selectedImport is
   * derived from the current IndexedDB-backed list rather than stored twice.
   */
  const [selectedKey, setSelectedKey] = useState('')
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [mediaSrc, setMediaSrc] = useState('')
  const [imports, setImports] = useState<ImportedExercise[]>([])
  const [importError, setImportError] = useState('')
  const [importStatus, setImportStatus] = useState('')
  const [importingKind, setImportingKind] = useState<ImportKind | null>(null)
  const [clearingImports, setClearingImports] = useState(false)
  const [fontSize, setFontSize] = useState<number | null>(null)
  const [darkMode, setDarkMode] = useState(false)
  const reduceMotion = useReducedMotion()
  const selectedImport = selectedKey.startsWith('imported:')
    ? imports.find(entry => entry.id === selectedKey.slice('imported:'.length))
    : undefined
  const panelCollapsed = Boolean(selectedImport?.exercise && selectedImport.audio)

  useEffect(() => {
    let active = true
    async function restoreImports() {
      try {
        const stored = await loadImportedExercises()
        if (active) setImports(stored.sort((a, b) => b.id.localeCompare(a.id)))
      } catch (error) {
        if (active) setImportError(`Unable to restore imported exercises: ${errorMessage(error)}`)
      }
    }
    void restoreImports()
    return () => {
      active = false
    }
  }, [])

  // Create a temporary browser URL for the selected stored audio file.
  useEffect(() => {
    if (!selectedImport) return
    const objectUrl = selectedImport.audio ? URL.createObjectURL(selectedImport.audio) : ''
    setExercise(selectedImport.exercise ?? null)
    setMediaSrc(objectUrl)
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [selectedImport])

  // The body class allows one set of CSS variables to theme the whole page.
  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode)
    return () => document.body.classList.remove('dark-mode')
  }, [darkMode])

  function selectExercise(key: string) {
    setSelectedKey(key)
    setExercise(null)
    setMediaSrc('')
    setImportStatus('')
    setImportError('')
  }

  async function handleImport(files: File[], kind: ImportKind) {
    setImportError('')
    setImportStatus('')
    if (files.length !== 1) {
      setImportError(`Choose exactly one ${kind === 'json' ? 'JSON' : 'audio'} file.`)
      return
    }
    setImportingKind(kind)
    try {
      const imported = await importExerciseFile(files[0], kind)
      setImports(current => [
        imported,
        ...current.filter(entry => entry.id !== imported.id),
      ].sort((a, b) => b.id.localeCompare(a.id)))
      selectExercise(`imported:${imported.id}`)
      setImportStatus(`Loaded ${files[0].name}.`)
    } catch (error) {
      setImportError(errorMessage(error))
    } finally {
      setImportingKind(null)
    }
  }

  async function handleClearImports() {
    if (!globalThis.confirm('Clear exercise files saved to browser?')) return
    setImportError('')
    setImportStatus('')
    setClearingImports(true)
    try {
      await clearImportedExercises()
      selectExercise('')
      setImports([])
      setImportStatus('Cleared all exercise files saved to this browser.')
    } catch (error) {
      setImportError(`Unable to clear saved exercises: ${errorMessage(error)}`)
    } finally {
      setClearingImports(false)
    }
  }

  return (
    <main style={fontSize === null ? undefined : { fontSize }}>
      <header className="top-panel">
        <div className="top-panel-summary">
          <h1 className="visually-hidden">Daily Practice</h1>
          <label className="visually-hidden" htmlFor="exercise-picker">Choose an exercise</label>
          <select
            id="exercise-picker"
            value={selectedKey}
            disabled={!imports.length}
            onChange={event => selectExercise(event.target.value)}
          >
            <option value="">{imports.length ? 'Load a Saved Exercise' : 'No exercises saved'}</option>
            {imports.map(entry => (
              <option key={`imported:${entry.id}`} value={`imported:${entry.id}`}>
                {entry.id} ({entry.json && entry.audio
                  ? 'lesson + audio'
                  : entry.json ? 'lesson only' : 'audio only'})
              </option>
            ))}
          </select>
          <div className="display-controls">
            <input
              id="text-size"
              type="range"
              min="4"
              max="40"
              step="1"
              value={fontSize ?? 16}
              onChange={event => setFontSize(Number(event.target.value))}
            />
            <label htmlFor="text-size">Font Size</label>
            <label className="toggle-control">
              <input
                type="checkbox"
                checked={darkMode}
                onChange={event => setDarkMode(event.target.checked)}
              />
              Dark Mode
            </label>
          </div>
        </div>

        <motion.div
          className="top-panel-details"
          initial={false}
          animate={panelCollapsed
            ? { height: 0, opacity: 0 }
            : { height: 'auto', opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: 'easeInOut' }}
          aria-hidden={panelCollapsed}
          inert={panelCollapsed}
        >
          <div className="drop-zone-group">
            <label
              className="drop-zone"
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault()
                if (!importingKind) {
                  void handleImport(Array.from(event.dataTransfer.files), 'json')
                }
              }}
            >
              <strong>
                {importingKind === 'json' ? 'Loading JSON...' : 'Drop exercise JSON here'}
              </strong>
              <span className="file-name">{selectedImport?.json?.name ?? 'No JSON loaded'}</span>
              <input
                className="visually-hidden"
                type="file"
                accept=".json,application/json"
                disabled={importingKind !== null}
                onChange={event => {
                  if (event.target.files) {
                    void handleImport(Array.from(event.target.files), 'json')
                  }
                  event.target.value = ''
                }}
              />
            </label>
            <label
              className="drop-zone"
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault()
                if (!importingKind) {
                  void handleImport(Array.from(event.dataTransfer.files), 'audio')
                }
              }}
            >
              <strong>
                {importingKind === 'audio' ? 'Loading audio...' : 'Drop MP3 audio here'}
              </strong>
              <span className="file-name">{selectedImport?.audio?.name ?? 'No audio loaded'}</span>
              <input
                className="visually-hidden"
                type="file"
                accept=".mp3,.webm,audio/mpeg,audio/webm"
                disabled={importingKind !== null}
                onChange={event => {
                  if (event.target.files) {
                    void handleImport(Array.from(event.target.files), 'audio')
                  }
                  event.target.value = ''
                }}
              />
            </label>
          </div>
          <p>
            Load a saved exercise, or drag and drop files to begin. Matching filenames combine into
            one exercise. A different filename unloads the current pair. Imported files are saved in
            this browser.{' '}
            <button
              type="button"
              className="clear-imports-link"
              title="Clear Saved Exercises"
              disabled={importingKind !== null || clearingImports}
              onClick={() => void handleClearImports()}
            >Clear Saved Exercises</button>
          </p>
          {importStatus && <p role="status">{importStatus}</p>}
          {importError && <p role="alert" className="error">{importError}</p>}
        </motion.div>
      </header>

      {/*
        * The selection key remounts ExerciseView so a newly selected lesson
        * gets fresh visibility controls, answers, and randomized choices.
        * Audio-only imports use the same player without an ExerciseView.
        */}
      {exercise
        && <ExerciseView key={selectedKey} exercise={exercise} mediaSrc={mediaSrc || undefined} />}
      {selectedImport && !exercise && mediaSrc && (
        <section className="section media-section" aria-label={`Audio ${selectedImport.id}`}>
          <WaveformPlayer src={mediaSrc} />
        </section>
      )}
    </main>
  )
}
