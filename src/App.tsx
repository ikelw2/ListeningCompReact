/*
 * App is the top-level screen. It restores browser-saved exercises, lets the
 * user import and pick exercises, manages display settings, and passes a loaded
 * lesson to ExerciseView for the interactive part of the page.
 *
 * React concepts used here:
 *   - useState stores values that affect what is displayed. Calling a setter
 *     such as setIndex(...) tells React to run the component again and update
 *     only the parts of the DOM that changed.
 *   - useEffect runs side effects after rendering, such as fetching data or
 *     editing document.body, which is outside this component's JSX.
 */
import { useEffect, useState } from 'react'
import { errorMessage } from './content'
import type { Exercise } from './content'
import ExerciseView from './ExerciseView'
import WaveformPlayer from './WaveformPlayer'
import {
  clearImportedExercises, importExerciseFile, loadImportedExercises,
} from './imports'
import type { ImportedExercise, ImportKind } from './imports'

/*
 * A React component is a function that returns JSX. Whenever its state
 * changes, React calls the function again to calculate the updated UI.
 */
export default function App() {
  /*
   * State for the page:
   *   - imports: exercises restored from or saved to IndexedDB.
   *   - selectedKey: the value currently selected in the dropdown.
   *   - exercise/mediaSrc: the active lesson and optional browser audio URL.
   *   - fontSize/darkMode: user display preferences.
   *
   * useState returns [currentValue, setterFunction]. The <...> part tells
   * TypeScript which kinds of values that state may hold.
   *
   * selectedImport is not separate state; it is calculated from imports and
   * selectedKey on every render.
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
  const selectedImport = selectedKey.startsWith('imported:')
    ? imports.find(entry => entry.id === selectedKey.slice('imported:'.length))
    : undefined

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

  /*
   * Load the selected browser-saved exercise and create a temporary URL for its
   * audio file. Cleanup revokes that URL when another exercise is selected.
   */
  useEffect(() => {
    if (!selectedImport) return
    const objectUrl = selectedImport.audio ? URL.createObjectURL(selectedImport.audio) : ''
    setExercise(selectedImport.exercise ?? null)
    setMediaSrc(objectUrl)
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [selectedImport])

  /*
   * Dark mode styles are applied with a class on <body>, which lives outside
   * this component, so updating it is a side effect. The cleanup removes the
   * class if App is ever removed from the page.
   */
  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode)
    return () => document.body.classList.remove('dark-mode')
  }, [darkMode])

  /*
   * Event handler for the dropdown. Store the new choice and clear the old
   * exercise/error immediately so stale content is not displayed while the
   * effect above loads the newly selected exercise.
   */
  function selectExercise(key: string) {
    setSelectedKey(key)
    setExercise(null)
    setMediaSrc('')
  }

  async function handleImport(files: File[], kind: ImportKind) {
    setImportError('')
    setImportStatus('')
    if (files.length !== 1) {
      setImportError(`Choose exactly one ${kind === 'json' ? 'JSON' : 'MP3'} file.`)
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

  /*
   * The returned JSX describes the page. It looks like HTML, with a few
   * differences:
   *   - className is used instead of class, and htmlFor instead of for.
   *   - {...} inserts JavaScript values or expressions.
   *   - style takes a JavaScript object rather than a CSS string.
   *   - onChange/onClick receive functions rather than strings of code.
   *
   * The select and range input are "controlled" inputs: their displayed values
   * come from React state, and their onChange handlers update that state.
   */
  return (
    <main style={fontSize === null ? undefined : { fontSize }}>
      <h1 className="visually-hidden">Daily Practice</h1>
      <div className="top-panel">
        <header className="top-line">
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
            className="text-size-control"
            type="range"
            min="4"
            max="40"
            step="1"
            value={fontSize ?? 16}
            onChange={event => setFontSize(Number(event.target.value))}
          />
          <label className="font-size-label" htmlFor="text-size">Font Size</label>
          <label className="toggle-control dark-mode-toggle">
            <input
              type="checkbox"
              checked={darkMode}
              onChange={event => setDarkMode(event.target.checked)}
            />
            Dark Mode
          </label>
        </div>
        </header>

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
          <strong>{importingKind === 'json' ? 'Loading JSON...' : 'Drop exercise JSON here'}</strong>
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
          <strong>{importingKind === 'audio' ? 'Loading MP3...' : 'Drop MP3 audio here'}</strong>
          <span className="file-name">{selectedImport?.audio?.name ?? 'No MP3 loaded'}</span>
          <input
            className="visually-hidden"
            type="file"
            accept=".mp3,audio/mpeg"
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
        <p className="hint">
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
        {importStatus && <p role="status" className="success">{importStatus}</p>}
        {importError && <p role="alert" className="error">{importError}</p>}
      </div>

      {/*
        * Conditional rendering. In JSX, "condition && <element />" displays the
        * element only when the condition is truthy. These blocks show loading,
        * empty, error, and retry states as data loads.
        *
        * Retry buttons clear the error and increment an attempt counter. That
        * change causes the matching useEffect above to fetch again.
        *
        * When an exercise is loaded, ExerciseView renders it. key={exercise.id}
        * tells React to create a fresh ExerciseView for each exercise, which
        * resets toggles and selected answers from the previous exercise.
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
