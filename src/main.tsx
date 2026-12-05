import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/unbounded'
import './index.css'
import App from './App'

const root = createRoot(document.getElementById('root')!)
// DEV-only recording stage for scripts/record-blob-loop.mjs; the branch is dropped from production builds.
if (import.meta.env.DEV && new URLSearchParams(location.search).get('scene') === 'record') {
  void import('./scene/BlobField').then(({ BlobField }) =>
    root.render(<div style={{ width: 1280, height: 720 }}><BlobField /></div>),
  )
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
