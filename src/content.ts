/*
 * content.ts contains the app's non-visual data logic: no React UI lives here.
 * It defines the expected shape of the JSON files, validates JSON loaded from
 * the server, builds safe content URLs, and formats question text for copying.
 *
 * Keeping this code separate from components makes it easier to test and lets
 * the UI assume it is working with already-validated data.
 */

/*
 * TypeScript interfaces describe object shapes. They exist only while editing
 * and building; they are removed from the JavaScript sent to the browser.
 *
 * ExerciseSummary is one entry from content/index.json and is used to populate
 * the exercise picker. Exercise is the full exercise loaded after the user
 * chooses an item. Question and the paragraph objects are parts of Exercise.
 *
 * In "tags: string[]", [] means "an array of strings".
 */
export interface ExerciseSummary {
  id: string
  date: string
  tags: string[]
  exerciseUrl: string
}

export interface Question {
  prompt: string
  choices: string[]
  correctChoice: number
}

export interface Exercise {
  id: string
  mediaUrl: string
  language: string
  translationLanguage: string
  sources: string[]
  questions: Question[]
  paragraphs: { transcript: string; translation: string }[]
}

/*
 * Small validation helpers.
 *
 * Data from fetch().json() is typed as unknown because TypeScript cannot know
 * what the server actually returned. Each helper checks one kind of value and
 * either returns it with a more specific type or throws a readable Error.
 * The label parameter is included in errors, for example "Prompt must be
 * nonempty text."
 *
 * Record<string, unknown> means "a plain object whose property names are
 * strings and whose values still need checking."
 */
function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as Record<string, unknown>
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} must be nonempty text.`)
  }
  return value
}

function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`)
  return value
}

function nonemptyArray(value: unknown, label: string): unknown[] {
  const items = array(value, label)
  if (!items.length) throw new Error(`${label} must not be empty.`)
  return items
}

/*
 * Domain-specific validators.
 *
 * Exercise IDs are dates in YYYYMMDD form. Lesson text is plain text, so
 * HTML-like tags are rejected rather than interpreted as formatting.
 */
function id(value: unknown): string {
  const result = text(value, 'Exercise ID')
  if (!/^\d{8}$/.test(result)) throw new Error('Exercise ID must use YYYYMMDD.')
  return result
}

function lessonText(value: unknown, label: string): string {
  const result = text(value, label)
  if (/<[^>]*>/.test(result)) {
    throw new Error(`${label} does not support HTML formatting.`)
  }
  return result
}

function languageTag(value: unknown, label: string): string {
  if (typeof value === 'string' && value.trim()) {
    try {
      const canonical = Intl.getCanonicalLocales(value)[0]
      if (canonical) return canonical
    } catch {
      // Report the consistent non-fatal validation error below.
    }
  }
  console.error(
    `${label} must be a valid BCP 47 language tag; loading the lesson with "und" instead.`,
  )
  return 'und'
}

/*
 * Build a URL for a file in public/content.
 *
 * Paths must be relative paths such as "media/20241103.mp3". Absolute paths,
 * full URLs, and "." or ".." segments are rejected so JSON data cannot point
 * outside the content folder.
 *
 * base is where the app is hosted, such as "/" or "/listening-practice/".
 * Ensuring it ends with "/" lets the same code work on different hosts.
 */
export function contentUrl(path: string, base: string): string {
  if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)+$/.test(path)
      || path.split('/').some(part => part === '.' || part === '..')) {
    throw new Error(`Invalid relative content path: ${path}`)
  }
  return `${base.endsWith('/') ? base : `${base}/`}content/${path}`
}

/*
 * Validate content/index.json and convert it to ExerciseSummary objects.
 *
 * For each entry, this checks that:
 *   - the ID is a unique YYYYMMDD value;
 *   - the date is a real calendar date in YYYY-MM-DD form and matches the ID;
 *   - exerciseUrl points to the expected JSON file;
 *   - every tag is nonempty text.
 *
 * A Set records IDs already seen so duplicates can be detected. Finally, the
 * entries are sorted newest first for display in the dropdown.
 */
