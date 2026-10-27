/*
 * main.tsx is the app's entry point: the first script that runs.
 * index.html loads this file through a <script type="module"> tag. Vite, the
 * development server/build tool, turns this TypeScript + JSX into ordinary
 * JavaScript that the browser can run.
 *
 * The imports work like normal ES modules:
 *   - StrictMode is a React development helper that warns about some mistakes.
 *   - createRoot connects React to a real DOM element in index.html.
 *   - App is the top-level component that contains the rest of the UI.
 *   - Importing the CSS file tells Vite to include those styles in the page,
 *     similar to a <link rel="stylesheet"> tag in plain HTML.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

/*
 * React needs an existing DOM element to render into. In index.html this is an
 * empty <div id="root"></div>. If it is missing, stop immediately with a clear
 * error instead of failing later in a harder-to-understand way.
 */
const root = document.getElementById('root')
if (!root) throw new Error('Missing application root.')

/*
 * Render the app into #root. From this point onward, React manages the HTML
 * inside that div. Instead of calling DOM functions such as appendChild() or
 * changing innerHTML, components describe what the page should look like, and
 * React updates the DOM when their data changes.
 *
 * The HTML-like syntax is JSX. <App /> means "use the App component here".
 * StrictMode adds development-only checks; it does not add visible UI.
 */
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
