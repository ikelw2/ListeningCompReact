# Daily Practice (React)

A static React/TypeScript rebuild of the original daily practice page. Exercises
are imported manually from JSON and MP3 or WebM files and saved in browser storage; no
API, server database, jQuery, or production Node server is needed.

## Run locally

Use Node.js 22.17 or newer (a current supported LTS release is recommended).

```powershell
cd react-app
npm ci
npm run dev
```

Open the local URL printed by Vite. Do not open the HTML directly from disk.

```powershell
npm test
npm run build
npm run preview
```

The build validates all indexed content and runs the TypeScript check before
creating `dist`. `preview` serves that production build for local inspection.
The content validation script uses Node's built-in TypeScript stripping; Node 22.17 may
print an experimental-feature warning.

## Page behavior

- Import exercise JSON and MP3 or WebM files independently using the two drop areas.
  Matching filenames such as `sample01.json` and `sample01.webm` combine into
  one exercise; the basename does not need to use a date format.
- Imported files are saved in IndexedDB. The dropdown restores saved exercises
  after a refresh, but no bundled exercise files load automatically.
- Audio uses a full-width WaveSurfer.js waveform with play/pause, seeking,
  elapsed/duration feedback, and pitch-preserving playback speeds from 0.50x
  through 2.00x. A native seek slider is shown by default, with an option to
  display the waveform.
- Use the **Clear Saved Exercises** link to delete all imported JSON and audio
  files after confirming the browser prompt.
- Audio and Questions are checked when a lesson loads; Transcript and Source
  start unchecked. These sections use labeled checkboxes.
- Select radio-button answers, then use **Show Answers** to underline correct
  choices and disable selection. Click again to hide the answers and re-enable
  selection. There is no score or submission.
- Answer choices are shuffled once when a lesson loads. The answer key follows
  the correct choice, and copied questions use the same displayed order. There is no score or submission.
- The gray import panel collapses to its top controls when a saved exercise has
  both lesson JSON and audio. Choosing the default option or a partial exercise
  expands the panel again. There is no score or submission.
- **Transcript** displays paired Russian/English paragraphs above the questions.
  **Source** displays links beneath the questions.
- Copy sends sources, questions, and choices to the clipboard, not answers or
  transcripts. Clipboard access needs HTTPS or localhost and browser permission;
  failures are displayed.
- Theme and text-size controls remain set while changing exercises. The initial
  slider value matches the original page's normal 16px browser text size rather
  than its previously unsynchronized 12px slider.
- Changing exercises resets selections, expanded sections, and playback.

## Content

`public/content/index.json` and the bundled exercise files remain available for
content validation and test data, but the app does not load them at startup.

Each index entry has a unique nonempty `id` (GUIDs are supported), `date`
(`YYYY-MM-DD`), `tags` (an array), and an `exerciseUrl` pointing to a JSON file
in `exercises/`. The ID does not need to match the JSON filename.

Each exercise has:

- `id`: matching index ID for bundled content; imported GUIDs are supported.
- `mediaUrl`: an MP3 or WebM file in `media/`, relative to the content directory. Its
  filename does not need to match the exercise ID.
- `language`: BCP 47 language tag for the transcript, such as `ru`, `ja`, or
  `ar`.
- `translationLanguage`: BCP 47 language tag for the translation, such as `en`.
- `sources`: original source strings, including explanatory text where present.
  URLs are displayed as plain text.
- `questions`: `prompt`, `choices`, and zero-based `correctChoice`.
- `paragraphs`: paired `transcript` and `translation` strings.

Questions, choices, transcripts, and translations are plain text. HTML-like
formatting tags are rejected during validation and are never injected into the
page. Language tags are applied to the rendered text for accessibility, and
text direction is detected automatically for left-to-right and right-to-left
scripts. An invalid or missing language tag is reported in the browser console
and replaced with `und` (undetermined) without preventing the lesson from
loading. Original wording, answer keys, source notes, and audio are preserved;
this migration does not fact-check them.

To test content in the app, manually import an exercise JSON file and its
matching MP3 or WebM audio file. Missing files are supported, allowing lesson-only or audio-only
imports. Invalid IDs, unsupported markup, and invalid answer keys are rejected.

## Static deployment / GitHub Pages

Upload the **contents** of `dist` to your static host, or configure a GitHub
Pages workflow to run `npm ci`, `npm test`, and `npm run build` at the repository
root and publish `dist` as the Pages artifact.

Vite uses `base: './'`, and content paths use that base, so the build works both
at a domain root and below a project subdirectory. Open the deployment's root
URL with a trailing slash. There are no client-side routes or SPA rewrite rules
to configure. Serve audio files normally; range-request support enables seeking.

All published content and answer keys are public. Static hosting is not an
offline feature. A GitHub Pages workflow is not included.

## Source layout

- `src/App.tsx`: index loading, dropdown, theme/text controls, exercise requests.
- `src/ExerciseView.tsx`: practice controls, audio, questions, formatted text.
- `src/content.ts`: types, runtime validation, content URLs, clipboard text.
- `src/styles.css`: original palette, section gutters, radios, responsive sizing.
- `scripts/validate-content.ts`: build-time content validation.
- `src/content.test.ts`: validation, copy/formatting, and URL tests.
