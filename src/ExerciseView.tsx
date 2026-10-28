/*
 * ExerciseView owns the controls and answer state for one loaded lesson.
 * App remounts it when the selection changes, so lesson-local state resets.
 */
import { useState } from 'react'
import { errorMessage, questionsForCopy, shuffleAnswerChoices } from './content'
import type { Exercise } from './content'
import WaveformPlayer from './WaveformPlayer'

// Turn URLs embedded in source notes into safe external links.
function SourceText({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, index) =>
    /^https?:\/\//.test(part)
      ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
      : <span key={index}>{part}</span>)
}

export default function ExerciseView({
  exercise,
  mediaSrc,
}: {
  exercise: Exercise
  mediaSrc?: string
}) {
  // Visibility state is local to this lesson and resets when App changes its key.
  const [showMedia, setShowMedia] = useState(true)
  const [showQuestions, setShowQuestions] = useState(true)
  const [showTranscript, setShowTranscript] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const [showAnswers, setShowAnswers] = useState(false)

  // Shuffle once per mount; the helper moves each answer key with its choice.
  const [questions] = useState(() => shuffleAnswerChoices(exercise.questions))

  // Each array position corresponds to the question at the same shuffled index.
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null))
  const [copyError, setCopyError] = useState('')
  const [copying, setCopying] = useState(false)
  const answersButtonLabel = showAnswers ? 'Hide Answers' : 'Show Answers'

  async function copyQuestions() {
    setCopyError('')
    setCopying(true)
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access requires HTTPS or localhost and a supported browser.')
      }
      // Copy the stable shuffled order so the clipboard matches the visible lesson.
      await navigator.clipboard.writeText(questionsForCopy({ ...exercise, questions }))
    } catch (error) {
      setCopyError(`Could not copy questions: ${errorMessage(error)}`)
    } finally {
      setCopying(false)
    }
  }

  return (
    <article aria-label={`Exercise ${exercise.id}`}>
      {/* Keep hidden sections mounted so their local input and audio state remain intact. */}
      <div className="section">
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

      {mediaSrc && (
        <section
          id="exercise-media" className="section media-section"
          aria-label="Audio player" hidden={!showMedia}
        >
          <WaveformPlayer src={mediaSrc} />
        </section>
      )}

      <section
        id="exercise-transcript" className="section transcript-section"
        aria-label="Transcript and translation" hidden={!showTranscript}
      >
        {exercise.paragraphs.map((paragraph, index) => (
          <div className="transcript-row" key={index}>
            <div lang={exercise.language} dir="auto">{paragraph.transcript}</div>
            <div
              className="translation-column"
              lang={exercise.translationLanguage}
              dir="auto"
            >
              {paragraph.translation}
            </div>
          </div>
        ))}
      </section>

      {/* Revealing answers disables changes and marks the remapped correct choices. */}
      <section
        id="exercise-questions" className="section questions-section"
        aria-label="Practice questions" hidden={!showQuestions}
      >
        {questions.map((question, questionIndex) => (
          <fieldset key={questionIndex}>
            <legend>{questionIndex + 1}. {question.prompt}</legend>
            {question.choices.map((choice, choiceIndex) => {
              const id = `answer-${questionIndex}-${choiceIndex}`
              // correctChoice was remapped when this question's choices were shuffled.
              const correct = showAnswers && question.correctChoice === choiceIndex
              return (
                <div className="form-control" key={choiceIndex}>
                  <input
                    type="radio" id={id} name={`question-${questionIndex}`}
                    checked={answers[questionIndex] === choiceIndex}
                    disabled={showAnswers}
                    // Replace only this question's selection, preserving all others.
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
            type="button"
            title="Copy Questions"
            disabled={copying} onClick={() => void copyQuestions()}
          >Copy Questions</button>
        </div>
        {copyError && <p role="alert" className="error">{copyError}</p>}
      </section>

      <section
        id="exercise-source" className="section source-section"
        aria-label="Source links" hidden={!showSource}
      >
        {/* Keep source notes usable whether they contain URLs or plain text. */}
        {exercise.sources.length
          ? exercise.sources.map((source, index) => <p key={index}><SourceText text={source} /></p>)
          : <p>No source was provided.</p>}
      </section>
    </article>
  )
}