export function parseIndex(value: unknown): ExerciseSummary[] {
  const data = record(value, 'Index')
  const seen = new Set<string>()
  const exercises = array(data.exercises, 'exercises').map((item): ExerciseSummary => {
    const entry = record(item, 'Index entry')
    const exerciseId = id(entry.id)
    if (seen.has(exerciseId)) throw new Error(`Duplicate exercise ID: ${exerciseId}`)
    seen.add(exerciseId)
    const date = text(entry.date, 'Exercise date')
    const parsedDate = new Date(`${date}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
        || Number.isNaN(parsedDate.getTime())
        || parsedDate.toISOString().slice(0, 10) !== date
        || date.replaceAll('-', '') !== exerciseId) {
      throw new Error(`Invalid date for exercise ${exerciseId}.`)
    }
    const exerciseUrl = text(entry.exerciseUrl, 'exerciseUrl')
    if (exerciseUrl !== `exercises/${exerciseId}.json`) {
      throw new Error(`Unexpected exerciseUrl for ${exerciseId}.`)
    }
    return {
      id: exerciseId,
      date,
      tags: array(entry.tags, 'tags').map(tag => text(tag, 'Tag')),
      exerciseUrl,
    }
  })
  return exercises.sort((a, b) => b.date.localeCompare(a.date))
}

/*
 * Validate one exercise JSON file and convert it to an Exercise object.
 *
 * expectedId is the ID chosen in the UI, which guards against loading the
 * wrong file. The function also verifies the media path, source list,
 * questions, answer keys, and transcript/translation paragraphs.
 *
 * correctChoice is a zero-based array index: 0 means the first choice, 1 the
 * second, and so on. It must be a whole number that points to an actual choice.
 */
export function parseExercise(value: unknown, expectedId?: string): Exercise {
  const data = record(value, 'Exercise')
  const exerciseId = id(data.id)
  if (expectedId !== undefined && exerciseId !== expectedId) {
    throw new Error('Exercise ID does not match the selection.')
  }
  const mediaUrl = text(data.mediaUrl, 'mediaUrl')
  if (mediaUrl !== `media/${exerciseId}.mp3`) {
    throw new Error(`Unexpected mediaUrl for ${exerciseId}.`)
  }
  return {
    id: exerciseId,
    mediaUrl,
    language: languageTag(data.language, 'Language'),
    translationLanguage: languageTag(data.translationLanguage, 'Translation language'),
    sources: array(data.sources, 'sources').map(source => text(source, 'Source')),
    questions: nonemptyArray(data.questions, 'questions').map((item, index) => {
      const question = record(item, `Question ${index + 1}`)
      const choices = nonemptyArray(question.choices, 'choices')
        .map(choice => lessonText(choice, 'Choice'))
      if (choices.length < 2) throw new Error('Each question needs at least two choices.')
      const correctChoice = question.correctChoice
      if (typeof correctChoice !== 'number' || !Number.isInteger(correctChoice)
          || correctChoice < 0 || correctChoice >= choices.length) {
        throw new Error(`Invalid answer key for question ${index + 1}.`)
      }
      return { prompt: lessonText(question.prompt, 'Prompt'), choices, correctChoice }
    }),
    paragraphs: nonemptyArray(data.paragraphs, 'paragraphs').map(item => {
      const paragraph = record(item, 'Paragraph')
      return {
        transcript: lessonText(paragraph.transcript, 'Transcript'),
        translation: lessonText(paragraph.translation, 'Translation'),
      }
    }),
  }
}

/*
 * Shared utilities used by the UI.
 *
 * fetchJson wraps the browser's fetch(). Unlike fetch() on its own, it treats
 * HTTP failures such as 404 as errors. The AbortSignal lets React cancel a
 * request if the user selects something else or the component goes away.
 *
 * errorMessage converts any thrown value into display text.
 */
export async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Could not load ${url} (HTTP ${response.status}).`)
  return response.json()
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/*
 * Shuffle each question's choices without changing the source exercise.
 * Tracking the original indexes allows the answer key to follow the correct
 * choice even when two choices contain identical text.
 */
export function shuffleAnswerChoices(
  questions: Question[],
  random: () => number = Math.random,
): Question[] {
  return questions.map(question => {
    const choices = question.choices.map((choice, originalIndex) => ({ choice, originalIndex }))
    for (let index = choices.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1))
      const current = choices[index]
      choices[index] = choices[swapIndex]
      choices[swapIndex] = current
    }
    return {
      ...question,
      choices: choices.map(entry => entry.choice),
      correctChoice: choices.findIndex(entry => entry.originalIndex === question.correctChoice),
    }
  })
}

/*
 * Create the plain-text version of an exercise copied by the Copy button.
 *
 * The result begins with "(L)" and the source links, followed by numbered
 * questions and lettered choices. String.fromCharCode(65 + index) converts
 * 0, 1, 2... into A, B, C... Answers and transcripts are intentionally omitted.
 */
export function questionsForCopy(exercise: Exercise): string {
  const questions = exercise.questions.map((question, index) => {
    const choices = question.choices.map((choice, choiceIndex) =>
      `${String.fromCharCode(65 + choiceIndex)}. ${choice}`)
    return `${index + 1}. ${question.prompt}\n\n${choices.join('\n')}`
  })
  return `(L) ${exercise.sources.join(' ')}\n\n${questions.join('\n\n')}\n`
}
