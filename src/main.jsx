import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { migrerPhotosEnDonnees } from './utils/photos'

// Anciennes photos (Blob) → données brutes, en tâche de fond. Voir utils/photos.js
migrerPhotosEnDonnees().catch((err) => console.error('Conversion des photos :', err))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />    
    </BrowserRouter>
  </StrictMode>,
)