# Daily Practice (React)

A static React/TypeScript rebuild of the original daily practice page. A dropdown
replaces the calendar. JSON and MP3 files are served directly; no API, database,
jQuery, or production Node server is needed.

## Run locally

Use Node.js 22.17 or newer (a current supported LTS release is recommended).

```powershell
cd react-app
npm ci
npm run dev
```

Open the local URL printed by Vite. Do not open the HTML directly from disk:
the browser needs HTTP hosting to fetch JSON.

```powershell
npm test
npm run build
npm run preview
```

The build validates all indexed content and runs the TypeScript check before
creating `dist`. `preview` serves that production build for local inspection.
The two content scripts use Node's built-in TypeScript stripping; Node 22.17 may
print an experimental-feature warning.

## Page behavior

- Choose an exercise by date, newest first. Nothing loads automatically.
- The music and question buttons expand their sections.
- Select radio-button answers, then use the checkmark to underline correct
  choices and disable selection. Click again to hide the answers and re-enable
  selection. There is no score or submission.
- The transcript button shows paired Russian/English paragraphs. The source
  button shows links, including explanatory source text.
- Copy sends sources, questions, and choices to the clipboard, not answers or
  transcripts. Clipboard access needs HTTPS or localhost and browser permission;
  failures are displayed.
- Theme and text-size controls remain set while changing exercises. The initial
  slider value matches the original page's normal 16px browser text size rather
  than its previously unsynchronized 12px slider.
- Changing exercises resets selections, expanded sections, and playback.
  Hiding the audio section alone does not stop playback, matching the original.

## Content

`public/content/index.json` combines the original shared/not-shared lists.
It includes all 19 real exercises, with no shared-status distinction. The legacy
20221201 TODO entry is excluded because it has no exercise file.

Each index entry has `id` (YYYYMMDD), `date` (YYYY-MM-DD), `tags` (an array), and
`exerciseUrl` (`exercises/{id}.json`).

Each exercise has:

- `id`: matching index ID.
- `mediaUrl`: `audio/{id}.mp3`, relative to the content directory.
- `sources`: original source strings, including explanatory text where present.
  HTTP(S) URLs within these strings become links.
- `questions`: `prompt`, `choices`, and zero-based `correctChoice`.
- `paragraphs`: paired `transcript` and `translation` strings.

Only `<b>` and `<u>` formatting is supported in questions and paragraphs,
including uppercase legacy tags. It is rendered as escaped React text with
formatting, never injected as arbitrary HTML. Original wording, answer keys,
source notes, and audio are preserved; this migration does not fact-check them.

To add content, create the exercise JSON and matching MP3, then add its index
entry. Run `npm run validate-content` and redeploy. Missing files, duplicate IDs,
invalid dates, unsupported markup, and invalid answer keys fail validation.
An empty exercise index is supported.

`npm run import-legacy` regenerates the migrated content from the sibling
`sessions` directory, leaving originals unchanged. It overwrites corresponding
migrated files: do not run it after manually editing those exercises unless you
intend to replace them. It does not delete extra files; validation reports
unindexed exercise files.

## Static deployment / GitHub Pages

Upload the **contents** of `dist` to your static host, or configure a GitHub
Pages workflow to run `npm ci`, `npm test`, and `npm run build` in this directory
and publish `react-app/dist` as the Pages artifact.

Vite uses `base: './'`, and content paths use that base, so the build works both
at a domain root and below a project subdirectory. Open the deployment's root
URL with a trailing slash. There are no client-side routes or SPA rewrite rules
to configure. Serve MP3 files normally; range-request support enables seeking.

All published content and answer keys are public. Static hosting is not an
offline feature. A GitHub Pages workflow is not included because this workspace
is not currently a Git repository and no deployment repository was specified.

## Source layout

- `src/App.tsx`: index loading, dropdown, theme/text controls, exercise requests.
- `src/ExerciseView.tsx`: practice controls, audio, questions, formatted text.
- `src/content.ts`: types, runtime validation, content URLs, clipboard text.
- `src/styles.css`: original palette, section gutters, radios, responsive sizing.
- `scripts`: reproducible legacy import and build-time content validation.
- `src/content.test.ts`: validation, copy/formatting, URL, and migration tests.
