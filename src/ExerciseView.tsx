/*
 * ExerciseView owns the controls and answer state for one loaded lesson.
 * App remounts it when the selection changes, so lesson-local state resets.
 */
import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { errorMessage, questionsForCopy, shuffleAnswerChoices } from './content'
import type { Exercise } from './content'
import WaveformPlayer from './WaveformPlayer'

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

  // Use an instant transition when the visitor prefers reduced motion.
  const reduceMotion = useReducedMotion()
  const answersButtonLabel = showAnswers ? 'Hide Answers' : 'Show Answers'
  const sectionTransition = { duration: reduceMotion ? 0 : 0.3, ease: 'easeInOut' as const }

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
      {/* Each checkbox controls the section whose id is named by aria-controls. */}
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

      {/* Animate wrappers instead of unmounting content so playback state is preserved. */}
      {mediaSrc && (
        <motion.div
          className="section-reveal"
          initial={false}
          animate={showMedia ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
          transition={sectionTransition}
          aria-hidden={!showMedia}
          inert={!showMedia}
        >
          <section
            id="exercise-media" className="section media-section"
            aria-label="Audio player"
          >
            <WaveformPlayer src={mediaSrc} />
          </section>
        </motion.div>
      )}

      {/* Collapsed content is also removed from assistive technology and keyboard focus. */}
      <motion.div
        className="section-reveal"
        initial={false}
        animate={showTranscript ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
        transition={sectionTransition}
        aria-hidden={!showTranscript}
        inert={!showTranscript}
      >
        <section
          id="exercise-transcript" className="section transcript-section"
          aria-label="Transcript and translation"
        >
          {/* Keep each original paragraph beside its translated counterpart. */}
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
      </motion.div>

      {/* Questions remain mounted while collapsed, preserving the user's selected answers. */}
      <motion.div
        className="section-reveal"
        initial={false}
        animate={showQuestions ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
        transition={sectionTransition}
        aria-hidden={!showQuestions}
        inert={!showQuestions}
      >
        <section
          id="exercise-questions" className="section questions-section"
          aria-label="Practice questions"
        >
          {questions.map((question, questionIndex) => (
            <fieldset key={questionIndex}>
              <legend>{questionIndex + 1}. {question.prompt}</legend>
              {question.choices.map((choice, choiceIndex) => {
                const id = `answer-${questionIndex}-${choiceIndex}`
                // Revealing answers disables changes and marks the remapped correct choice.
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
      </motion.div>

      {/* Source values intentionally remain plain text rather than clickable links. */}
      <motion.div
        className="section-reveal"
        initial={false}
        animate={showSource ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
        transition={sectionTransition}
        aria-hidden={!showSource}
        inert={!showSource}
      >
        <section
          id="exercise-source" className="section source-section"
          aria-label="Source"
        >
          {/* Keep source notes usable whether they contain URLs or plain text. */}
          {exercise.sources.length
            ? exercise.sources.map((source, index) => <p key={index}>{source}</p>)
            : <p>No source was provided.</p>}
        </section>
      </motion.div>
    </article>
  )
}
