import React from 'react'
import { createRoot } from 'react-dom/client'
import './theme/global.css'
import './theme/tailwind.css'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
)
