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
 * node:fs reads project files directly, and React's server renderer turns a
 * component into an HTML string so its output can be inspected.
 */
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  contentUrl, fetchJson, parseExercise, parseIndex, questionsForCopy,
} from './content'
import { RichText } from './ExerciseView'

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
  mediaUrl: 'audio/20241103.mp3',
  sources: ['https://example.org/source'],
  questions: [{ prompt: '<b>Where?</b>', choices: ['Riga', 'Paris'], correctChoice: 1 }],
  paragraphs: [{ transcript: '<u>Original</u>', translation: 'Translation' }],
}

afterEach(() => vi.unstubAllGlobals())

/*
 * Tests for parseIndex: newest-first sorting, empty lists, duplicate IDs, and
 * invalid or mismatched dates.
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

  it.each(['2024-02-30', '2024-13-01', '2024-11-02', 'not a date'])('rejects date %s', date => {
    expect(() => parseIndex({ exercises: [{ ...summary, date }] })).toThrow()
  })
})

/*
 * Tests for parseExercise: valid data is preserved, while invalid answer keys,
 * wrong IDs, missing paragraphs, and unsupported HTML are rejected. The last
 * test confirms the app is not limited to five questions or choices.
 */
describe('exercise validation', () => {
  it('preserves answer keys, sources, and formatting', () => {
    expect(parseExercise(exercise, exercise.id)).toEqual(exercise)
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
    expect(contentUrl(exercise.mediaUrl, base)).toBe(`${base}content/audio/20241103.mp3`)
  })

  it.each(['../audio/file.mp3', '/audio/file.mp3', 'https://example.org/file.mp3'])(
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

/*
 * Tests for output seen by the user. The first checks exact clipboard text.
 *
 * The second renders RichText to an HTML string. createElement(RichText, ...)
 * is the non-JSX form of <RichText text="..." />. The assertions confirm that
 * <b>/<u> become styles, while an <img> tag is escaped as text and cannot run.
 */
describe('presentation and copy', () => {
  it('copies the original message shape without markup, answers, or transcript', () => {
    expect(questionsForCopy(exercise)).toBe(
      '(L) https://example.org/source\n\n1. Where?\n\nA. Riga\nB. Paris\n',
    )
  })

  it('renders legacy bold and uppercase underline tags as safe React text', () => {
    const html = renderToStaticMarkup(createElement(RichText, {
      text: '<b>bold <U>both</u></b> <img src=x onerror=alert(1)>',
    }))
    expect(html).toContain('font-weight:bold')
    expect(html).toContain('text-decoration:underline')
    expect(html).toContain('&lt;img')
    expect(html).not.toContain('<img')
  })
})

/*
 * Migration test: compare every converted exercise with the original legacy
 * files in ../../sessions.
 *
 * It verifies the expected index entries, then checks sources, questions,
 * choices, answer letters, transcripts, translations, and audio bytes. This
 * protects against accidentally losing or changing content during conversion.
 * new URL(relative, import.meta.url) resolves paths relative to this file.
 */
describe('migration fidelity', () => {
  it('preserves every original question, paragraph, source, and audio filename', () => {
    const load = (relative: string) => JSON.parse(
      readFileSync(new URL(relative, import.meta.url), 'utf8'),
    )
    const index = parseIndex(load('../public/content/index.json'))
    expect(index).toHaveLength(19)
    expect(index.some(entry => entry.id === '20221201')).toBe(false)
    expect(index.some(entry => entry.id === '20230113')).toBe(true)
    for (const entry of index) {
      const legacy = load(`../../sessions/${entry.id}.json`)
      const converted = parseExercise(load(`../public/content/${entry.exerciseUrl}`), entry.id)
      expect(converted.sources).toEqual(
        typeof legacy.sourcelink === 'string' ? [legacy.sourcelink] : legacy.sourcelink,
      )
      expect(converted.questions.map(q => [
        q.prompt, ...q.choices, String.fromCharCode(q.correctChoice + 65),
      ])).toEqual(legacy.questions)
      expect(converted.paragraphs.map(p => p.transcript)).toEqual(legacy.transcript)
      expect(converted.paragraphs.map(p => p.translation)).toEqual(legacy.translation)
      const audio = readFileSync(new URL(`../public/content/${converted.mediaUrl}`, import.meta.url))
      const originalAudio = readFileSync(new URL(`../../sessions/${entry.id}.mp3`, import.meta.url))
      expect(audio.equals(originalAudio), `Audio differs for ${entry.id}`).toBe(true)
    }
  })
})
