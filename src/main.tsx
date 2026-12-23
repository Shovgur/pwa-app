import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import './index.css'
import App from './App.tsx'
import { initAutoHideScrollbars } from './utils/autoHideScrollbars'
import { releaseSeoShell } from './lib/seoShell'
import { installChunkLoadRecovery } from './lib/chunkLoadRecovery'
import { startInstallPromptCapture } from './lib/pwaInstall'

startInstallPromptCapture()


if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

initAutoHideScrollbars()
releaseSeoShell()
installChunkLoadRecovery()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </StrictMode>,
)
