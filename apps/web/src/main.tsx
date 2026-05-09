import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.js'
import { BusinessViewProvider } from './hooks/useBusinessView.js'

const root = document.getElementById('root')!
createRoot(root).render(
  <StrictMode>
    <BusinessViewProvider><App /></BusinessViewProvider>
  </StrictMode>
)
