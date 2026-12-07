
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import './styles/design-system.css'
import './styles/wireframe-overrides.css'

const elementoRoot = document.getElementById('root')

if (!elementoRoot) {
  throw new Error('Elemento root não encontrado no index.html')
}

createRoot(elementoRoot).render(
  <StrictMode>
    <App />
  </StrictMode>
)
