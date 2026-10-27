/*
 * App is the top-level screen. It loads the exercise list, lets the user pick
 * an exercise, loads that exercise, manages display settings, and passes the
 * loaded exercise to ExerciseView for the interactive part of the page.
 *
 * React concepts used here:
 *   - useState stores values that affect what is displayed. Calling a setter
 *     such as setIndex(...) tells React to run the component again and update
 *     only the parts of the DOM that changed.
 *   - useEffect runs side effects after rendering, such as fetching data or
 *     editing document.body, which is outside this component's JSX.
 */
import { useEffect, useState } from 'react'
import { contentUrl, errorMessage, fetchJson, parseExercise, parseIndex } from './content'
import type { Exercise, ExerciseSummary } from './content'
import ExerciseView from './ExerciseView'

/*
 * Vite provides the site's base path. This is "/" when the app is hosted at
 * the domain root, but can be something like "/listening-practice/" when
 * hosted in a subfolder.
 */
const base = import.meta.env.BASE_URL

/*
 * A React component is a function that returns JSX. Whenever its state
 * changes, React calls the function again to calculate the updated UI.
 */
export default function App() {
  /*
   * State for the page:
   *   - index/indexError: the exercise list, or the reason it failed to load.
   *   - selectedId: the value currently selected in the dropdown.
   *   - exercise/exerciseError: the selected full exercise, or its error.
   *   - *Attempt counters: changed by Retry buttons to rerun a fetch effect.
   *   - fontSize/darkMode: user display preferences.
   *
   * useState returns [currentValue, setterFunction]. The <...> part tells
   * TypeScript which kinds of values that state may hold.
   *
   * selected is not separate state; it is calculated from index and
   * selectedId on every render. The ?. operator safely returns undefined if
   * index has not loaded yet.
   */
  const [index, setIndex] = useState<ExerciseSummary[] | null>(null)
  const [indexError, setIndexError] = useState('')
  const [indexAttempt, setIndexAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [exerciseError, setExerciseError] = useState('')
  const [exerciseAttempt, setExerciseAttempt] = useState(0)
  const [fontSize, setFontSize] = useState<number | null>(null)
  const [darkMode, setDarkMode] = useState(false)
  const selected = index?.find(entry => entry.id === selectedId)

  /*
   * Load content/index.json when App first appears, and again when Retry list
   * increments indexAttempt. The dependency array [indexAttempt] tells React
   * when to rerun this effect.
   *
   * AbortController cancels an unfinished request during cleanup. The returned
   * function is the cleanup function; React calls it before rerunning the
   * effect or when the component is removed. The aborted checks prevent an
   * old request from updating state after it is no longer relevant.
   */
  useEffect(() => {
    const controller = new AbortController()
    async function loadIndex() {
      try {
        const data = await fetchJson(`${base}content/index.json`, controller.signal)
        if (!controller.signal.aborted) setIndex(parseIndex(data))
      } catch (error) {
        if (!controller.signal.aborted) setIndexError(errorMessage(error))
      }
    }
    void loadIndex()
    return () => controller.abort()
  }, [indexAttempt])

  /*
   * Load the full exercise JSON whenever the selected exercise changes, or when
   * Retry exercise increments exerciseAttempt. If nothing is selected, there is
   * nothing to load.
   *
   * The selected value is copied into entry so the async function keeps using
   * the exercise that started this request. The data is validated by
   * parseExercise before it is stored in state.
   */
  useEffect(() => {
    if (!selected) return
    const entry = selected
    const controller = new AbortController()
    async function loadExercise() {
      try {
        const data = await fetchJson(contentUrl(entry.exerciseUrl, base), controller.signal)
        const parsed = parseExercise(data, entry.id)
        if (!controller.signal.aborted) setExercise(parsed)
      } catch (error) {
        if (!controller.signal.aborted) setExerciseError(errorMessage(error))
      }
    }
    void loadExercise()
    return () => controller.abort()
  }, [selected, exerciseAttempt])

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
  function selectExercise(id: string) {
    setSelectedId(id)
    setExercise(null)
    setExerciseError('')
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
      <header className="top-line">
        <label className="visually-hidden" htmlFor="exercise-picker">Choose an exercise</label>
        <select
          id="exercise-picker"
          className={exerciseError ? 'load-failure' : exercise ? 'load-success' : ''}
          value={selectedId}
          disabled={index === null || index.length === 0}
          onChange={event => selectExercise(event.target.value)}
        >
          <option value="">Choose an exercise</option>
          {index?.map(entry => (
            <option key={entry.id} value={entry.id}>{entry.date}</option>
          ))}
        </select>
        <div className="display-controls">
          <label className="visually-hidden" htmlFor="text-size">Text size</label>
          <input
            id="text-size"
            type="range"
            min="4"
            max="40"
            step="1"
            value={fontSize ?? 16}
            onChange={event => setFontSize(Number(event.target.value))}
          />
          <button
            type="button"
            title="Toggle dark mode"
            aria-label="Dark mode"
            aria-pressed={darkMode}
            onClick={() => setDarkMode(value => !value)}
          >&#9680;</button>
        </div>
      </header>

      {/*
        * Conditional rendering. In JSX, "condition && <element />" displays the
        * element only when the condition is truthy. These blocks show loading,
        * empty, error, tag, and retry states as data loads.
        *
        * Retry buttons clear the error and increment an attempt counter. That
        * change causes the matching useEffect above to fetch again.
        *
        * When an exercise is loaded, ExerciseView renders it. key={exercise.id}
        * tells React to create a fresh ExerciseView for each exercise, which
        * resets toggles and selected answers from the previous exercise.
        */}
      {index === null && !indexError && <p role="status">Loading exercises...</p>}
      {indexError && (
        <div role="alert" className="error">
          <p>Unable to load the exercise list: {indexError}</p>
          <button type="button" onClick={() => {
            setIndexError('')
            setIndexAttempt(value => value + 1)
          }}>Retry list</button>
        </div>
      )}
      {index?.length === 0 && <p>No exercises are available yet.</p>}
      {!!index?.length && !selected && <p className="hint">Choose an exercise to begin.</p>}
      {selected && <p className="tags">{selected.tags.join(', ')}</p>}
      {selected && !exercise && !exerciseError && <p role="status">Loading exercise...</p>}
      {exerciseError && (
        <div role="alert" className="error">
          <p>Unable to load this exercise: {exerciseError}</p>
          <button type="button" onClick={() => {
            setExerciseError('')
            setExerciseAttempt(value => value + 1)
          }}>Retry exercise</button>
        </div>
      )}
      {exercise && <ExerciseView key={exercise.id} exercise={exercise} base={base} />}
    </main>
  )
}
