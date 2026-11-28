import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
// Tipografía autoalojada: sin CDN externo y disponible offline vía precaché PWA.
// Se importa desde JS (no con @import de CSS) para que Vite resuelva los .woff2.
import '@fontsource-variable/geist'
import './index.css'
import { registerSW } from 'virtual:pwa-register' // Importación mágica del plugin

// Registra la PWA automáticamente
registerSW({ immediate: true })

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
