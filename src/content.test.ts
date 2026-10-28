/*
 * content.test.ts contains automated tests run by Vitest with `npm test`.
 * These tests run in Node.js, not in a browser page.
 *
 * Vitest basics:
 *   - describe(...) groups related tests.
 *   - it(...) defines one test.
 *   - it.each([...]) runs the same test once for each value.
 *   - expect(value).toEqual(...) or .toThrow(...) checks the expected result.
 *
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  contentUrl, fetchJson, parseExercise, parseIndex, questionsForCopy, shuffleAnswerChoices,
} from './content'
import { prepareExerciseImport } from './imports'

/*
 * Reusable valid sample data. Individual tests copy these objects and change
 * one property using spread syntax, for example { ...summary, date }, to check
 * that invalid data is rejected.
 *
 * Some tests replace global fetch with a fake version. afterEach restores the
 * real globals after every test so one test cannot affect another.
 */
const summary = {
  id: '20241103',
  date: '2024-11-03',
  tags: ['security'],
  exerciseUrl: 'exercises/20241103.json',
}
const exercise = {
  id: '20241103',
  mediaUrl: 'media/20241103.mp3',
  language: 'ru',
  translationLanguage: 'en',
  sources: ['https://example.org/source'],
  questions: [{ prompt: 'Where?', choices: ['Riga', 'Paris'], correctChoice: 1 }],
  paragraphs: [{ transcript: 'Original', translation: 'Translation' }],
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/*
 * Tests for parseIndex: newest-first sorting, empty lists, duplicate IDs, and
 * invalid dates.
 */
describe('index validation', () => {
  it('sorts both formerly shared and not-shared exercises newest first', () => {
    const earlier = {
      ...summary, id: '20221210', date: '2022-12-10', exerciseUrl: 'exercises/20221210.json',
    }
    expect(parseIndex({ exercises: [earlier, summary] }).map(entry => entry.id))
      .toEqual(['20241103', '20221210'])
  })

  it('allows an empty index', () => {
    expect(parseIndex({ exercises: [] })).toEqual([])
  })

  it('rejects duplicate IDs', () => {
    expect(() => parseIndex({ exercises: [summary, summary] })).toThrow('Duplicate')
  })

  it.each(['2024-02-30', '2024-13-01', 'not a date'])('rejects date %s', date => {
    expect(() => parseIndex({ exercises: [{ ...summary, date }] })).toThrow()
  })

  it('allows an opaque ID and a JSON filename that does not match it', () => {
    const entry = {
      ...summary,
      id: '550e8400-e29b-41d4-a716-446655440000',
      exerciseUrl: 'exercises/listening-lesson.json',
    }

    expect(parseIndex({ exercises: [entry] })).toEqual([entry])
  })
})

/*
 * Tests for parseExercise: valid data is preserved, while invalid answer keys,
 * wrong IDs, missing paragraphs, and unsupported HTML are rejected. The last
 * test confirms the app is not limited to five questions or choices.
 */
describe('exercise validation', () => {
  it('preserves answer keys, sources, and plain lesson text', () => {
    expect(parseExercise(exercise, exercise.id)).toEqual(exercise)
  })

  it('allows an opaque ID and a media filename that does not match it', () => {
    const value = {
      ...exercise,
      id: '550e8400-e29b-41d4-a716-446655440000',
      mediaUrl: 'media/listening-lesson.mp3',
    }

    expect(parseExercise(value)).toEqual(value)
  })

  it('accepts a WebM media path', () => {
    const value = { ...exercise, mediaUrl: 'media/listening-lesson.webm' }

    expect(parseExercise(value)).toEqual(value)
  })

  it.each([-1, 2, 0.5, 'A', null])('rejects answer key %s', correctChoice => {
    expect(() => parseExercise({
      ...exercise, questions: [{ ...exercise.questions[0], correctChoice }],
    }, exercise.id)).toThrow('answer key')
  })

  it('rejects mismatched IDs, missing paragraphs, and unsafe markup', () => {
    expect(() => parseExercise(exercise, '20221210')).toThrow('selection')
    expect(() => parseExercise({ ...exercise, paragraphs: [] }, exercise.id)).toThrow('empty')
    expect(() => parseExercise({
      ...exercise, paragraphs: [{ transcript: '<script>alert(1)</script>', translation: 'text' }],
    }, exercise.id)).toThrow('formatting')
  })

  it('supports more than five questions and choices', () => {
    const many = {
      ...exercise,
      questions: Array.from({ length: 7 }, () => ({
        prompt: 'Question', choices: ['A', 'B', 'C', 'D', 'E', 'F'], correctChoice: 5,
      })),
    }
    expect(parseExercise(many, exercise.id).questions).toHaveLength(7)
  })

  it('canonicalizes valid transcript language metadata', () => {
    expect(parseExercise({
      ...exercise, language: 'zh-hans', translationLanguage: 'en-us',
    }).language).toBe('zh-Hans')
    expect(parseExercise({
      ...exercise, language: 'zh-hans', translationLanguage: 'en-us',
    }).translationLanguage).toBe('en-US')
  })

  it('reports invalid language metadata and loads it as undetermined', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const parsed = parseExercise({
      ...exercise, language: 'not_a_language', translationLanguage: '',
    })

    expect(parsed.language).toBe('und')
    expect(parsed.translationLanguage).toBe('und')
    expect(consoleError).toHaveBeenCalledTimes(2)
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('BCP 47'))
  })
})

