import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './vendor/bootstrap.bundle.min.js' // Bootstrap's data-bs-* tabs, modals and offcanvas keep working as in the original
import './styles/auth.css'
import './styles/admin.css'
import './styles/mobile.css'
import './styles/checkout.css'
import './styles/scroll.css'
import './styles/postcard.css'
import './styles/badge.css'
import './styles/txcard.css'
import './styles/rate.css'
import './styles/feedfilter.css'
import { initScrollbars } from './utils/scrollbars.js'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { initSync } from './services/sync.js'

initScrollbars()

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>
)

initSync().catch(() => {}).finally(start) // (initSync does nothing when VITE_API_BASE_URL is set) // pull shared data first so accounts/messages from other devices exist before the app reads them

// iOS Safari only applies :active styles (the press tint on post cards) once a touch listener exists on the page.
document.addEventListener('touchstart', () => {}, { passive: true })
