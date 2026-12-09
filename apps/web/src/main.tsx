import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { I18nProvider } from './i18n'
import App from './App'
import { initializeAppearance } from './lib/appearance'
import { AgentActivityProvider } from './lib/agent-activity'
import { SetupGate } from './components/SetupGate'
import './index.css'

initializeAppearance()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <SetupGate><AgentActivityProvider><App /></AgentActivityProvider></SetupGate>
      </BrowserRouter>
    </I18nProvider>
  </React.StrictMode>,
)
