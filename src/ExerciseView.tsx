/*
 * ExerciseView displays one already-loaded exercise: audio, questions, answer
 * reveal, transcript, translation, and source links. App owns the loading
 * logic; this component owns interactions inside the exercise.
 *
 * "import type" imports TypeScript types only. They help catch mistakes while
 * editing/building and are removed from the browser JavaScript.
 */
import { useState } from 'react'
import type { ReactNode } from 'react'
import { contentUrl, errorMessage, questionsForCopy } from './content'
import type { Exercise } from './content'

/*
 * RichText safely displays text that may contain the old <b> and <u> tags.
 *
 * It splits the string into normal text and formatting tags. Tags only switch
 * bold/underline on or off; normal text becomes <span> elements with inline
 * styles. Because text is inserted with {part}, React escapes it, so text such
 * as "<img ...>" appears as text rather than becoming real HTML.
 *
 * A component's input values are called props. { text }: { text: string }
 * means this component receives one prop named text, and it must be a string.
 * key helps React track repeated elements in a list. <>...</> is a Fragment:
 * it groups elements without adding an extra wrapper element to the DOM.
 */
export function RichText({ text }: { text: string }) {
  let bold = false
  let underline = false
  const nodes: ReactNode[] = []
  text.split(/(<\/?[bu]>)/gi).forEach((part, index) => {
    switch (part.toLowerCase()) {
      case '<b>': bold = true; break
      case '</b>': bold = false; break
      case '<u>': underline = true; break
      case '</u>': underline = false; break
      default:
        nodes.push(
          <span key={index} style={{
            fontWeight: bold ? 'bold' : undefined,
            textDecoration: underline ? 'underline' : undefined,
          }}>{part}</span>,
        )
    }
  })
  return <>{nodes}</>
}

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
 *   - mediaError and copy* values store feedback for audio and clipboard
 *     actions, and copying disables the button while copying is in progress.
 *
 * The function passed to useState for answers runs only on the first render,
 * creating one null value per question.
 */
export default function ExerciseView({ exercise, base }: { exercise: Exercise; base: string }) {
  const [showMedia, setShowMedia] = useState(false)
  const [showQuestions, setShowQuestions] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const [showAnswers, setShowAnswers] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    exercise.questions.map(() => null))
  const [mediaError, setMediaError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const [copyError, setCopyError] = useState('')
  const [copying, setCopying] = useState(false)

  /*
   * Copy the formatted questions to the clipboard. Clear previous messages,
   * mark copying as active, then show either a success or error message.
   * finally always runs, so the button is re-enabled whether copying succeeds
   * or fails. The clipboard API is only available in supported, secure pages.
   */
  async function copyQuestions() {
    setCopyStatus('')
    setCopyError('')
    setCopying(true)
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access requires HTTPS or localhost and a supported browser.')
      }
      await navigator.clipboard.writeText(questionsForCopy(exercise))
      setCopyStatus('Questions copied.')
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
   * setShowMedia(value => !value) uses the previous state value to flip a
   * boolean. HTML entities such as &#9835; display symbols on icon buttons.
   */
  return (
    <article aria-label={`Exercise ${exercise.id}`}>
      {/*
        * Toolbar: toggle audio, toggle questions, and copy the questions. The
        * paragraphs after it show copy success or failure messages.
        */}
      <div className="section admin-section">
        <button
          type="button" className="media-button" aria-label="Audio" title="Audio"
          aria-expanded={showMedia} aria-controls="exercise-media"
          onClick={() => setShowMedia(value => !value)}
        >&#9835;</button>
        {' '}
        <button
          type="button" className="questions-button" aria-label="Questions" title="Questions"
          aria-expanded={showQuestions} aria-controls="exercise-questions"
          onClick={() => setShowQuestions(value => !value)}
        ><b>?</b></button>
        {' '}
        <button
          type="button" className="copy-button" aria-label="Copy questions" title="Copy questions"
          disabled={copying} onClick={() => void copyQuestions()}
        >&#128196;&#128196;</button>
      </div>
      <p role="status" className="feedback">{copyStatus}</p>
      {copyError && <p role="alert" className="error">{copyError}</p>}

      {/*
        * Audio section. preload="none" waits until the user plays the audio
        * before downloading it. If loading fails, an error message and direct
        * file link are shown; successfully loading metadata clears the error.
        */}
      <section
        id="exercise-media" className="section media-section"
        aria-label="Audio player" hidden={!showMedia}
      >
        <audio
          controls preload="none" src={contentUrl(exercise.mediaUrl, base)}
          onError={() => setMediaError('Audio could not be played. Check the file or your connection.')}
          onLoadedMetadata={() => setMediaError('')}
        >Your browser does not support audio playback.</audio>
        {mediaError && (
          <p role="alert" className="error">
            {mediaError}{' '}
            <a href={contentUrl(exercise.mediaUrl, base)} target="_blank" rel="noopener noreferrer">
              Open audio file
            </a>
          </p>
        )}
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
            <legend>{questionIndex + 1}. <RichText text={question.prompt} /></legend>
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
                    <RichText text={choice} />
                    {correct && <span className="visually-hidden"> (correct answer)</span>}
                  </label>
                </div>
              )
            })}
          </fieldset>
        ))}
        <div className="question-actions">
          <button
            type="button" className="answers-button" aria-label="Show answers" title="Show/hide answers"
            aria-pressed={showAnswers} onClick={() => setShowAnswers(value => !value)}
          >&#10004;</button>
          {' '}
          <button
            type="button" className="transcript-button" aria-label="Transcript" title="Transcript"
            aria-expanded={showTranscript} aria-controls="exercise-transcript"
            onClick={() => setShowTranscript(value => !value)}
          >&#9776;</button>
        </div>
      </section>

      {/*
        * Transcript section. Each paragraph becomes a row with the Russian
        * transcript and English translation side by side. The lang attributes
        * help browsers and assistive technology handle each language properly.
        * The final button toggles the source links below.
        */}
      <section
        id="exercise-transcript" className="section transcript-section"
        aria-label="Transcript and translation" hidden={!showTranscript}
      >
        {exercise.paragraphs.map((paragraph, index) => (
          <div className="transcript-row" key={index}>
            <div className="transcript-column" lang="ru"><RichText text={paragraph.transcript} /></div>
            <div className="translation-column" lang="en"><RichText text={paragraph.translation} /></div>
          </div>
        ))}
        <p>
          <button
            type="button" aria-label="Source" title="Source"
            aria-expanded={showSource} aria-controls="exercise-source"
            onClick={() => setShowSource(value => !value)}
          >&#9888;</button>
        </p>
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
