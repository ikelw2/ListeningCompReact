/*
 * ExerciseView displays one already-loaded exercise: audio, questions, answer
 * reveal, transcript, translation, and source links. App owns the loading
 * logic; this component owns interactions inside the exercise.
 *
 * "import type" imports TypeScript types only. They help catch mistakes while
 * editing/building and are removed from the browser JavaScript.
 */
import { useState } from 'react'
import { errorMessage, questionsForCopy } from './content'
import type { Exercise } from './content'
import WaveformPlayer from './WaveformPlayer'

/*
 * SourceText turns any http:// or https:// URLs in a source string into links.
 * Other text is displayed normally. target="_blank" opens the link in a new
 * tab, and rel="noopener noreferrer" prevents the new page from controlling
 * this page through window.opener.
 */
function SourceText({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, index) =>
    /^https?:\/\//.test(part)
      ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
      : <span key={index}>{part}</span>)
}

/*
 * The main exercise component receives the exercise data and site base path
 * from App as props.
 *
 * Each useState value stores part of the UI state:
 *   - show* booleans decide whether each section is visible.
 *   - answers stores the selected choice for each question; null means none.
 *   - copy* values store feedback for clipboard actions, and copying disables
 *     the button while copying is in progress.
 *
 * The function passed to useState for answers runs only on the first render,
 * creating one null value per question.
 */
export default function ExerciseView({
  exercise,
  mediaSrc,
}: {
  exercise: Exercise
  mediaSrc?: string
}) {
  const [showMedia, setShowMedia] = useState(true)
  const [showQuestions, setShowQuestions] = useState(true)
  const [showTranscript, setShowTranscript] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const [showAnswers, setShowAnswers] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    exercise.questions.map(() => null))
  const [copyError, setCopyError] = useState('')
  const [copying, setCopying] = useState(false)
  const answersButtonLabel = showAnswers ? 'Hide Answers' : 'Show Answers'

  /*
   * Copy the formatted questions to the clipboard. Clear previous messages,
   * mark copying as active, then show either a success or error message.
   * finally always runs, so the button is re-enabled whether copying succeeds
   * or fails. The clipboard API is only available in supported, secure pages.
   */
  async function copyQuestions() {
    setCopyError('')
    setCopying(true)
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access requires HTTPS or localhost and a supported browser.')
      }
      await navigator.clipboard.writeText(questionsForCopy(exercise))
    } catch (error) {
      setCopyError(`Could not copy questions: ${errorMessage(error)}`)
    } finally {
      setCopying(false)
    }
  }

  /*
   * Render the exercise. Buttons update state, and React updates the page to
   * match. The hidden attribute shows or hides sections without removing their
   * contents from React. aria-* attributes describe the controls to screen
   * readers, for example whether a toggle is currently expanded or pressed.
   *
   * Toggle setters use the previous state value to flip a boolean.
   */
  return (
    <article aria-label={`Exercise ${exercise.id}`}>
      {/*
        * Section controls use checkboxes whose checked state matches visibility.
        */}
      <div className="section admin-section">
        {mediaSrc && (
          <label className="toggle-control media-toggle">
            <input
              type="checkbox"
              checked={showMedia}
              aria-controls="exercise-media"
              onChange={event => setShowMedia(event.target.checked)}
            />
            Audio
          </label>
        )}
        <label className="toggle-control transcript-toggle">
          <input
            type="checkbox"
            checked={showTranscript}
            aria-controls="exercise-transcript"
            onChange={event => setShowTranscript(event.target.checked)}
          />
          Transcript
        </label>
        <label className="toggle-control questions-toggle">
          <input
            type="checkbox"
            checked={showQuestions}
            aria-controls="exercise-questions"
            onChange={event => setShowQuestions(event.target.checked)}
          />
          Questions
        </label>
        <label className="toggle-control source-toggle">
          <input
            type="checkbox"
            checked={showSource}
            aria-controls="exercise-source"
            onChange={event => setShowSource(event.target.checked)}
          />
          Source
        </label>
      </div>

      {/* Audio section. WaveformPlayer owns loading, playback, seeking, and errors. */}
      {mediaSrc && (
        <section
          id="exercise-media" className="section media-section"
          aria-label="Audio player" hidden={!showMedia}
        >
          <WaveformPlayer src={mediaSrc} />
        </section>
      )}

      {/* Transcript and translation appear above the questions when requested. */}
      <section
        id="exercise-transcript" className="section transcript-section"
        aria-label="Transcript and translation" hidden={!showTranscript}
      >
        {exercise.paragraphs.map((paragraph, index) => (
          <div className="transcript-row" key={index}>
            <div className="transcript-column" lang="ru">{paragraph.transcript}</div>
            <div className="translation-column" lang="en">{paragraph.translation}</div>
          </div>
        ))}
      </section>

      {/*
        * Question section. map() works like a loop that returns JSX, creating a
        * fieldset for each question and a radio button for each choice.
        *
        * Radio buttons are controlled by the answers array. When one changes,
        * setAnswers creates a new array with only that question's answer
        * updated. React state should be replaced with new arrays/objects rather
        * than changed in place so React can detect the update.
        *
        * After Show answers is pressed, inputs are disabled and the correct
        * labels receive a CSS class plus hidden text for screen readers.
        */}
      <section
        id="exercise-questions" className="section questions-section"
        aria-label="Practice questions" hidden={!showQuestions}
      >
        {exercise.questions.map((question, questionIndex) => (
          <fieldset key={questionIndex}>
            <legend>{questionIndex + 1}. {question.prompt}</legend>
            {question.choices.map((choice, choiceIndex) => {
              const id = `answer-${questionIndex}-${choiceIndex}`
              const correct = showAnswers && question.correctChoice === choiceIndex
              return (
                <div className="form-control" key={choiceIndex}>
                  <input
                    type="radio" id={id} name={`question-${questionIndex}`}
                    checked={answers[questionIndex] === choiceIndex}
                    disabled={showAnswers}
                    onChange={() => setAnswers(current => current.map((answer, index) =>
                      index === questionIndex ? choiceIndex : answer))}
                  />
                  <label htmlFor={id} className={correct ? 'correct-answer' : undefined}>
                    {choice}
                    {correct && <span className="visually-hidden"> (correct answer)</span>}
                  </label>
                </div>
              )
            })}
          </fieldset>
        ))}
        <div className="question-actions">
          <button
            type="button" className="answers-button"
            title={answersButtonLabel}
            aria-pressed={showAnswers} onClick={() => setShowAnswers(value => !value)}
          >{answersButtonLabel}</button>
          <button
            type="button" className="copy-button"
            title="Copy Questions"
            disabled={copying} onClick={() => void copyQuestions()}
          >Copy Questions</button>
        </div>
        {copyError && <p role="alert" className="error">{copyError}</p>}
      </section>

      {/*
        * Source section. The ternary operator (condition ? a : b) displays the
        * sources when any exist, otherwise a fallback message.
        */}
      <section
        id="exercise-source" className="section source-section"
        aria-label="Source links" hidden={!showSource}
      >
        {exercise.sources.length
          ? exercise.sources.map((source, index) => <p key={index}><SourceText text={source} /></p>)
          : <p>No source was provided.</p>}
      </section>
    </article>
  )
}
