import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { consumeAuthRedirect } from './lib/authSetup'

const authSetup = consumeAuthRedirect(window.location, window.history)

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App authSetup={authSetup} />
  </React.StrictMode>
)