describe('drag-and-drop imports', () => {
  function exerciseFile(name = '20241103.json', value: unknown = exercise) {
    return new File([JSON.stringify(value)], name, { type: 'application/json' })
  }

  function audioFile(name = '20241103.mp3', type = 'audio/mpeg') {
    return new File(['audio'], name, { type })
  }

  it('accepts independently loaded JSON and MP3 files with an arbitrary shared basename', async () => {
    const guidExercise = { ...exercise, id: '550e8400-e29b-41d4-a716-446655440000' }
    const importedJson = await prepareExerciseImport(
      exerciseFile('sample01.json', guidExercise),
      'json',
    )
    expect(importedJson.id).toBe('sample01')
    expect(importedJson.exercise).toEqual(guidExercise)
    expect(importedJson.json?.name).toBe('sample01.json')

    const importedAudio = await prepareExerciseImport(audioFile('sample01.mp3'), 'audio')
    expect(importedAudio.id).toBe('sample01')
    expect(importedAudio.audio?.name).toBe('sample01.mp3')
  })

  it('accepts a WebM file and pairs it by its basename', async () => {
    const importedAudio = await prepareExerciseImport(
      audioFile('sample01.webm', 'audio/webm'),
      'audio',
    )

    expect(importedAudio.id).toBe('sample01')
    expect(importedAudio.audio?.name).toBe('sample01.webm')
  })

  it('rejects the wrong file type', async () => {
    await expect(prepareExerciseImport(audioFile(), 'json')).rejects.toThrow('JSON')
  })

  it('still validates the exercise JSON independently of its filename', async () => {
    await expect(prepareExerciseImport(
      exerciseFile('lesson.json', { ...exercise, questions: [] }), 'json',
    )).rejects.toThrow('empty')
  })
})

/*
 * Tests for URLs and network loading. contentUrl must work at different
 * hosting base paths and reject paths outside public/content.
 *
 * The fetchJson tests use vi.stubGlobal to replace fetch with a fake response,
 * so no real network request is needed. async/await is used because fetchJson
 * returns a Promise.
 */
describe('static hosting and fetching', () => {
  it.each(['/', '/listening-practice/', './'])('resolves URLs below base %s', base => {
    expect(contentUrl(exercise.mediaUrl, base)).toBe(`${base}content/media/20241103.mp3`)
  })

  it.each(['../media/file.mp3', '/media/file.mp3', 'https://example.org/file.mp3'])(
    'rejects unexpected path %s', path => {
      expect(() => contentUrl(path, './')).toThrow('relative content path')
    },
  )

  it('surfaces HTTP failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('missing', { status: 404 })))
    await expect(fetchJson('/missing.json', new AbortController().signal)).rejects.toThrow('HTTP 404')
  })

  it('surfaces invalid JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>not JSON</html>')))
    await expect(fetchJson('/bad.json', new AbortController().signal)).rejects.toThrow()
  })
})

describe('presentation and copy', () => {
  it('shuffles choices and moves the answer key with the correct choice', () => {
    const questions = [{
      prompt: 'Choose B',
      choices: ['A', 'B', 'C'],
      correctChoice: 1,
    }]

    const shuffled = shuffleAnswerChoices(questions, () => 0)

    expect(shuffled).toEqual([{
      prompt: 'Choose B',
      choices: ['B', 'C', 'A'],
      correctChoice: 0,
    }])
    expect(questions[0].choices).toEqual(['A', 'B', 'C'])
    expect(questions[0].correctChoice).toBe(1)
  })

  it('tracks the correct choice by position when choice text is duplicated', () => {
    const shuffled = shuffleAnswerChoices([{
      prompt: 'Choose the second A',
      choices: ['A', 'A', 'B'],
      correctChoice: 1,
    }], () => 0)

    expect(shuffled[0].correctChoice).toBe(0)
  })

  it('copies the original message shape without markup, answers, or transcript', () => {
    expect(questionsForCopy(exercise)).toBe(
      '(L) https://example.org/source\n\n1. Where?\n\nA. Riga\nB. Paris\n',
    )
  })
})
